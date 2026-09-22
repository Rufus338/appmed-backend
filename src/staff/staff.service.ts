// 📁 src/staff/staff.service.ts
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ConflictException,
  Logger,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff } from './staff.entity';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { UpdateIdentityDto } from './dto/update-identity.dto';
import { UpdateMembershipDto } from './dto/update-membership.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { RevokeRoleDto } from './dto/revoke-role.dto';
import { StaffResponseDto } from './dto/staff-response.dto';
import { User } from '../user/user.entity';
import { JwtService } from '@nestjs/jwt';
import { LoginStaffDto } from './dto/login-staff.dto';
import { plainToInstance } from 'class-transformer';
import { HashService } from '../security/hash.service';
import { StaffRole as LegacyStaffRole } from './staff.entity';
import { StaffRole, RoleScope } from './entities/membership-role.entity';
import { MembershipRole } from './entities/membership-role.entity';
import { AuditService } from '../audit/audit.service'; // ✅ MOYEN #37
import { Optional, Inject, forwardRef } from '@nestjs/common';
import { AuditAction, AuditResourceType } from '../audit/audit.entity'; // ✅ MOYEN #37
import { randomBytes, randomInt } from 'crypto'; // ✅ NOUVEAU : Pour génération password temporaire et tokens
import { NotificationService } from '../notification/notification.service'; // ✅ NOUVEAU
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity'; // ✅ NOUVEAU
import { InvitationService } from './services/invitation.service'; // ✅ NOUVEAU SIH
import {
  StaffMembership,
  MembershipStatus,
} from './entities/staff-membership.entity'; // ✅ NOUVEAU
import { Identity } from '../auth/entities/identity.entity'; // ✅ NOUVEAU
import { EmailService } from '../email/email.service'; // ✅ CORRIGÉ : Import direct pour injection correcte
import { CloudflareR2Service } from '../cloudflare-r2/cloudflare-r2.service';
import { QuotaService } from '../quota/services/quota.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { canInviteRoles, canRevokeRole } from './permissions/role-groups';

