/**
 * 📋 src/staff/exceptions/rbac.exception.ts
 *
 * Exceptions RBAC cohérentes et informatives.
 *
 * ✅ OBJECTIF :
 * - Fournir des messages d'erreur détaillés et utiles
 * - Faciliter le débogage et l'audit
 * - Standardiser les réponses d'erreur RBAC
 */

import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { StaffRole } from '../entities/membership-role.entity';

/**
 * 🚫 Exception : Rôle insuffisant.
 *
 * Utilisé quand un utilisateur n'a pas le rôle requis pour une action.
 */
export class InsufficientRoleException extends ForbiddenException {
  constructor(
    requiredRoles: StaffRole[],
    userRole?: StaffRole,
    action?: string,
  ) {
    const actionText = action ? ` pour ${action}` : '';
    const userRoleText = userRole ? ` (vous avez: ${userRole})` : '';
    const requiredList = requiredRoles.join(', ');

    const message = `Accès refusé. Rôle requis${actionText}: ${requiredList}${userRoleText}`;

    super({
      message,
      error: 'INSUFFICIENT_ROLE',
      code: 'RBAC_001',
      requiredRoles,
      userRole,
      action,
    });
  }
}

/**
 * 🚫 Exception : Membership inactive.
 *
 * Utilisé quand le membership n'est pas ACTIVE.
 */
export class InactiveMembershipException extends UnauthorizedException {
  constructor(membershipId: string, status: string) {
    const statusMessages: Record<string, string> = {
      PENDING: "votre membership est en attente d'activation",
      SUSPENDED: 'votre membership a été suspendu',
      TERMINATED: 'votre membership a été terminé',
    };

    const message =
      statusMessages[status] || `votre membership est inactif (${status})`;

    super({
      message: `Accès refusé. ${message}.`,
      error: 'INACTIVE_MEMBERSHIP',
      code: 'AUTH_002',
      membershipId,
      status,
    });
  }
}

/**
 * 🚫 Exception : Membership expiré.
 *
 * Utilisé quand le membership a dépassé sa date d'expiration.
 */
export class ExpiredMembershipException extends UnauthorizedException {
  constructor(membershipId: string, expiresAt: Date) {
    const message = `Accès refusé. Votre membership a expiré le ${expiresAt.toLocaleDateString('fr-FR')}.`;

    super({
      message,
      error: 'EXPIRED_MEMBERSHIP',
      code: 'AUTH_003',
      membershipId,
      expiresAt,
    });
  }
}

/**
 * 🚫 Exception : Membership pas encore actif.
 *
 * Utilisé quand la date de début du membership est dans le futur.
 */
export class FutureMembershipException extends UnauthorizedException {
  constructor(membershipId: string, startsAt: Date) {
    const message = `Accès refusé. Votre membership ne sera actif que le ${startsAt.toLocaleDateString('fr-FR')}.`;

    super({
      message,
      error: 'FUTURE_MEMBERSHIP',
      code: 'AUTH_004',
      membershipId,
      startsAt,
    });
  }
}

/**
 * 🚫 Exception : Violation d'isolation de tenant.
 *
 * Utilisé quand un utilisateur tente d'accéder à une ressource d'une autre structure.
 */
export class TenantViolationException extends ForbiddenException {
  constructor(attemptedStructureId: string, allowedStructureId: string) {
    const message = `Accès refusé. Vous ne pouvez accéder qu'aux ressources de votre propre structure.`;

    super({
      message,
      error: 'TENANT_VIOLATION',
      code: 'TENANT_001',
      attemptedStructureId,
      allowedStructureId,
    });
  }
}

/**
 * 🚫 Exception : Violation de périmètre départemental.
 *
 * Utilisé quand un utilisateur tente d'accéder à un patient/ressource d'un autre département.
 */
