// 📁 src/staff/guards/department-scope.guard.ts
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff } from '../staff.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import {
  MembershipRole,
  RoleScope,
  StaffRole,
} from '../entities/membership-role.entity';
import { IS_PUBLIC_KEY } from '../../security/decorators/allow-public.decorator';

/**
 * Métadonnées pour indiquer qu'un endpoint nécessite une vérification de portée
 */
export const REQUIRE_DEPARTMENT_SCOPE = 'require_department_scope';
export const RequireDepartmentScope =
  (enforce: boolean = true) =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(
        REQUIRE_DEPARTMENT_SCOPE,
        enforce,
        descriptor.value,
      );
    } else {
      Reflect.defineMetadata(REQUIRE_DEPARTMENT_SCOPE, enforce, target);
    }
  };

/**
 * 🛡️ DepartmentScopeGuard - Vérification de portée départementale
 *
 * OBJECTIFS:
 * - Vérifier que le staff a accès au département demandé
 * - Support ancien système (Staff.departmentId)
 * - Support nouveau système (MembershipRole avec scope)
 * - Autoriser accès global pour rôles hiérarchiques
 *
 * FONCTIONNALITÉS:
 * - Extraction automatique du departmentId depuis params/query/body
 * - Vérification portée GLOBAL vs DEPARTMENT
 * - Support rôles hiérarchiques (ADMIN_HOPITAL, MEDECIN_DIRECTEUR)
 * - Logs détaillés pour audit
 *
 * USAGE:
 * @UseGuards(StaffGuard, DepartmentScopeGuard)
 * @RequireDepartmentScope()
 * async getConsultations(@Query('departmentId') departmentId?: number) { ... }
 */
@Injectable()
export class DepartmentScopeGuard implements CanActivate {
  private readonly logger = new Logger(DepartmentScopeGuard.name);
  private readonly membershipScopeCache = new Map<
    string,
    { allow: boolean; expiresAt: number }
  >();
  private static readonly CACHE_TTL_MS = 30_000;
  private static readonly MAX_CACHE_SIZE = 2_000;