@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(MembershipRole)
    private readonly roleRepo: Repository<MembershipRole>,
    private readonly jwtService: JwtService,
    private readonly hashService: HashService,
    @Optional()
    private readonly auditService?: AuditService, // make optional for tests
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService, // ✅ NOUVEAU
    @Optional()
    @Inject(forwardRef(() => EmailService))
    private readonly emailService?: EmailService, // ✅ CORRIGÉ : Injection correcte du EmailService
    @Optional()
    private readonly invitationService?: InvitationService, // ✅ NOUVEAU SIH
    private readonly r2Service?: CloudflareR2Service,
    @Optional()
    private readonly quotaService?: QuotaService,
    @Inject(CACHE_MANAGER) private readonly cacheManager?: Cache,
  ) {}

  /**
   * 🔄 MAPPING RÔLES : Ancienne enum → Nouvelle enum SIH
   */
  private mapLegacyRoleToNewRole(legacyRole: any): StaffRole {
    switch (legacyRole) {
      case 'MEDECIN':
        return StaffRole.MEDECIN_SIMPLE;
      case 'ADMIN_LOCAL':
        return StaffRole.ADMIN_HOPITAL;
      case 'INFIRMIER':
        return StaffRole.INFIRMIER_SIMPLE;
      case 'PHARMACIEN':
        return StaffRole.PHARMACIEN;
      case 'LABO':
        return StaffRole.LABORANTIN;
      case 'SECRETAIRE':
        return StaffRole.SECRETAIRE;
      default:
        return StaffRole.MEDECIN_SIMPLE; // fallback
    }
  }

  /**
   * 🔄 MAPPING RÔLES : Nouvelle enum SIH → Ancienne enum (pour compatibilité DB)
   */
  private mapNewRoleToLegacyRole(newRole: StaffRole): LegacyStaffRole {
    switch (newRole) {
      case StaffRole.ADMIN_HOPITAL:
        return LegacyStaffRole.ADMIN_LOCAL;
      case StaffRole.MEDECIN_DIRECTEUR:
      case StaffRole.MEDECIN_CHEF_SERVICE:
      case StaffRole.MEDECIN_SUPERVISEUR:
      case StaffRole.MEDECIN_SIMPLE:
      case StaffRole.MEDECIN_STAGIAIRE:
        return LegacyStaffRole.MEDECIN;
      case StaffRole.INFIRMIER_CHEF:
      case StaffRole.INFIRMIER_SUPERVISEUR:
      case StaffRole.INFIRMIER_SIMPLE:
      case StaffRole.INFIRMIER_STAGIAIRE:
        return LegacyStaffRole.INFIRMIER;
      case StaffRole.PHARMACIEN:
        return LegacyStaffRole.PHARMACIEN;
      case StaffRole.LABORANTIN:
        return LegacyStaffRole.LABO;
      case StaffRole.SECRETAIRE:
        return LegacyStaffRole.SECRETAIRE;
      default:
        return LegacyStaffRole.MEDECIN; // fallback
    }
  }

  /**
   * 📧 Traduction des rôles pour les emails
   */
  private translateRoleForEmail(role: string): string {
    const translations: Record<string, string> = {
      MEDECIN: 'Médecin',
      INFIRMIER: 'Infirmier(ère)',
      PHARMACIEN: 'Pharmacien(ne)',
      SECRETAIRE: 'Secrétaire',
      LABO: 'Technicien de laboratoire',
      ADMIN_LOCAL: 'Administrateur local',
      ADMIN_GLOBAL: 'Administrateur global',
    };
    return translations[role] || role;
  }

  /**
   * 🎯 CRÉER INVITATION STAFF (Workflow SIH conforme)
   *
   * WORKFLOW:
   * 1. Vérifier permissions admin
   * 2. Créer invitation via InvitationService
   * 3. Envoyer email d'invitation
   *
   * ❌ NE DEMANDE PLUS de données personnelles (prenom, nom, telephone)
   * ✅ Admin fournit SEULEMENT: email, roles[], departmentId
   * ✅ Staff complètera ses infos à l'acceptation (3-step workflow)
   */
  async createInvitation(
    dto: CreateStaffDto,
    requestingStaff: any,
    requestingIdentity?: any,
    requestingMembership?: any,
    isOwner: boolean = false,
  ): Promise<{
    invitationId: string;
    requiresPasswordSetup: boolean;
    message: string;
  }> {
    // 1. Vérifications de sécurité
    // ✅ Priorité: Si membership est fourni, utiliser son structureId (UUID)
    let structureId =
      requestingMembership?.structureId ||
      requestingIdentity?.staffMembership?.structureId ||
      dto.structureId ||
      (requestingStaff?.user?.id ?? requestingStaff?.structureId);

    if (!structureId) {
      throw new BadRequestException('Structure ID manquant');
    }

    // Valider que structureId est un UUID valide (pas un nombre legacy)
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(String(structureId))) {
      this.logger.warn(`⚠️ structureId invalide (pas UUID): ${structureId}`);
      throw new BadRequestException(
        `Structure ID invalide - doit être un UUID valide, reçu: ${structureId}`,
      );
    }

    // 2. ✅ Vérifier permissions (système nouveau - MembershipRole)
    // Rôles autorisés pour inviter du staff:
    // - ADMIN_HOPITAL: Administrateur de la structure
    // - MEDECIN_DIRECTEUR: Médecin directeur
    // - MEDECIN_CHEF_SERVICE: Chef de service
    // - INFIRMIER_CHEF: Chef infirmier

    const invitationAllowedRoles = [
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.INFIRMIER_CHEF,
    ];

    // Charger le rôle actuel du demandeur
    let hasPermission = false;

    // ✅ OWNER BYPASS: le compte propriétaire de structure a les droits suprêmes sur sa structure
    if (isOwner && requestingMembership?.structureId) {
      hasPermission = true;
      this.logger.debug(
        `✅ Owner permissions bypass: structure=${requestingMembership.structureId}`,
      );
    }

    if (!hasPermission && requestingMembership?.id) {
      // Charger tous les rôles de ce membership
      const allRoles = await this.roleRepo.find({
        where: {
          membershipId: requestingMembership.id,
        },
      });

      // Vérifier s'il y a un rôle actif et autorisé
      const now = new Date();
      const activeRole = allRoles.find(
        (r: MembershipRole) =>
          (!r.validFrom || r.validFrom <= now) &&
          (!r.validTo || r.validTo >= now) &&
          !r.isRevoked &&
          invitationAllowedRoles.includes(r.role as StaffRole),
      );

      if (activeRole) {
        hasPermission = true;
        this.logger.debug(
          `✅ Permissions vérifiées: ${requestingIdentity?.email} a rôle ${activeRole.role}`,
        );
      }
    }

    // ✅ Fallback UUID système pour les flux owner sans Identity
    const systemActorId = '00000000-0000-0000-0000-000000000000';
    const invitedByActorId =
      requestingIdentity?.id ||
      requestingMembership?.identityId ||
      systemActorId;

    if (!hasPermission) {
      this.logger.warn(
        `❌ Permission refusée: ${requestingIdentity?.email} n'a pas les permissions pour inviter du staff`,
      );
      throw new ForbiddenException(
        'Seuls les administrateurs et cadres cliniques (MEDECIN_DIRECTEUR, MEDECIN_CHEF_SERVICE, INFIRMIER_CHEF) peuvent inviter du staff',
      );
    }

    // ⚠️ SÉCURITÉ SUPPLÉMENTAIRE: Vérifier qu'on n'essaie pas d'inviter dans une autre structure
    // L'utilisateur peut seulement inviter du staff à la structure dont il a le membership actuel
    if (dto.structureId && dto.structureId !== structureId) {
      this.logger.warn(
        `❌ Tentative d'inviter à une structure différente: demandé=${dto.structureId}, membership=${structureId}`,
      );
      throw new ForbiddenException(
        'Vous ne pouvez inviter du staff que pour la structure actuelle. Structures différentes détectées.',
      );
    }

    // 3. ✅ Structure validation
    // Note: On trust que membership.structureId est valide (vérification faite au niveau auth)
    // Pas de vérification legacy User nécessaire puisque structureId est UUID nouveau système
    if (!structureId || typeof structureId !== 'string') {
      throw new BadRequestException('Structure ID invalide ou manquant');
    }

    // 4. Créer invitation via InvitationService
    if (!this.invitationService) {
      throw new Error('InvitationService not available');
    }

    // MAX STAFF ENFORCEMENT: check subscription limit before creating invitation
    if (this.quotaService) {
      await this.quotaService.checkStaffLimit(structureId);
    }

    // ✅ PHASE 2b SECURITY: Vérification de la hiérarchie des rôles (anti-privilege escalation)
    // Un invitant ne peut pas inviter quelqu'un avec un niveau de privilège >= au sien.
    if (!isOwner && dto.roles?.length) {
      const now = new Date();
      const inviterActiveRoles: StaffRole[] = [];

      if (requestingMembership?.id) {
        const allInviterRoles = await this.roleRepo.find({
          where: { membershipId: requestingMembership.id },
        });
        for (const r of allInviterRoles) {
          if (
            (!r.validFrom || r.validFrom <= now) &&
            (!r.validTo || r.validTo >= now) &&
            !r.isRevoked
          ) {
            inviterActiveRoles.push(r.role as StaffRole);
          }
        }
      }

      if (inviterActiveRoles.length > 0) {
        const hierarchyCheck = canInviteRoles(
          inviterActiveRoles,
          dto.roles as StaffRole[],
        );
        if (!hierarchyCheck.allowed) {
          this.logger.warn(
            `❌ Privilege escalation attempt: ${requestingIdentity?.email} tried to invite role ${hierarchyCheck.forbiddenRole}`,
          );
          throw new ForbiddenException(
            `Vous n'êtes pas autorisé à inviter un membre avec le rôle "${hierarchyCheck.forbiddenRole}". ` +
              `Ce rôle dépasse votre niveau de privilège.`,
          );
        }
      }
    }

    try {
      const invitationResult = await this.invitationService.createInvitation({
        email: dto.email,
        structureId,
        departmentId: dto.departmentId
          ? parseInt(String(dto.departmentId), 10)
          : undefined,
        roles: dto.roles as StaffRole[], // ✅ roles est déjà StaffRole[]
        invitedBy: invitedByActorId,
        // ✅ Pas de données personnelles (staff les remplira à l'acceptation)
      });

      this.logger.log(
        `✅ Invitation staff créée: ${invitationResult.invitationId} pour ${dto.email}`,
      );

      // 📧 Envoyer email d'invitation
      if (!this.emailService) {
        throw new Error(
          'EmailService not available - invitation email cannot be sent',
        );
      }

      try {
        const invitedByStaff = requestingStaff?.user?.prenom
          ? `${requestingStaff.user.prenom} ${requestingStaff.user.nom}`
          : requestingStaff?.email || 'Administrateur';

        // Lien d'acceptation - utiliser le token pour le workflow RGPD
        const acceptanceLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-invitation?token=${invitationResult.token}`;
        const appLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`;

        // Date d'expiration (7 jours par défaut)
        const expirationDate = new Date();
        expirationDate.setDate(expirationDate.getDate() + 7);

        // Traduction des rôles pour email
        const rolesText = dto.roles
          .map((role) => this.translateRoleForEmail(String(role)))
          .join(', ');

        await this.emailService.sendStaffInvitationEmail(dto.email, {
          inviteeName: 'Nouveau membre du staff', // ✅ Pas de nom puisque l'admin ne le fournit pas
          structureName: 'MediQora', // ✅ Utiliser valeur par défaut (structure UUID n'a pas de name)
          role: rolesText, // ✅ Multiple roles
          invitedByName: invitedByStaff,
          existingAccount: false,
          acceptanceLink,
          appLink,
          expirationDate: expirationDate.toLocaleDateString('fr-FR'),
          supportEmail: 'contact@mediqora.org', // ✅ Valeur par défaut
        });

        this.logger.log(`✅ Email d'invitation envoyé à ${dto.email}`);
      } catch (emailError) {
        const emailErrorMessage =
          emailError instanceof Error ? emailError.message : 'Unknown error';
        this.logger.error(
          `❌ Erreur lors de l'envoi de l'email d'invitation (${dto.email}): ${emailErrorMessage}`,
        );
        throw new BadRequestException(
          `Invitation créée mais email non envoyé à ${dto.email}. Détail: ${emailErrorMessage}`,
        );
      }

      return invitationResult;
    } catch (error) {
      this.logger.error(
        `❌ Erreur création invitation staff: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }

  /**
   * @deprecated
   * Compatibilité legacy: création directe (restreinte aux tests uniquement).
   * En production, utiliser `createInvitation()` (Identity + StaffMembership).
   */
  async create(dto: CreateStaffDto, staffOrUser: any): Promise<any> {
    // Bloquer la création directe pour forcer l'utilisation du workflow invitation
    throw new BadRequestException(
      'Création directe de Staff dépréciée. Utiliser le flux Identity/StaffMembership via POST /staff/invite. ' +
        'Workflow: 1. Admin invites (email + roles) → 2. Staff accepts (password) → 3. Staff completes identity',
    );
  }

  /**
   * @deprecated
   * Compatibilité legacy: login direct Staff (tests uniquement).
   * En SIH, utiliser AuthSecureService (authentification unifiée).
   */
  async login(dto: { email: string; password: string }): Promise<any> {
    const normalizedEmail = dto.email?.toLowerCase().trim();
    const staff = await this.staffRepo.findOne({
      where: { email: normalizedEmail, isActive: true, isDeleted: false },
      relations: ['user'],
    });

    if (!staff) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    const isValid = await this.hashService.compare(
      dto.password,
      staff.password,
    );
    if (!isValid) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    const token = this.jwtService.sign({
      sub: staff.id,
      email: staff.email,
      role: staff.role,
      userId: staff.user?.id,
    });

    return {
      access_token: token,
      staff,
    };
  }

  /**
   * Générer un mot de passe temporaire sécurisé
   */
  private generateSecurePassword(): string {
    // Format: 3 mots + 2 chiffres + 1 symbole (ex: Alpha7Beta2!)
    const words = [
      'Alpha',
      'Beta',
      'Gamma',
      'Delta',
      'Sigma',
      'Omega',
      'Theta',
    ];
    const symbols = ['!', '@', '#', '$', '%'];

    const word1 = words[this.secureRandomInt(words.length)];
    const num1 = this.secureRandomInt(10);
    const word2 = words[this.secureRandomInt(words.length)];
    const num2 = this.secureRandomInt(10);
    const symbol = symbols[this.secureRandomInt(symbols.length)];

    return `${word1}${num1}${word2}${num2}${symbol}`;
  }

  /** ✅ Aléa cryptographique borné [0, max) — jamais Math.random pour un secret. */
  private secureRandomInt(max: number): number {
    return randomInt(max);
  }

  // ❌ SUPPRIMÉ - Login staff direct non conforme SIH
  // Utiliser AuthSecureService.login() puis selectStructure()
  // Workflow: /auth/unified-login → /auth/select-structure

  async findAllByUser(userId: number, limit: number = 1000) {
    const cacheVersion = await this.getStaffCacheVersion(userId);
    const cacheKey = `staff:v${cacheVersion}:by-user:${userId}:${limit}`;
    if (this.cacheManager) {
      const cached = await this.cacheManager.get<any>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    // ✅ ÉLEVÉ #23: Ajouter limite par défaut pour éviter charge mémoire excessive
    const staffList = await this.staffRepo.find({
      where: { user: { id: userId }, isDeleted: false },
      relations: ['user'],
      take: limit, // ✅ Limite par défaut
      order: { createdAt: 'DESC' },
    });

    const response = {
      message: 'Liste des membres du staff',
      data: plainToInstance(StaffResponseDto, staffList, {
        excludeExtraneousValues: true,
      }),
    };

    if (this.cacheManager) {
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
    }

    return response;
  }

  async findByUserId(userId: number): Promise<Staff | null> {
    const staff = await this.staffRepo.findOne({
      where: { user: { id: userId } },
      relations: ['user'],
    });

    return staff;
  }

  async update(id: number, dto: UpdateStaffDto, requestingStaffId: number) {
    // Récupérer le staff qui fait la requête pour vérifier son rôle
    const requestingStaff = await this.staffRepo.findOne({
      where: { id: requestingStaffId },
      relations: ['user'],
    });

    if (!requestingStaff) {
      throw new ForbiddenException('Staff demandeur non trouvé');
    }

    // Récupérer le staff à modifier
    const staff = await this.staffRepo.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    // Règle d'accès: self-only OU ADMIN_LOCAL de la même structure
    const isSelf = id === requestingStaffId;
    const isAdminLocal = requestingStaff.role === LegacyStaffRole.ADMIN_LOCAL;
    const isSameStructure = requestingStaff.user.id === staff.user.id;

    if (!isSelf && !(isAdminLocal && isSameStructure)) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que votre propre compte ou les comptes de votre structure (ADMIN_LOCAL uniquement)',
      );
    }

    // Déterminer le rôle final (nouveau rôle ou rôle actuel)
    const nextRole = dto.role ?? staff.role;

    // Validation métier: numeroOrdre obligatoire pour MEDECIN, INFIRMIER et PHARMACIEN
    const nextNumeroOrdre =
      dto.numeroOrdre !== undefined ? dto.numeroOrdre : staff.numeroOrdre;
    if (
      (nextRole === LegacyStaffRole.MEDECIN ||
        nextRole === LegacyStaffRole.INFIRMIER ||
        nextRole === LegacyStaffRole.PHARMACIEN) &&
      !nextNumeroOrdre?.trim()
    ) {
      throw new BadRequestException(
        "Le numéro d'ordre est obligatoire pour les médecins et infirmiers",
      );
    }

    // Vérifier l'unicité du matricule si modifié
    if (dto.matricule && dto.matricule !== staff.matricule) {
      const existingStaffByMatricule = await this.staffRepo.findOne({
        where: {
          matricule: dto.matricule,
          user: { id: staff.user.id },
        },
      });

      if (existingStaffByMatricule && existingStaffByMatricule.id !== id) {
        throw new ConflictException(
          `Un staff avec le matricule ${dto.matricule} existe déjà dans cette structure`,
        );
      }
    }

    // Vérifier l'unicité de l'email si modifié
    if (dto.email && dto.email !== staff.email) {
      const existingStaffByEmail = await this.staffRepo.findOne({
        where: {
          email: dto.email,
          user: { id: staff.user.id },
        },
      });

      if (existingStaffByEmail && existingStaffByEmail.id !== id) {
        throw new ConflictException(
          `Un staff avec l'email ${dto.email} existe déjà dans cette structure`,
        );
      }
    }

    // Hacher le mot de passe si fourni
    if (dto.password) {
      dto.password = await this.hashService.hash(dto.password);
    }

    const oldValues = {
      email: staff.email,
      role: staff.role,
      nom: staff.nom,
      prenom: staff.prenom,
      telephone: staff.telephone,
      positionTitle: staff.positionTitle,
      isActive: staff.isActive,
    };

    // Protection contre le Mass Assignment : seules les propriétés autorisées sont extraites
    const allowedKeys = [
      'email',
      'role',
      'nom',
      'prenom',
      'telephone',
      'positionTitle',
      'isActive',
      'numeroOrdre',
      'speciality',
      'matricule',
      'password',
      'departmentId',
    ];
    Object.keys(dto).forEach((key) => {
      if (
        allowedKeys.includes(key) &&
        dto[key as keyof UpdateStaffDto] !== undefined
      ) {
        (staff as any)[key] = dto[key as keyof UpdateStaffDto];
      }
    });
    const updatedStaff = await this.staffRepo.save(staff);
    await this.bumpStaffCacheVersion(staff.user.id);

    // ✅ MOYEN #37: Logger l'action sensible de modification
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: updatedStaff.id,
        staffId: requestingStaffId,
        userId: staff.user.id,
        endpoint: `/api/staff/${id}`,
        httpMethod: 'PATCH',
        oldValues,
        newValues: {
          email: updatedStaff.email,
          role: updatedStaff.role,
          nom: updatedStaff.nom,
          prenom: updatedStaff.prenom,
          telephone: updatedStaff.telephone,
          positionTitle: updatedStaff.positionTitle,
          isActive: updatedStaff.isActive,
        },
        metadata: {
          message: 'Staff modifié',
        },
      });
    }

    return {
      message: 'Staff mis à jour avec succès',
      data: plainToInstance(StaffResponseDto, updatedStaff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async remove(id: number, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: { id, user: { id: userId } },
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    // Soft delete: marquer comme supprimé et désactivé
    staff.isDeleted = true;
    staff.isActive = false;
    await this.staffRepo.save(staff);
    await this.bumpStaffCacheVersion(userId);

    // ✅ MOYEN #37: Logger l'action sensible de suppression
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.STAFF,
        resourceId: id,
        staffId: userId, // Note: userId est passé en paramètre, devrait être staffId
        userId: staff.user.id,
        endpoint: `/api/staff/${id}`,
        httpMethod: 'DELETE',
        oldValues: {
          id: staff.id,
          email: staff.email,
          role: staff.role,
          nom: staff.nom,
          prenom: staff.prenom,
        },
        metadata: {
          message: 'Staff archivé (soft delete)',
        },
      });
    }

    return {
      message: 'Staff archivé avec succès',
      data: { id, isDeleted: true, isActive: false },
    };
  }

  /**
   * ✅ Archive un membership de la structure courante sans supprimer l'identité globale.
   */
  async archiveMembership(
    membershipId: string,
    userId: number,
    structureId: string,
    requesterMembership?: StaffMembership,
  ) {
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId, structureId },
      relations: ['identity'],
    });

    if (!membership) {
      throw new NotFoundException('Membership non trouvé pour cette structure');
    }

    return this.archiveMembershipRecord(
      membership,
      userId,
      structureId,
      requesterMembership,
      `/api/staff/membership/${membershipId}`,
    );
  }

  /**
   * ✅ Suppression hybride: supporte ID legacy numérique ET UUID (membership/identity)
   * - numeric -> archive Staff legacy
   * - uuid -> termine + soft-delete le StaffMembership de la structure courante
   */
  async removeByIdentifier(
    identifier: string,
    userId: number,
    structureId: string,
    requesterMembership?: StaffMembership,
  ) {
    const trimmedIdentifier = String(identifier || '').trim();

    // 1) Compatibilité legacy: ID numérique
    if (/^\d+$/.test(trimmedIdentifier)) {
      return this.remove(parseInt(trimmedIdentifier, 10), userId);
    }

    // 2) Nouveau SIH: UUID membershipId ou identityId
    const membership = await this.membershipRepo.findOne({
      where: [
        { id: trimmedIdentifier, structureId },
        { identityId: trimmedIdentifier, structureId },
      ],
      relations: ['identity'],
    });

    if (!membership) {
      throw new NotFoundException(
        'Staff non trouvé pour cet identifiant dans votre structure',
      );
    }

    return this.archiveMembershipRecord(
      membership,
      userId,
      structureId,
      requesterMembership,
      `/api/staff/${trimmedIdentifier}`,
    );
  }

  private async archiveMembershipRecord(
    membership: StaffMembership,
    userId: number,
    structureId: string,
    requesterMembership?: StaffMembership,
    endpointPath?: string,
  ) {
    const archivedBy =
      requesterMembership?.identityId ||
      requesterMembership?.id ||
      '00000000-0000-0000-0000-000000000000';

    const oldValues = {
      membershipId: membership.id,
      identityId: membership.identityId,
      status: membership.status,
      endDate: membership.endDate,
      deletedAt: membership.deletedAt,
    };

    // Idempotence: déjà archivé
    if (
      membership.status === MembershipStatus.TERMINATED ||
      membership.isDeleted()
    ) {
      return {
        message: 'Membership déjà archivé. L’identité globale est conservée.',
        data: {
          membershipId: membership.id,
          identityId: membership.identityId,
          status: membership.status,
          isDeleted: membership.isDeleted(),
          identityPreserved: true,
        },
      };
    }

    membership.terminate(archivedBy, 'Archived via staff deletion endpoint');
    membership.softDelete();
    await this.membershipRepo.save(membership);

    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.STAFF,
        resourceId: membership.id,
        staffId: userId,
        membershipId: membership.id,
        identityId: membership.identityId,
        endpoint: endpointPath || `/api/staff/membership/${membership.id}`,
        httpMethod: 'DELETE',
        oldValues,
        newValues: {
          status: membership.status,
          endDate: membership.endDate,
          deletedAt: membership.deletedAt,
          archivedBy,
        },
        metadata: {
          mode: 'membership-archive',
          structureId,
        },
      });
    }

    return {
      message:
        'Membership archivé avec succès. L’identité globale est conservée.',
      data: {
        membershipId: membership.id,
        identityId: membership.identityId,
        status: membership.status,
        isDeleted: membership.isDeleted(),
        identityPreserved: true,
      },
    };
  }

  // ✅ NOUVELLES MÉTHODES POUR LA COMPATIBILITÉ AVEC LE CONTROLLER FUSIONNÉ

  /**
   * Récupère la liste des staff avec filtres et recherche
   */
  async findAll(userId: number, query: any = {}) {
    const page = parseInt(query.page, 10) || 1;
    const limit = parseInt(query.limit, 10) || 10;
    const cacheVersion = await this.getStaffCacheVersion(userId);
    const cacheKey = `staff:v${cacheVersion}:list:${userId}:${page}:${limit}:${query.role || ''}:${query.search || ''}`;
    if (this.cacheManager) {
      const cached = await this.cacheManager.get<any>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const queryBuilder = this.staffRepo
      .createQueryBuilder('staff')
      .leftJoinAndSelect('staff.user', 'user')
      .where('user.id = :userId', { userId })
      .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false });

    // Filtre par rôle
    if (query.role) {
      queryBuilder.andWhere('staff.role = :role', { role: query.role });
    }

    // Recherche par nom ou email
    if (query.search) {
      queryBuilder.andWhere(
        '(staff.nom ILIKE :search OR staff.email ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    // Tri par date de création
    queryBuilder.orderBy('staff.createdAt', 'DESC');
    const skip = (page - 1) * limit;

    const [staffList, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const response = {
      message: 'Staff members retrieved successfully',
      total,
      data: plainToInstance(StaffResponseDto, staffList, {
        excludeExtraneousValues: true,
      }),
    };

    if (this.cacheManager) {
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
    }

    return response;
  }

  /**
   * Récupère le profil complet d'un staff
   * ✅ CRITIQUE: Isolation tenant - le staff doit appartenir à la même structure
   */
  async getProfile(staffId: number, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: {
        id: staffId,
        user: { id: userId }, // ✅ Isolation tenant stricte
      },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException(
        "Staff non trouvé ou n'appartient pas à votre structure",
      );
    }

    return {
      message: 'Staff profile retrieved successfully',
      data: plainToInstance(StaffResponseDto, staff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * Récupère les détails d'un staff par ID
   */
  /**
   * Trouver un staff par UUID public
   */
  async findByPublicId(publicId: string, userId: number): Promise<Staff> {
    const staff = await this.staffRepo.findOne({
      where: {
        publicId,
        user: { id: userId },
        isActive: true,
        isDeleted: false,
      },
      relations: ['user', 'department'],
    });

    if (!staff) {
      throw new NotFoundException('Membre du staff introuvable');
    }

    return staff;
  }

  async findOne(staffId: number, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: { id: staffId, user: { id: userId } },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    return {
      message: 'Staff details retrieved successfully',
      data: plainToInstance(StaffResponseDto, staff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * Récupère les statistiques du staff
   */
  async getStatistics(userId: number) {
    const cacheVersion = await this.getStaffCacheVersion(userId);
    const cacheKey = `staff:v${cacheVersion}:stats:${userId}`;
    if (this.cacheManager) {
      const cached = await this.cacheManager.get<any>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const startOfMonth = new Date(
      new Date().getFullYear(),
      new Date().getMonth(),
      1,
    );

    const [total, byRole, activeCount, thisMonth] = await Promise.all([
      this.staffRepo
        .createQueryBuilder('staff')
        .leftJoin('staff.user', 'user')
        .where('user.id = :userId', { userId })
        .getCount(),
      this.staffRepo
        .createQueryBuilder('staff')
        .leftJoin('staff.user', 'user')
        .select('staff.role', 'role')
        .addSelect('COUNT(*)', 'count')
        .where('user.id = :userId', { userId })
        .groupBy('staff.role')
        .getRawMany<{ role: string; count: string }>(),
      this.staffRepo
        .createQueryBuilder('staff')
        .leftJoin('staff.user', 'user')
        .where('user.id = :userId', { userId })
        .andWhere('staff.isActive = :isActive', { isActive: true })
        .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
        .getCount(),
      this.staffRepo
        .createQueryBuilder('staff')
        .leftJoin('staff.user', 'user')
        .where('user.id = :userId', { userId })
        .andWhere('staff.createdAt >= :startOfMonth', { startOfMonth })
        .getCount(),
    ]);

    const roleStats = byRole.reduce<Record<string, number>>(
      (acc: Record<string, number>, item: { role: string; count: string }) => {
        acc[item.role] = parseInt(item.count, 10);
        return acc;
      },
      {},
    );

    const response = {
      message: 'Staff statistics retrieved successfully',
      data: {
        total,
        byRole: roleStats,
        active: activeCount,
        inactive: total - activeCount,
        thisMonth,
      },
    };

    if (this.cacheManager) {
      await this.cacheManager.set(cacheKey, response, 120 * 1000);
    }

    return response;
  }

  /**
   * @deprecated Use assignRoleToMembership() instead
   * Change le rôle d'un staff (OLD ENDPOINT - use MembershipRole instead)
   */
  async changeRole(staffId: number, newRole: StaffRole, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: { id: staffId, user: { id: userId } },
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    // Mapper le nouveau rôle vers l'ancien enum pour la compatibilité DB
    const legacyRole = this.mapNewRoleToLegacyRole(newRole);

    // Validation: si le nouveau rôle est MEDECIN, INFIRMIER ou PHARMACIEN, vérifier numeroOrdre
    if (
      (legacyRole === LegacyStaffRole.MEDECIN ||
        legacyRole === LegacyStaffRole.INFIRMIER ||
        legacyRole === LegacyStaffRole.PHARMACIEN) &&
      !staff.numeroOrdre?.trim()
    ) {
      throw new BadRequestException(
        "Le numéro d'ordre doit être renseigné avant d'attribuer le rôle MEDECIN, INFIRMIER ou PHARMACIEN",
      );
    }

    staff.role = legacyRole;
    const updatedStaff = await this.staffRepo.save(staff);
    await this.bumpStaffCacheVersion(userId);

    return {
      message: 'Rôle modifié avec succès',
      data: plainToInstance(StaffResponseDto, updatedStaff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * @deprecated Use PATCH /memberships/:membershipId for status changes
   * Change le statut d'activation d'un staff (OLD ENDPOINT)
   */
  async changeStatus(staffId: number, isActive: boolean, userId: number) {
    const staff = await this.staffRepo.findOne({
      where: { id: staffId, user: { id: userId } },
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    staff.isActive = isActive;

    const updatedStaff = await this.staffRepo.save(staff);
    await this.bumpStaffCacheVersion(userId);

    return {
      message: 'Statut modifié avec succès',
      data: {
        id: updatedStaff.id,
        isActive,
        message: isActive ? 'Staff activé' : 'Staff désactivé',
      },
    };
  }

  /**
   * Trouve un staff par ID (méthode utilitaire)
   */
  async findById(id: number): Promise<Staff | null> {
    return await this.staffRepo.findOne({
      where: { id },
      relations: ['user'],
    });
  }

  /**
   * Trouve un staff par email (méthode utilitaire)
   * ✅ Filtre par isActive et isDeleted pour être cohérent avec UserService
   */
  async findByEmail(email: string): Promise<Staff | null> {
    // ✅ Normaliser l'email en lowercase pour la recherche
    const normalizedEmail = email?.toLowerCase().trim();
    if (!normalizedEmail) {
      return null;
    }

    // ✅ FIX: Utiliser findOne avec relations pour charger automatiquement tous les champs (y compris publicId)
    // Cela évite le problème du QueryBuilder avec select() explicite qui peut omettre des champs
    const staff = await this.staffRepo.findOne({
      where: {
        email: normalizedEmail,
        isActive: true,
        isDeleted: false,
      },
      relations: ['user'],
    });

    return staff;
  }

  /**
   * Méthode de debug pour voir tous les staff de toutes les structures
   * ✅ ÉLEVÉE #4: PROTÉGÉ EN PRODUCTION
   */
  async debugAllStaff() {
    // ✅ ÉLEVÉE #4: BLOQUER EN PRODUCTION
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException('Endpoint non disponible en production');
    }

    // ✅ Isolation tenant stricte même en dev
    // Cette méthode ne devrait être utilisée que par les admins système
    const allStaff = await this.staffRepo.find({
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });

    // Grouper par structure
    const staffByStructure: any = {};
    allStaff.forEach((staff: Staff) => {
      const structureId = staff.user.id;
      if (!staffByStructure[structureId]) {
        staffByStructure[structureId] = [];
      }
      staffByStructure[structureId].push({
        id: staff.id,
        nom: staff.nom,
        email: staff.email,
        role: staff.role,
        structureId: staff.user.id,
        structureName: staff.user.username,
      });
    });

    return {
      message: 'Debug - Tous les staff de toutes les structures',
      data: {
        totalStaff: allStaff.length,
        staffByStructure,
        allStaff: allStaff.map((staff: Staff) => ({
          id: staff.id,
          nom: staff.nom,
          email: staff.email,
          role: staff.role,
          structureId: staff.user.id,
          structureName: staff.user.username,
        })),
      },
    };
  }

  // ========================================
  // GESTION PHOTO DE PROFIL
  // ========================================

  /**
   * Met à jour la photo de profil d'un staff (self-only ou ADMIN_LOCAL)
   */
  async updatePhoto(
    staffId: number,
    photoUrl: string,
    requestingStaffId: number,
  ) {
    // Récupérer le staff qui fait la requête
    const requestingStaff = await this.staffRepo.findOne({
      where: { id: requestingStaffId },
      relations: ['user'],
    });

    if (!requestingStaff) {
      throw new ForbiddenException('Staff demandeur non trouvé');
    }

    // Récupérer le staff à modifier
    const staff = await this.staffRepo.findOne({
      where: { id: staffId },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    // Vérification: self-only OU ADMIN_LOCAL de la même structure
    const isSelf = staffId === requestingStaffId;
    const isAdminLocal = requestingStaff.role === LegacyStaffRole.ADMIN_LOCAL;
    const isSameStructure = requestingStaff.user.id === staff.user.id;

    if (!isSelf && !(isAdminLocal && isSameStructure)) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que votre propre photo ou celle des membres de votre structure (ADMIN_HOPITAL uniquement)',
      );
    }

    // Mettre à jour la photo
    staff.photoUrl = photoUrl;
    const updatedStaff = await this.staffRepo.save(staff);
    await this.bumpStaffCacheVersion(staff.user.id);

    return {
      message: 'Photo de profil uploadée avec succès',
      data: plainToInstance(StaffResponseDto, updatedStaff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * Supprime la photo de profil d'un staff (self-only ou ADMIN_LOCAL)
   */
  async deletePhoto(staffId: number, requestingStaffId: number) {
    // Récupérer le staff qui fait la requête
    const requestingStaff = await this.staffRepo.findOne({
      where: { id: requestingStaffId },
      relations: ['user'],
    });

    if (!requestingStaff) {
      throw new ForbiddenException('Staff demandeur non trouvé');
    }

    // Récupérer le staff à modifier
    const staff = await this.staffRepo.findOne({
      where: { id: staffId },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException('Staff non trouvé');
    }

    // Vérification: self-only OU ADMIN_LOCAL de la même structure
    const isSelf = staffId === requestingStaffId;
    const isAdminLocal = requestingStaff.role === LegacyStaffRole.ADMIN_LOCAL;
    const isSameStructure = requestingStaff.user.id === staff.user.id;

    if (!isSelf && !(isAdminLocal && isSameStructure)) {
      throw new ForbiddenException(
        'Vous ne pouvez supprimer que votre propre photo ou celle des membres de votre structure (ADMIN_HOPITAL uniquement)',
      );
    }

    // Supprimer la photo (mettre à undefined)
    staff.photoUrl = undefined;
    const updatedStaff = await this.staffRepo.save(staff);
    await this.bumpStaffCacheVersion(staff.user.id);

    return {
      message: 'Photo de profil supprimée avec succès',
      data: plainToInstance(StaffResponseDto, updatedStaff, {
        excludeExtraneousValues: true,
      }),
    };
  }

  // ========================================
  // GESTION MOT DE PASSE STAFF (NOUVEAU)
  // ========================================

  /**
   * Générer un token de réinitialisation pour staff
   */
  async generatePasswordResetToken(email: string): Promise<string | null> {
    const normalizedEmail = email.toLowerCase().trim();

    const staff = await this.staffRepo
      .createQueryBuilder('staff')
      .leftJoinAndSelect('staff.user', 'user')
      .where('LOWER(staff.email) = :email', { email: normalizedEmail })
      .andWhere('staff.isActive = :isActive', { isActive: true })
      .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
      .getOne();

    if (!staff) {
      // Ne pas révéler si l'email existe
      this.logger.warn(
        `Tentative reset pour staff inexistant: ${normalizedEmail}`,
      );
      return null;
    }

    // Générer token aléatoire sécurisé
    const resetToken = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // 1 heure

    // Sauvegarder token
    staff.resetPasswordToken = resetToken;
    staff.resetPasswordExpires = expiresAt;
    await this.staffRepo.save(staff);

    this.logger.log(`Token de réinitialisation généré pour staff ${staff.id}`);
    return resetToken;
  }

  /**
   * Réinitialiser le mot de passe du staff avec token
   */
  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    const staff = await this.staffRepo
      .createQueryBuilder('staff')
      .leftJoinAndSelect('staff.user', 'user')
      .where('staff.resetPasswordToken = :token', { token })
      .andWhere('staff.isActive = :isActive', { isActive: true })
      .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
      .getOne();

    if (!staff) {
      throw new BadRequestException('Token de réinitialisation invalide');
    }

    // Vérifier expiration
    if (
      !staff.resetPasswordExpires ||
      staff.resetPasswordExpires < new Date()
    ) {
      throw new BadRequestException('Token de réinitialisation expiré');
    }

    // Hash nouveau password
    const hashedPassword = await this.hashService.hash(newPassword);

    // Mise à jour
    staff.password = hashedPassword;
    staff.resetPasswordToken = undefined;
    staff.resetPasswordExpires = undefined;
    await this.staffRepo.save(staff);

    this.logger.log(`Mot de passe réinitialisé pour staff ${staff.id}`);

    // ✅ Email de confirmation
    if (this.emailService) {
      try {
        await this.emailService.sendStaffPasswordChangedEmail(staff);
      } catch (error) {
        this.logger.warn('Erreur envoi email password changed:', error);
      }
    }

    // ✅ Notification
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId: staff.user.id,
          type: NotificationType.PASSWORD_RESET,
          priority: NotificationPriority.HIGH,
          title: 'Mot de passe réinitialisé',
          message: 'Votre mot de passe a été réinitialisé avec succès.',
          data: { staffId: staff.id },
        });
      } catch (error) {
        this.logger.warn('Erreur notification reset:', error);
      }
    }

    // ✅ Audit log
    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          staffId: staff.id,
          userId: staff.user.id,
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.STAFF,
          resourceId: staff.id,
          endpoint: '/staff/reset-password',
          httpMethod: 'POST',
          success: true,
          metadata: { action: 'password_reset', email: staff.email },
        });
      } catch (error) {
        this.logger.warn('Erreur audit log reset:', error);
      }
    }

    return true;
  }

  /**
   * Changer le mot de passe du staff (connecté)
   */
  async changePassword(
    staffId: number,
    oldPassword: string,
    newPassword: string,
  ): Promise<void> {
    const staff = await this.staffRepo
      .createQueryBuilder('staff')
      .leftJoinAndSelect('staff.user', 'user')
      .where('staff.id = :staffId', { staffId })
      .andWhere('staff.isActive = :isActive', { isActive: true })
      .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
      .getOne();

    if (!staff) {
      throw new NotFoundException('Staff introuvable');
    }

    // Vérifier ancien password
    const isValid = await this.hashService.compare(oldPassword, staff.password);
    if (!isValid) {
      this.logger.warn(`Ancien password incorrect pour staff ${staffId}`);
      throw new UnauthorizedException('Ancien mot de passe incorrect');
    }

    // Hash nouveau password
    const hashedPassword = await this.hashService.hash(newPassword);
    staff.password = hashedPassword;
    await this.staffRepo.save(staff);

    this.logger.log(`Mot de passe changé pour staff ${staffId}`);

    // ✅ Email de confirmation
    if (this.emailService) {
      try {
        await this.emailService.sendStaffPasswordChangedEmail(staff);
      } catch (error) {
        this.logger.warn('Erreur envoi email password changed:', error);
      }
    }

    // ✅ Notification
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId: staff.user.id,
          type: NotificationType.PASSWORD_CHANGED,
          priority: NotificationPriority.HIGH,
          title: 'Mot de passe modifié',
          message: 'Votre mot de passe a été modifié avec succès.',
          data: { staffId: staff.id },
        });
      } catch (error) {
        this.logger.warn('Erreur notification change password:', error);
      }
    }

    // ✅ Audit log
    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          staffId: staff.id,
          userId: staff.user.id,
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.STAFF,
          resourceId: staff.id,
          endpoint: '/staff/change-password',
          httpMethod: 'POST',
          success: true,
          metadata: { action: 'password_change' },
        });
      } catch (error) {
        this.logger.warn('Erreur audit log change password:', error);
      }
    }
  }

  /**
   * Réinitialiser le password d'un staff par l'admin
   */
  async resetPasswordByAdmin(
    staffId: number,
    adminUserId: number,
    newPassword: string,
  ): Promise<{ staff: Staff; tempPassword: string }> {
    // Vérifier que le staff appartient à la même structure que l'admin
    const staff = await this.staffRepo
      .createQueryBuilder('staff')
      .leftJoinAndSelect('staff.user', 'user')
      .where('staff.id = :staffId', { staffId })
      .andWhere('user.id = :userId', { userId: adminUserId })
      .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
      .getOne();

    if (!staff) {
      throw new NotFoundException(
        "Staff non trouvé ou n'appartient pas à votre structure",
      );
    }

    // Hash nouveau password
    const hashedPassword = await this.hashService.hash(newPassword);
    staff.password = hashedPassword;
    await this.staffRepo.save(staff);

    this.logger.log(`Password réinitialisé par admin pour staff ${staffId}`);

    // ✅ Email au staff
    if (this.emailService) {
      try {
        await this.emailService.sendStaffPasswordChangedEmail(staff);
      } catch (error) {
        this.logger.warn('Erreur envoi email admin reset:', error);
      }
    }

    // ✅ Notification
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId: staff.user.id,
          type: NotificationType.PASSWORD_RESET,
          priority: NotificationPriority.HIGH,
          title: "Mot de passe réinitialisé par l'administrateur",
          message:
            'Votre mot de passe a été réinitialisé par un administrateur. Consultez votre email.',
          data: { staffId: staff.id },
        });
      } catch (error) {
        this.logger.warn('Erreur notification admin reset:', error);
      }
    }

    // ✅ Audit log
    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          staffId: staff.id,
          userId: staff.user.id,
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.STAFF,
          resourceId: staff.id,
          endpoint: `/staff/${staffId}/reset-password-by-admin`,
          httpMethod: 'POST',
          success: true,
          metadata: { action: 'admin_password_reset', resetBy: 'ADMIN_LOCAL' },
        });
      } catch (error) {
        this.logger.warn('Erreur audit log admin reset:', error);
      }
    }

    return { staff, tempPassword: newPassword };
  }

  /**
   * ✅ Récupérer les memberships avec pagination et filtres
   */
  async getMemberships(options: {
    structureId: string;
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
  }) {
    const { structureId, page = 1, limit = 10, search, role, status } = options;

    const query = this.membershipRepo
      .createQueryBuilder('m')
      .leftJoinAndSelect('m.identity', 'identity')
      .leftJoinAndSelect('m.roles', 'roles')
      .where('m.structureId = :structureId', { structureId });

    // Filtres
    if (search) {
      query.andWhere(
        '(identity.fullName ILIKE :search OR identity.email ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (status) {
      query.andWhere('m.status = :status', { status });
    }

    if (role) {
      query.andWhere('roles.role = :role', { role });
    }

    const skip = (page - 1) * limit;
    const [data, total] = await query
      .skip(skip)
      .take(limit)
      .orderBy('m.createdAt', 'DESC')
      .getManyAndCount();

    return {
      message: 'Memberships retrieved successfully',
      data,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 🔐 UPDATE IDENTITY - Modification du profil personnel (SELF ONLY)
   * @param identityId UUID de l'Identity
   * @param dto UpdateIdentityDto (fullName, phone, photoUrl, profession)
   * @returns Identity mise à jour
   */
  async updateMyIdentity(identityId: string, dto: UpdateIdentityDto) {
    this.logger.log(
      `[updateMyIdentity] incoming dto for ${identityId}: ${JSON.stringify(dto)}`,
    );
    // Vérifier que l'Identity existe
    const identity = await this.identityRepo.findOne({
      where: { id: identityId },
    });
    if (!identity) {
      throw new NotFoundException('Identity non trouvée');
    }

    // ✅ Si numeroOrdre est fourni, vérifier qu'aucune autre identité n'a ce numéro
    if (dto.numeroOrdre && dto.numeroOrdre !== (identity as any).numeroOrdre) {
      const duplicateCheck = await this.identityRepo
        .createQueryBuilder('identity')
        .where('identity.numero_ordre = :numeroOrdre', {
          numeroOrdre: dto.numeroOrdre,
        })
        .andWhere('identity.id != :id', { id: identityId })
        .getOne();

      if (duplicateCheck) {
        throw new BadRequestException(
          `Le numéro d'ordre "${dto.numeroOrdre}" est déjà utilisé par un autre staff`,
        );
      }
    }

    // Sauvegarder les anciennes valeurs pour l'audit
    const oldValues = {
      fullName: identity.fullName,
      phone: identity.phone,
      photoUrl: identity.photoUrl,
      profession: identity.profession,
    };

    // Mettre à jour les champs modifiables (supporte prenom/nom/postnom séparés)
    if (dto.prenom) identity.prenom = dto.prenom;
    if (dto.nom) identity.nom = dto.nom;
    if (dto.postnom) identity.postnom = dto.postnom;
    // Recalculate fullName if any name parts changed or fullName provided
    if (dto.fullName) {
      identity.fullName = dto.fullName;
    } else {
      const parts = [
        dto.prenom ?? identity.prenom,
        dto.postnom ?? identity.postnom,
        dto.nom ?? identity.nom,
      ].filter(Boolean);
      if (parts.length > 0) identity.fullName = parts.join(' ').trim();
    }

    if (dto.phone) identity.phone = dto.phone;
    if (dto.photoUrl) identity.photoUrl = dto.photoUrl;
    if (dto.profession) {
      identity.profession = dto.profession as any; // Cast pour compatibilité enum
    }
    if (dto.numeroOrdre) {
      (identity as any).numeroOrdre = dto.numeroOrdre;
    }

    // ✅ Spécialités: supporte `speciality` (string) ET `specialities` (array)
    const anyDto = dto as any;
    if (Array.isArray(anyDto.specialities)) {
      identity.specialities = anyDto.specialities.filter(Boolean);
    } else if (
      typeof anyDto.speciality === 'string' &&
      anyDto.speciality.trim()
    ) {
      identity.specialities = [anyDto.speciality.trim()];
    }

    // Sauvegarder en base de données
    await this.identityRepo.save(identity);
    // Debug log: valeur sauvegardée
    try {
      this.logger.log(
        `[updateMyIdentity] saved identity ${identity.id} -> fullName="${identity.fullName}", prenom="${identity.prenom}", nom="${identity.nom}", postnom="${identity.postnom}", phone="${identity.phone}", photoUrl="${identity.photoUrl}", numeroOrdre="${(identity as any).numeroOrdre}"`,
      );
    } catch (e) {
      // ignore logging errors
    }

    // Enregistrer l'audit
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: identityId,
        identityId: identityId,
        endpoint: `/api/staff/me/identity`,
        httpMethod: 'PATCH',
        oldValues,
        newValues: {
          fullName: identity.fullName,
          phone: identity.phone,
          photoUrl: identity.photoUrl,
          profession: identity.profession,
        },
      });
    }

    return identity;
  }

  /**
   * ✅ Mettre à jour la photo de profil de l'identité (SELF ONLY)
   * Utilisé par POST /staff /me/photo
   */
  async updateMyPhoto(identityId: string, photoUrl: string) {
    // Vérifier que l'Identity existe
    const identity = await this.identityRepo.findOne({
      where: { id: identityId },
    });
    if (!identity) {
      throw new NotFoundException('Identity non trouvée');
    }

    // Sauvegarder l'ancienne valeur pour l'audit
    const oldPhotoUrl = identity.photoUrl;

    // Mettre à jour photoUrl
    identity.photoUrl = photoUrl;
    await this.identityRepo.save(identity);

    // Enregistrer l'audit
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: identityId,
        identityId: identityId,
        endpoint: `/api/staff/me/photo`,
        httpMethod: 'POST',
        oldValues: { photoUrl: oldPhotoUrl },
        newValues: { photoUrl },
      });
    }

    return {
      message: 'Photo de profil uploadée avec succès',
      photoUrl,
    };
  }

  /**
   * 🔐 UPLOAD PHOTO TO R2 - Upload photo de profil vers Cloudflare R2
   * Utilisé par POST /staff/me/photo
   */
  async uploadMyPhotoToR2(
    identityId: string,
    file: Express.Multer.File,
  ): Promise<string> {
    // Vérifier que l'Identity existe
    const identity = await this.identityRepo.findOne({
      where: { id: identityId },
    });
    if (!identity) {
      throw new NotFoundException('Identity non trouvée');
    }

    // Supprimer l'ancienne photo si elle existe
    if (
      identity.photoUrl &&
      identity.photoUrl.includes('r2.cloudflarestorage.com') &&
      this.r2Service
    ) {
      await this.r2Service.deleteFile(identity.photoUrl);
    }

    // Uploader la nouvelle photo vers R2
    if (!this.r2Service) {
      throw new BadRequestException('Service de stockage non disponible');
    }
    const photoUrl = await this.r2Service.uploadFile(file, 'staff-photos');

    // Sauvegarder l'ancienne valeur pour l'audit
    const oldPhotoUrl = identity.photoUrl;

    // Mettre à jour photoUrl
    identity.photoUrl = photoUrl;
    await this.identityRepo.save(identity);

    // Enregistrer l'audit
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: identityId,
        identityId: identityId,
        endpoint: `/api/staff/me/photo`,
        httpMethod: 'POST',
        oldValues: { photoUrl: oldPhotoUrl },
        newValues: { photoUrl },
      });
    }

    return photoUrl;
  }

  /**
   * 🔐 UPDATE MEMBERSHIP - Modification des données métier par les admins (ADMIN ONLY)
   * @param membershipId UUID du Membership
   * @param dto UpdateMembershipDto (positionTitle, matricule, departmentId, status, startDate, endDate)
   * @returns StaffMembership + Identity
   */
  async updateMembership(
    membershipId: string,
    dto: UpdateMembershipDto,
    structureId?: string,
  ) {
    // Charger le membership avec l'identity associée
    // ⚠️ IMPORTANT: ne pas charger/modifier `roles` ici,
    // sinon TypeORM peut tenter de détacher des rôles existants et mettre membership_id à NULL
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
      relations: ['identity'],
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // ✅ SÉCURITÉ: un admin ne peut modifier que les membres de SA structure.
    if (structureId && membership.structureId !== structureId) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les membres de votre propre structure',
      );
    }

    // Sauvegarder les anciennes valeurs pour l'audit
    const oldValues = {
      positionTitle: membership.positionTitle,
      matricule: membership.matricule,
      departmentId: membership.departmentId,
      status: membership.status,
      startDate: membership.startDate,
      endDate: membership.endDate,
    };

    // Mettre à jour les champs modifiables
    if (dto.positionTitle !== undefined) {
      membership.positionTitle = dto.positionTitle;
    }
    if (dto.matricule !== undefined) {
      membership.matricule = dto.matricule;
    }
    if (dto.departmentId !== undefined) {
      // null = effacer le département, convertir en undefined pour TypeORM
      membership.departmentId = dto.departmentId ?? undefined;
    }
    if (dto.status !== undefined) {
      membership.status = dto.status;
    }
    if (dto.startDate !== undefined) {
      membership.startDate = new Date(dto.startDate);
    }
    if (dto.endDate !== undefined) {
      membership.endDate = dto.endDate ? new Date(dto.endDate) : undefined;
    }

    // Sauvegarder en base de données
    await this.membershipRepo.save(membership);

    // Enregistrer l'audit
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: membershipId,
        membershipId: membershipId,
        identityId: membership.identityId,
        endpoint: `/api/staff/${membershipId}`,
        httpMethod: 'PATCH',
        oldValues,
        newValues: {
          positionTitle: membership.positionTitle,
          matricule: membership.matricule,
          departmentId: membership.departmentId,
          status: membership.status,
          startDate: membership.startDate,
          endDate: membership.endDate,
        },
      });
    }

    // Retourner le membership + identity
    return {
      ...membership,
      identity: membership.identity,
    };
  }

  /**
   * 📊 GET AUDIT LOGS - Récupér les logs d'audit pour un staff
   * @param membershipId UUID du Membership
   * @param options Filtres (action, limit, offset)
   * @returns Audit logs pour ce membership
   */
  async getAuditLogs(
    membershipId: string,
    options?: {
      action?: string;
      limit?: number;
      offset?: number;
    },
    requesterMembership?: StaffMembership,
    isOwner: boolean = false,
  ) {
    const limit = options?.limit || 50;
    const offset = options?.offset || 0;

    // Vérifier que le membership existe
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
    });

    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // ✅ CONTRÔLE D'ACCÈS: owner de la structure OU admin de structure OU self
    if (requesterMembership?.structureId) {
      if (membership.structureId !== requesterMembership.structureId) {
        throw new ForbiddenException(
          'Accès refusé: ce membership appartient à une autre structure',
        );
      }

      if (!isOwner) {
        const isSelf = requesterMembership.id === membership.id;
        const isAdmin =
          typeof (requesterMembership as any).hasAdminRoles === 'function' &&
          (requesterMembership as any).hasAdminRoles();

        if (!isSelf && !isAdmin) {
          throw new ForbiddenException(
            'Accès refusé: audit accessible uniquement au staff concerné ou à un administrateur de la structure',
          );
        }
      }
    }

    // Récupérer les logs d'audit pour ce membership
    if (!this.auditService) {
      return {
        membershipId,
        logs: [],
        total: 0,
        limit,
        offset,
      };
    }

    // Convertir offset en page number pour AuditService.getAuditLogs()
    const page = Math.floor(offset / limit) + 1;

    // Construire les filtres en typant correctement l'action
    const filters: any = {
      resourceType: AuditResourceType.STAFF,
      membershipId,
    };

    // Ajouter l'action filtrée si fournie et valide
    if (options?.action) {
      filters.action = options.action as AuditAction;
    }

    // Query audit logs via AuditService
    const result = await this.auditService.getAuditLogs(filters, page, limit);

    return {
      membershipId,
      logs: result.data || [],
      total: result.total,
      limit,
      offset,
    };
  }

  /**
   * 🎖️ ASSIGNER UN RÔLE À UN MEMBERSHIP
   * ⚠️ CONFORMITÉ: UN SEUL rôle actif à la fois (Principe 3)
   *
   * @param membershipId UUID du membership
   * @param dto AssignRoleDto (role, scope, validFrom, validTo)
   * @param requesterMembership Membership de l'admin qui assigne
   * @returns MembershipRole créé
   * @throws ConflictException (409) si rôle actif déjà présent
   */
  // ============================================================
  // 🔐 AUTORITÉ DES RÔLES (attribution / révocation) — RBAC v2
  // ============================================================

  private actorRolesOf(requester?: StaffMembership): StaffRole[] {
    const roles =
      typeof requester?.getActiveRoles === 'function'
        ? requester.getActiveRoles()
        : [];
    return roles.map((r) => r.role);
  }

  private assertCanAssignRole(
    requester: StaffMembership | undefined,
    targetRole: StaffRole,
  ): void {
    const actorRoles = this.actorRolesOf(requester);
    if (actorRoles.includes(StaffRole.SUPER_ADMIN)) return;
    const check = canInviteRoles(actorRoles, [targetRole]);
    if (!check.allowed) {
      throw new ForbiddenException(
        `Vous ne pouvez pas attribuer le rôle ${targetRole} (niveau supérieur ou égal au vôtre).`,
      );
    }
  }

  private async assertCanRevokeRole(
    requester: StaffMembership | undefined,
    targetMembership: StaffMembership,
    role: MembershipRole,
  ): Promise<void> {
    const actorRoles = this.actorRolesOf(requester);

    const authority = canRevokeRole(actorRoles, role.role);
    if (!authority.allowed) {
      throw new ForbiddenException(authority.reason);
    }

    // Auto-révocation interdite (hors SUPER_ADMIN)
    if (
      requester?.id &&
      requester.id === targetMembership.id &&
      !actorRoles.includes(StaffRole.SUPER_ADMIN)
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez pas révoquer votre propre rôle.',
      );
    }

    // Continuité : ne pas laisser une structure sans dernier directeur / admin
    if (
      role.role === StaffRole.MEDECIN_DIRECTEUR ||
      role.role === StaffRole.ADMIN_HOPITAL
    ) {
      const isSuper = actorRoles.includes(StaffRole.SUPER_ADMIN);
      if (!isSuper) {
        const rows: Array<{ count: number }> = await this.roleRepo.query(
          `SELECT COUNT(*)::int AS count
             FROM membership_role mr
             JOIN staff_membership m ON m.id = mr.membership_id
            WHERE mr.role = $1
              AND m.structure_id = $2
              AND m.status = 'ACTIVE'
              AND m.deleted_at IS NULL`,
          [role.role, targetMembership.structureId],
        );
        const count = rows?.[0]?.count ?? 0;
        if (count <= 1) {
          throw new ForbiddenException(
            `Impossible de révoquer le dernier ${role.role} de la structure. Seul un SUPER_ADMIN peut le faire.`,
          );
        }
      }
    }
  }

  async assignRoleToMembership(
    membershipId: string,
    dto: AssignRoleDto,
    requesterMembership: StaffMembership,
  ) {
    // 1. Vérifier que le membership existe
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
      relations: ['identity', 'roles'],
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // ✅ ISOLATION TENANT: impossible d'assigner un rôle hors structure courante
    if (
      requesterMembership?.structureId &&
      membership.structureId !== requesterMembership.structureId
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier les rôles que dans votre propre structure',
      );
    }

    // ✅ RBAC v2 : hiérarchie d'attribution (impossible d'attribuer ≥ son niveau)
    this.assertCanAssignRole(requesterMembership, dto.role);

    // 2. ✅ RÈGLE D'OR MÉTIER: un seul rôle par membership
    // DELETE ancien rôle (s'il existe) puis CREATE nouveau
    // Contrairement au soft delete, la suppression physique garantit max 1 rôle actif
    await this.roleRepo.delete({ membershipId });

    // 3. Créer le MembershipRole
    const newRole = new MembershipRole();
    newRole.membershipId = membershipId;
    newRole.role = dto.role;
    newRole.scope = dto.scope || RoleScope.GLOBAL;

    const requiresDepartmentScope =
      newRole.scope === RoleScope.DEPARTMENT ||
      newRole.scope === RoleScope.TEMPORARY ||
      newRole.scope === RoleScope.PROJECT;

    if (requiresDepartmentScope) {
      const resolvedDepartmentId =
        dto.departmentId ?? membership.departmentId ?? undefined;

      if (!resolvedDepartmentId || Number.isNaN(Number(resolvedDepartmentId))) {
        throw new BadRequestException(
          `departmentId requis pour le scope ${newRole.scope}`,
        );
      }

      newRole.departmentId = Number(resolvedDepartmentId);
    } else {
      newRole.departmentId = undefined;
    }

    newRole.projectName =
      newRole.scope === RoleScope.PROJECT ? dto.projectName : undefined;
    newRole.validFrom = dto.validFrom ? new Date(dto.validFrom) : new Date();
    newRole.validTo = dto.validTo ? new Date(dto.validTo) : undefined;
    // ✅ FIX PROD: owner tokens n'ont pas forcément identityId -> fallback UUID système
    newRole.assignedBy =
      requesterMembership?.identityId || '00000000-0000-0000-0000-000000000000';
    newRole.assignedAt = new Date();
    newRole.assignmentReason = dto.assignmentReason || undefined;

    // 4. Sauvegarder le rôle
    const savedRole = await this.roleRepo.save(newRole);

    // 5. Audit logging
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: savedRole.id,
        membershipId: membershipId,
        identityId: membership.identityId,
        endpoint: `/api/staff/memberships/${membershipId}/roles`,
        httpMethod: 'POST',
        newValues: {
          role: newRole.role,
          scope: newRole.scope,
          departmentId: newRole.departmentId,
          projectName: newRole.projectName,
          validFrom: newRole.validFrom,
          validTo: newRole.validTo,
          assignedBy: newRole.assignedBy,
          assignmentReason: newRole.assignmentReason,
        },
      });
    }

    return savedRole;
  }

  /**
   * 🎖️ SUPPRIMER UN RÔLE (SUPPRESSION PHYSIQUE)
   * @param membershipId UUID du membership
   * @param roleId UUID du rôle à supprimer
   * @param dto RevokeRoleDto (raison)
   * @param requesterMembership Membership de l'admin qui supprime
   * @returns Success response
   */
  async revokeRoleFromMembership(
    membershipId: string,
    roleId: string,
    dto: RevokeRoleDto,
    requesterMembership: StaffMembership,
  ) {
    // 1. Vérifier que le membership existe
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // ✅ ISOLATION TENANT: impossible de révoquer un rôle hors structure courante
    if (
      requesterMembership?.structureId &&
      membership.structureId !== requesterMembership.structureId
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez révoquer des rôles que dans votre propre structure',
      );
    }

    // 2. Vérifier que le rôle existe et appartient au membership
    const role = await this.roleRepo.findOne({
      where: {
        id: roleId,
        membershipId: membershipId,
      },
    });
    if (!role) {
      throw new NotFoundException('Rôle non trouvé pour ce membership');
    }

    // ✅ RBAC v2 : hiérarchie + continuité + auto-révocation
    await this.assertCanRevokeRole(requesterMembership, membership, role);

    // 3. ✅ Suppression physique du rôle (règle métier: rôle supprimé = supprimé en base)
    const oldValues = {
      id: role.id,
      role: role.role,
      scope: role.scope,
      validFrom: role.validFrom,
      validTo: role.validTo,
      assignedBy: role.assignedBy,
      assignedAt: role.assignedAt,
    };

    await this.roleRepo.delete({
      id: roleId,
      membershipId,
    });

    // 5. Audit logging
    if (this.auditService) {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: roleId,
        membershipId: membershipId,
        identityId: membership.identityId,
        endpoint: `/api/staff/memberships/${membershipId}/roles/${roleId}`,
        httpMethod: 'DELETE',
        oldValues,
        newValues: {
          deleted: true,
          deletedBy: requesterMembership.identityId,
          deletionReason: dto.reason || undefined,
        },
      });
    }

    return {
      success: true,
      message: 'Rôle supprimé avec succès',
      deletedAt: new Date(),
    };
  }

  /**
   * 🎖️ LISTER LES RÔLES D'UN MEMBERSHIP
   * @param membershipId UUID du membership
   * @param includeRevoked Paramètre ignoré (suppression physique = max 1 rôle)
   * @returns Liste des MembershipRole (généralement 0 ou 1 après suppression physique)
   */
  async getMembershipRoles(
    membershipId: string,
    includeRevoked: boolean = false,
  ) {
    // 1. Vérifier que le membership existe
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // 2. Récupérer les rôles existants (max 1 après suppression physique)
    const query = this.roleRepo.createQueryBuilder('role');
    query.where('role.membershipId = :membershipId', { membershipId });

    // Ordonner par date d'assignation (plus récents en premier)
    query.orderBy('role.assignedAt', 'DESC');

    const roles = await query.getMany();

    // ✅ Map results - all existing roles are active (physical deletion guarantees single role)
    return roles.map((role: MembershipRole) => ({
      ...role,
      isActive: true,
    }));
  }

  /**
   * 🎯 ACCEPTER INVITATION STAFF (Workflow SIH Étape 2)
   *
   * Called via POST /staff/accept-invitation with invitation token
   * Wrapper delegates to InvitationService
   */
  async acceptInvitation(dto: {
    token: string;
    password: string;
    acceptTerms: boolean;
  }): Promise<any> {
    if (!this.invitationService) {
      throw new Error('InvitationService not available');
    }
    return this.invitationService.acceptInvitation(dto);
  }

  /**
   * 🎯 COMPLÉTER IDENTITÉ STAFF (Workflow SIH Étape 3)
   *
   * Called via POST /staff/:membershipId/complete-identity
   * Staff fills personal data: prenom, nom, phone, profession, specialities
   * Only the staff themselves can complete their own identity (RGPD protection)
   */
  async completeIdentity(
    membershipId: string,
    dto: any, // CompleteIdentityDto
  ): Promise<{
    identityId: string;
    email: string;
    fullName: string;
    verified: boolean;
    verifiedAt: Date;
    message: string;
  }> {
    try {
      // 1. Récupérer le membership + Identity
      const membership = await this.membershipRepo.findOne({
        where: { id: membershipId },
        relations: ['identity', 'identity.authAccount'],
      });

      if (!membership || !membership.identity) {
        throw new NotFoundException('Membership ou Identity non trouvé');
      }

      const identity = membership.identity;

      // ✅ SÉCURITÉ: ne jamais pouvoir (re)vérifier une identité déjà vérifiée,
      // ni modifier l'identité d'un membre déjà actif via cet endpoint public.
      if (identity.verified) {
        throw new ConflictException(
          'Cette identité est déjà vérifiée. Utilisez la mise à jour de profil.',
        );
      }
      if (membership.status === MembershipStatus.ACTIVE) {
        throw new ConflictException(
          "Ce membre est déjà actif. Utilisez la mise à jour de profil.",
        );
      }

      // 2. Valider consentement RGPD
      if (!dto.acceptDataProcessing) {
        throw new BadRequestException(
          'Consentement RGPD requis pour compléter le profil',
        );
      }

      // 3. Mettre à jour Identity avec les données personnelles
      identity.prenom = dto.prenom;
      identity.nom = dto.nom;
      identity.postnom = dto.postnom || undefined;
      identity.fullName = `${dto.prenom} ${dto.nom}`;
      identity.phone = dto.phone || undefined;
      identity.profession = dto.profession || undefined;
      identity.photoUrl = dto.photoUrl || undefined;
      identity.numeroOrdre = dto.numeroOrdre || undefined;
      identity.diplomaYear = dto.diplomaYear || undefined;
      identity.verified = true;
      identity.verifiedAt = new Date();
      identity.dataProcessingConsent = true;

      // 4. Sauvegarder les changements
      const updatedIdentity = await this.identityRepo.save(identity);

      // 5. Log audit
      if (this.auditService) {
        await this.auditService.logAsync({
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.STAFF,
          resourceId: membership.id,
          identityId: identity.id,
          endpoint: `/api/staff/${membershipId}/complete-identity`,
          httpMethod: 'POST',
          metadata: {
            prenom: dto.prenom,
            nom: dto.nom,
            phone: dto.phone,
            profession: dto.profession,
          },
        });
      }

      this.logger.log(`✅ Identité complétée pour staff ${identity.id}`);

      return {
        identityId: updatedIdentity.id,
        email: updatedIdentity.email || '', // ✅ Handle undefined
        fullName: updatedIdentity.fullName || '', // ✅ Handle undefined
        verified: updatedIdentity.verified || false,
        verifiedAt: updatedIdentity.verifiedAt || new Date(), // ✅ Handle undefined
        message: 'Profil complété avec succès',
      };
    } catch (error) {
      this.logger.error(
        `❌ Erreur completeIdentity: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }

  /**
   * 🔄 RENVOYER INVITATION STAFF (Admin utility)
   *
   * Called via POST /staff/invitations/:invitationId/resend
   * Admin can resend invitation to staff (rate-limited: 3/day per email)
   */
  async resendInvitation(
    invitationId: string,
    adminMembershipId: string,
    structureId?: string,
  ): Promise<{
    message: string;
    expiresAt: Date;
    nextResendAvailableAt?: Date;
  }> {
    try {
      if (!this.invitationService) {
        throw new Error('InvitationService not available');
      }

      // Delegate to InvitationService for resend logic
      return this.invitationService.resendInvitation(
        invitationId,
        adminMembershipId,
        structureId,
      );
    } catch (error) {
      this.logger.error(
        `❌ Erreur resendInvitation: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }

  /**
   * ✅ NEW: Récupère le profil du staff via membershipId + identityId (nouveau système)
   * Remplace l'ancienne méthode getProfile(legacyStaffId, userId)
   */
  async getMembershipProfile(membershipId: string, identityId: string) {
    // ✅ Vérifier que la membership existe et appartient à cette identity
    const membership = await this.membershipRepo.findOne({
      where: {
        id: membershipId,
        identity: { id: identityId },
      },
      relations: ['identity', 'identity.credentials', 'roles'],
    });

    if (!membership) {
      throw new NotFoundException(
        `Membership ${membershipId} not found or does not belong to identity ${identityId}`,
      );
    }

    // ✅ Récupérer le credential actif (numeroOrdre)
    const activeCredential = (membership.identity?.credentials || [])
      .filter((c: any) => c.verified && (!c.validTo || c.validTo > new Date()))
      .sort(
        (a: any, b: any) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .shift();

    const result = {
      message: 'Profile retrieved successfully',
      data: {
        membershipId: membership.id,
        structureId: membership.structureId,
        departmentId: membership.departmentId,
        status: membership.status,
        startDate: membership.startDate,
        matricule: membership.matricule,
        positionTitle: membership.positionTitle,
        identity: {
          id: membership.identity.id,
          email: membership.identity.email,
          prenom: membership.identity.prenom,
          nom: membership.identity.nom,
          postnom: membership.identity.postnom,
          phone: membership.identity.phone,
          photoUrl: membership.identity.photoUrl,
          profession: (membership.identity as any).profession,
          diplmomaYear: (membership.identity as any).diplomaYear,
          specialities: (membership.identity as any).specialities,
          verified: membership.identity.verified,
          // ✅ Récupérer numeroOrdre depuis Identity (priorité), sinon du credential actif
          numeroOrdre:
            (membership.identity as any).numeroOrdre ||
            activeCredential?.licenseNumber ||
            undefined,
        },
        roles: membership.roles.map((role: MembershipRole) => ({
          id: role.id,
          role: role.role,
          scope: role.scope,
          validFrom: role.validFrom,
          validTo: role.validTo,
          isRevoked: role.isRevoked,
        })),
      },
    };

    try {
      this.logger.log(
        `[getMembershipProfile] membershipId=${membership.id} returning identity id=${membership.identity.id} prenom=${membership.identity.prenom} nom=${membership.identity.nom} postnom=${membership.identity.postnom} fullName=${membership.identity.fullName} photoUrl=${membership.identity.photoUrl} specialities=${JSON.stringify((membership.identity as any).specialities || [])} numeroOrdre=${(membership.identity as any).numeroOrdre || activeCredential?.licenseNumber}`,
      );
    } catch (e) {
      // ignore
    }

    return result;
  }

  private async getStaffCacheVersion(userId: number): Promise<number> {
    if (!this.cacheManager) {
      return 1;
    }

    const versionKey = `staff:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpStaffCacheVersion(userId: number): Promise<void> {
    if (!this.cacheManager) {
      return;
    }

    const versionKey = `staff:cache-version:${userId}`;
    const current = await this.getStaffCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