export class DepartmentScopeViolationException extends ForbiddenException {
  constructor(
    attemptedDepartmentId: number,
    allowedDepartmentIds: number[],
    resourceType?: string,
  ) {
    const resourceText = resourceType ? ` ${resourceType}` : '';
    const allowedList = allowedDepartmentIds.join(', ');

    const message = `Accès refusé. Vous ne pouvez accéder qu'aux${resourceText} de vos départements assignés (${allowedList}).`;

    super({
      message,
      error: 'DEPARTMENT_SCOPE_VIOLATION',
      code: 'SCOPE_001',
      attemptedDepartmentId,
      allowedDepartmentIds,
      resourceType,
    });
  }
}

/**
 * 🚫 Exception : Données sensibles.
 *
 * Utilisé quand un utilisateur tente d'accéder à des données sensibles sans permission suffisante.
 */
export class SensitiveDataAccessException extends ForbiddenException {
  constructor(dataType: string, requiredRole?: StaffRole) {
    const roleText = requiredRole ? ` (rôle requis: ${requiredRole})` : '';
    const message = `Accès refusé aux données sensibles: ${dataType}${roleText}.`;

    super({
      message,
      error: 'SENSITIVE_DATA_ACCESS',
      code: 'DATA_001',
      dataType,
      requiredRole,
    });
  }
}

/**
 * 🚫 Exception : Action non autorisée pour ce contexte.
 *
 * Utilisé pour les violations de logique métier liée aux permissions.
 */
export class UnauthorizedActionException extends ForbiddenException {
  constructor(action: string, reason?: string) {
    const reasonText = reason ? ` : ${reason}` : '';
    const message = `Action non autorisée: ${action}${reasonText}.`;

    super({
      message,
      error: 'UNAUTHORIZED_ACTION',
      code: 'BUSINESS_001',
      action,
      reason,
    });
  }
}

/**
 * 🚫 Exception : Self-only violation.
 *
 * Utilisé quand un utilisateur essaie de modifier/supprimer une ressource qui ne lui appartient pas.
 */
export class SelfOnlyViolationException extends ForbiddenException {
  constructor(
    resourceType: string,
    actualOwnerId: string,
    attemptedId: string,
  ) {
    const message = `Accès refusé. Vous ne pouvez modifier/supprimer que votre propre ${resourceType}.`;

    super({
      message,
      error: 'SELF_ONLY_VIOLATION',
      code: 'OWNERSHIP_001',
      resourceType,
      actualOwnerId,
      attemptedId,
    });
  }
}

/**
 * Classe helper pour construire des exceptions RBAC cohérentes.
 */
export class RbacExceptionFactory {
  /**
   * Créer une exception pour rôle insuffisant.
   */
  static insufficientRole(
    requiredRoles: StaffRole[],
    userRole?: StaffRole,
    action?: string,
  ): InsufficientRoleException {
    return new InsufficientRoleException(requiredRoles, userRole, action);
  }

  /**
   * Créer une exception pour membership inactif.
   */
  static inactiveMembership(
    membershipId: string,
    status: string,
  ): InactiveMembershipException {
    return new InactiveMembershipException(membershipId, status);
  }

  /**
   * Créer une exception pour membership expiré.
   */
  static expiredMembership(
    membershipId: string,
    expiresAt: Date,
  ): ExpiredMembershipException {
    return new ExpiredMembershipException(membershipId, expiresAt);
  }

  /**
   * Créer une exception pour violation de périmètre départemental.
   */
  static departmentScopeViolation(
    attemptedDepartmentId: number,
    allowedDepartmentIds: number[],
    resourceType?: string,
  ): DepartmentScopeViolationException {
    return new DepartmentScopeViolationException(
      attemptedDepartmentId,
      allowedDepartmentIds,
      resourceType,
    );
  }

  /**
   * Créer une exception pour accès à données sensibles.
   */
  static sensitiveDataAccess(
    dataType: string,
    requiredRole?: StaffRole,
  ): SensitiveDataAccessException {
    return new SensitiveDataAccessException(dataType, requiredRole);
  }

  /**
   * Créer une exception pour self-only violation.
   */
  static selfOnlyViolation(
    resourceType: string,
    actualOwnerId: string,
    attemptedId: string,
  ): SelfOnlyViolationException {
    return new SelfOnlyViolationException(
      resourceType,
      actualOwnerId,
      attemptedId,
    );
  }
}