  constructor(
    private reflector: Reflector,
    @InjectRepository(Staff)
    @Optional()
    private readonly staffRepository?: Repository<Staff>,
    @InjectRepository(StaffMembership)
    @Optional()
    private readonly membershipRepository?: Repository<StaffMembership>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    // ✅ CHECK si endpoint est marqué comme public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      handler,
      controllerClass,
    ]);

    if (isPublic) {
      this.logger.log(`[DepartmentScopeGuard] ✅ PUBLIC ENDPOINT BYPASS`);
      return true;
    }

    // Vérifier si la vérification de portée est requise
    const requireScope = this.reflector.get<boolean>(
      REQUIRE_DEPARTMENT_SCOPE,
      handler,
    );

    // Si pas explicitement requis, autoriser (compatibilité arrière)
    if (requireScope === false || requireScope === undefined) {
      return true;
    }

    const staff = request.staff as Staff | undefined;
    const user = request.user;

    if (!staff && !user) {
      this.logger.warn('Aucun staff ou user dans la requête');
      throw new ForbiddenException('Contexte utilisateur manquant');
    }

    // ✅ USER (propriétaire de structure) a tous les droits
    if (user?.isOwner || (user?.type === 'user' && user?.role === 'USER')) {
      this.logger.log(
        `USER owner access granted: userId=${user.sub || user.userId}`,
      );
      return true;
    }

    // Extraire le departmentId de la requête
    const targetDepartmentId = this.extractDepartmentId(request);

    // Si aucun département demandé, autoriser (pas de restriction)
    if (!targetDepartmentId) {
      return true;
    }

    // Vérifier l'accès au département
    const hasAccess = await this.checkDepartmentAccess(
      staff,
      user,
      targetDepartmentId.toString(),
    );

    if (!hasAccess) {
      this.logger.warn(
        `Accès refusé: staff ${staff?.id || user?.sub} n'a pas accès au département ${targetDepartmentId}`,
      );
      throw new ForbiddenException(
        `Accès refusé: vous n'avez pas accès au département ${targetDepartmentId}`,
      );
    }

    this.logger.debug(
      `Accès autorisé: staff ${staff?.id || user?.sub} peut accéder au département ${targetDepartmentId}`,
    );
    return true;
  }

  /**
   * Extraire le departmentId depuis params, query ou body
   */
  private extractDepartmentId(request: any): number | string | null {
    // Params (ex: /consultations/:departmentId)
    if (request.params?.departmentId) {
      return request.params.departmentId;
    }

    // Query (ex: ?departmentId=123)
    if (request.query?.departmentId) {
      return request.query.departmentId;
    }

    // Body (ex: POST avec { departmentId: 123 })
    if (request.body?.departmentId) {
      return request.body.departmentId;
    }

    return null;
  }

  /**
   * Vérifier si le staff a accès au département
   */
  private async checkDepartmentAccess(
    staff: Staff | undefined,
    user: any,
    targetDepartmentId: string,
  ): Promise<boolean> {
    // 1. Vérifier nouveau système (MembershipRole avec scope)
    if (user?.membershipId && this.membershipRepository) {
      const hasAccessViaMembership = await this.checkMembershipScope(
        user.membershipId,
        targetDepartmentId,
      );
      if (hasAccessViaMembership !== null) {
        return hasAccessViaMembership;
      }
    }

    // 2. Vérifier ancien système (Staff.departmentId)
    if (staff) {
      const hasAccessViaStaff = this.checkStaffDepartment(
        staff,
        targetDepartmentId,
      );
      if (hasAccessViaStaff !== null) {
        return hasAccessViaStaff;
      }
    }

    // 3. Par défaut, refuser si on ne peut pas déterminer
    return false;
  }

  /**
   * Vérifier accès via nouveau système (MembershipRole)
   */
  private async checkMembershipScope(
    membershipId: string,
    targetDepartmentId: string,
  ): Promise<boolean | null> {
    if (!this.membershipRepository || !membershipId) {
      return null; // Pas disponible, essayer autre méthode
    }

    const targetDepartmentNumber = Number(targetDepartmentId);
    if (!Number.isFinite(targetDepartmentNumber)) {
      return null;
    }

    const cacheKey = `${membershipId}:${targetDepartmentNumber}`;
    this.pruneMembershipScopeCache();
    const cachedResult = this.membershipScopeCache.get(cacheKey);
    if (cachedResult && cachedResult.expiresAt > Date.now()) {
      return cachedResult.allow;
    }

    try {
      const membership = await this.membershipRepository.findOne({
        where: { id: membershipId },
        relations: ['roles'],
      });

      if (!membership) {
        return null; // Membership non trouvé, essayer autre méthode
      }

      // Vérifier si membership a accès global
      if (!membership.departmentId) {
        // Accès global via membership
        return true;
      }

      // Vérifier rôles actifs avec portée
      const activeRoles = membership.getActiveRoles();

      // Rôles hiérarchiques = accès global
      const hierarchicalRoles = [
        StaffRole.SUPER_ADMIN,
        StaffRole.ADMIN_HOPITAL,
        StaffRole.MEDECIN_DIRECTEUR,
      ];
      const hasHierarchicalRole = activeRoles.some((role) =>
        hierarchicalRoles.includes(role.role as StaffRole),
      );

      if (hasHierarchicalRole) {
        return true; // Accès global
      }

      // Vérifier portée des rôles
      let allow = false;
      for (const role of activeRoles) {
        // Rôle avec portée GLOBAL = accès à tout
        if (role.scope === RoleScope.GLOBAL) {
          allow = true;
          break;
        }

        // Rôle avec portée DEPARTMENT = vérifier département
        if (role.scope === RoleScope.DEPARTMENT) {
          if (role.departmentId === targetDepartmentNumber) {
            allow = true;
            break;
          }
        }

        // Rôle TEMPORARY ou PROJECT = vérifier département si défini
        if (
          (role.scope === RoleScope.TEMPORARY ||
            role.scope === RoleScope.PROJECT) &&
          role.departmentId
        ) {
          if (role.departmentId === targetDepartmentNumber) {
            allow = true;
            break;
          }
        }
      }

      // Vérifier departmentId du membership
      if (!allow && membership.departmentId === targetDepartmentNumber) {
        allow = true;
      }

      this.membershipScopeCache.set(cacheKey, {
        allow,
        expiresAt: Date.now() + DepartmentScopeGuard.CACHE_TTL_MS,
      });
      return allow;
    } catch (error) {
      this.logger.error(
        `Erreur lors de la vérification du membership scope: ${error}`,
      );
      return null; // Erreur, essayer autre méthode
    }
  }

  private pruneMembershipScopeCache(): void {
    const now = Date.now();

    for (const [key, value] of this.membershipScopeCache.entries()) {
      if (value.expiresAt <= now) {
        this.membershipScopeCache.delete(key);
      }
    }

    while (
      this.membershipScopeCache.size > DepartmentScopeGuard.MAX_CACHE_SIZE
    ) {
      const oldestKey = this.membershipScopeCache.keys().next().value;
      if (!oldestKey) break;
      this.membershipScopeCache.delete(oldestKey);
    }
  }

  /**
   * Vérifier accès via ancien système (Staff.departmentId)
   */
  private checkStaffDepartment(
    staff: Staff,
    targetDepartmentId: string,
  ): boolean | null {
    // Rôles avec accès global (ancien système)
    const globalRoles = ['ADMIN_LOCAL', 'ADMIN_GLOBAL'];

    // Les nouveaux rôles hiérarchiques restent globaux via MembershipRole (non via Staff)
    if (globalRoles.includes(staff.role as any)) {
      return true; // Accès global
    }

    // Si staff n'a pas de département = accès global (par défaut)
    if (!staff.departmentId) {
      return true;
    }

    // Vérifier correspondance département
    return staff.departmentId.toString() === targetDepartmentId;
  }
}
