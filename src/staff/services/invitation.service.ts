import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  Inject,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import * as argon2 from 'argon2';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import { Identity, StaffProfession } from '../../auth/entities/identity.entity';
import { User } from '../../user/user.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../entities/staff-membership.entity';
import {
  MembershipRole,
  StaffRole,
  RoleScope,
} from '../entities/membership-role.entity';
import { EmailService } from '../../email/email.service';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { QuotaService } from '../../quota/services/quota.service';
import { QuotaModuleType } from '../../quota/quota.types';
// ✅ PHASE 6 Imports
import {
  RedisInvitationStore,
  StoredInvitation,
} from './redis-invitation.store';
import { RateLimitingService } from './rate-limiting.service';
import { EmailDomainWhitelistService } from './email-domain-whitelist.service';
import { DeviceFingerprintService } from './device-fingerprint.service';

/**
 * Invitation pour rejoindre une structure
 */
export interface StaffInvitation {
  id: string;
  email: string;
  structureId: string;
  departmentId?: number;
  roles: StaffRole[];
  invitedBy: string;
  token: string;
  expiresAt: Date;
  createdAt: Date;
  acceptedAt?: Date;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'CANCELLED';
  phone?: string;
}

/**
 * DTO pour créer une invitation
 */
export interface CreateInvitationDto {
  email: string;
  structureId: string;
  departmentId?: number;
  roles: StaffRole[];
  invitedBy: string;
}

/**
 * DTO pour accepter une invitation
 */
export interface AcceptInvitationDto {
  token: string;
  password?: string; // Requis si nouvelle identity
  acceptTerms: boolean;
}

/**
 * 🎯 InvitationService - Gestion des invitations staff
 *
 * OBJECTIF:
 * - Gérer le cycle complet d'invitation staff
 * - Distinguer identity existante vs nouvelle
 * - Sécuriser le processus d'acceptation
 * - Tracer toutes les actions
 *
 * WORKFLOW:
 * 1. createInvitation() → vérifie identity + crée invitation
 * 2. sendInvitationEmail() → envoie email sécurisé
 * 3. acceptInvitation() → active membership
 * 4. cancelInvitation() → annule invitation
 */
@Injectable()
export class InvitationService {
  private readonly logger = new Logger(InvitationService.name);

  // ✅ MIGRÉ: Redis au lieu de Map<> (persistant + TTL)
  // private readonly invitations = new Map<string, StaffInvitation>();

  constructor(
    @InjectRepository(AuthAccount)
    private readonly authAccountRepository: Repository<AuthAccount>,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepository: Repository<MembershipRole>,
    private readonly auditService: AuditService,
    // ✅ PHASE 6: Nouveaux services injectés
    private readonly redisStore: RedisInvitationStore,
    private readonly rateLimiter: RateLimitingService,
    private readonly emailDomainWhitelist: EmailDomainWhitelistService,
    private readonly deviceFingerprint: DeviceFingerprintService,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly quotaService?: QuotaService,
  ) {}

  /**
   * 🎯 CRÉER INVITATION (PHASE 6: Security Enhanced)
   *
   * SÉCURITÉ AJOUTÉE:
   * - Rate limiting: max 50 invites/jour par admin
   * - Email domain whitelist validation
   * - Redis persistant (TTL 7j)
   * - Device fingerprint capture (optionnel)
   */
  async createInvitation(dto: CreateInvitationDto): Promise<{
    invitationId: string;
    token: string;
    requiresPasswordSetup: boolean;
    message: string;
  }> {
    const { email, structureId, departmentId, roles, invitedBy } = dto;

    try {
      // ✅ PHASE 6: Rate limiting check (50 invites/jour par admin)
      await this.rateLimiter.checkAndIncrement(
        'invite-staff',
        invitedBy,
        50,
        86400,
      );
      this.logger.log(`✅ Rate limit OK pour ${invitedBy}`);

      // ✅ PHASE 6: Email domain whitelist validation
      await this.emailDomainWhitelist.validateEmailForStructure(
        email,
        structureId,
      );
      this.logger.log(`✅ Domain whitelist OK pour ${email}`);

      // 0. Vérifier que l'email n'appartient pas à un compte User (propriétaire de structure)
      const normalizedEmail = email.toLowerCase().trim();
      const existingUserAccount = await this.userRepository.findOne({
        where: { email: normalizedEmail },
      });
      if (existingUserAccount) {
        throw new ConflictException(
          'Cet email est déjà associé à un compte propriétaire de structure. ' +
            'Veuillez utiliser un email différent pour ce membre du personnel.',
        );
      }

      // 1. Vérifier si identity existe déjà
      const existingIdentity = await this.findIdentityByEmail(email);

      // 2. Vérifier si invitation PENDING existe déjà en Redis
      const existingInvitations =
        await this.redisStore.listByStructure(structureId);
      const existingInvitation = existingInvitations.find(
        (inv) =>
          inv.email === email.toLowerCase().trim() && inv.status === 'PENDING',
      );

      // 3. Vérifier si membership ACTIVE existe (sinon pas d'affichage dans la structure)
      if (existingIdentity) {
        const existingMembership = await this.membershipRepository.findOne({
          where: {
            identityId: existingIdentity.id,
            structureId,
            status: MembershipStatus.ACTIVE,
          },
        });

        if (existingMembership) {
          throw new ConflictException(
            'Ce staff fait déjà partie de cette structure',
          );
        }
      }

      // ✅ NOUVEAU: Une nouvelle invitation ANNULE les anciennes PENDING pour le même email/structure
      if (existingInvitation) {
        this.logger.log(
          `🗑️ ANNULATION INVITATIONS ANCIENNES - Email: ${email} | Invitations existantes trouvées: ${existingInvitations.filter((inv) => inv.email === email.toLowerCase().trim() && inv.status === 'PENDING').length}`,
        );

        // Annuler toutes les invitations PENDING pour ce email/structure
        for (const oldInvite of existingInvitations) {
          if (
            oldInvite.email === email.toLowerCase().trim() &&
            oldInvite.status === 'PENDING'
          ) {
            await this.redisStore.update(oldInvite.id, { status: 'CANCELLED' });
            this.logger.log(
              `✅ Invitation annulée: ${oldInvite.id} (remplacée par nouvelle)`,
            );
          }
        }

        // ✅ Supprimer aussi les memberships PENDING orphelins (invitations anciennes)
        // pour éviter que la personne apparaisse dans la structure
        if (existingIdentity) {
          const pendingMembership = await this.membershipRepository.findOne({
            where: {
              identityId: existingIdentity.id,
              structureId,
              status: MembershipStatus.PENDING,
            },
          });

          if (pendingMembership) {
            await this.membershipRepository.delete(pendingMembership.id);
            this.logger.log(
              `🗑️ Membership PENDING supprimé: ${pendingMembership.id} (pas d'affichage dans la structure)`,
            );
          }
        }
      }

      // 4. Générer token sécurisé
      const token = RedisInvitationStore.generateToken();
      const invitationId = randomBytes(16).toString('hex');

      // 5. Créer invitation en Redis (persistant + TTL 7j)
      await this.redisStore.create({
        email: email.toLowerCase().trim(),
        structureId,
        departmentId,
        roles,
        invitedBy,
        token,
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 jours
      });

      // ✅ SUPPRESSION: Ne PAS créer membership PENDING ici
      // La membership sera créée SEULEMENT lors de acceptInvitation()
      // Ainsi la personne n'apparaît pas dans la structure tant qu'elle n'a pas accepté

      // 7. Audit invitation
      await this.auditService.logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: invitationId,
        identityId: invitedBy,
        endpoint: '/staff/invite',
        httpMethod: 'POST',
        metadata: {
          invitedEmail: email,
          structureId,
          roles,
          existingIdentity: !!existingIdentity,
        },
      });

      this.logger.log(
        `✅ Invitation créée: ${invitationId} pour ${email} (structure: ${structureId})`,
      );

      return {
        invitationId,
        token,
        requiresPasswordSetup: !existingIdentity,
        message: existingIdentity
          ? 'Invitation envoyée au staff existant'
          : 'Invitation envoyée pour création de compte',
      };
    } catch (error) {
      this.logger.error(
        `Error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }

  /**
   * accepting invitation
   */
  async acceptInvitation(dto: AcceptInvitationDto): Promise<{
    membershipId: string;
    identityId: string;
    message: string;
  }> {
    const { token, password, acceptTerms } = dto;

    if (!acceptTerms) {
      throw new BadRequestException(
        "Vous devez accepter les conditions d'utilisation",
      );
    }

    // 1. Trouver invitation (async)
    const invitation = await this.findInvitationByToken(token);
    if (!invitation) {
      throw new NotFoundException('Invitation non trouvée ou expirée');
    }

    if (invitation.status !== 'PENDING') {
      throw new BadRequestException('Cette invitation a déjà été traitée');
    }

    if (invitation.expiresAt && invitation.expiresAt.getTime() < Date.now()) {
      await this.redisStore.update(invitation.id, { status: 'EXPIRED' });
      throw new BadRequestException('Cette invitation a expiré');
    }

    // ✅ SÉCURITÉ: une invitation émise par l'endpoint public `resume-invitation`
    // (sans preuve de possession de l'email) ne peut JAMAIS servir à créer un
    // compte ou activer un membership. Le flux légitime passe d'abord par le
    // lien email (verify-and-consent) qui renseigne `acceptedAt`.
    if (
      (invitation as any).origin === 'RESUME' &&
      !invitation.acceptedAt
    ) {
      this.logger.warn(
        `Tentative d'acceptation d'une invitation RESUME non vérifiée: ${invitation.id}`,
      );
      throw new ForbiddenException(
        "Veuillez d'abord vérifier votre adresse email (lien reçu) avant de définir un mot de passe.",
      );
    }

    try {
      // 2. Vérifier si identity existe
      let identity = await this.findIdentityByEmail(invitation.email);
      let authAccount: AuthAccount;
      const structureOwner = this.quotaService
        ? await this.userRepository.findOne({
            where: { publicId: invitation.structureId },
            select: ['id'],
          })
        : null;

      if (this.quotaService && !structureOwner) {
        throw new NotFoundException(
          'Structure liée à l’invitation introuvable',
        );
      }

      if (identity?.authAccount) {
        // CAS A: Identity + AuthAccount existent déjà
        authAccount = identity.authAccount;
        this.logger.log(
          `ℹ️ Identity existante avec AuthAccount: ${identity.id}`,
        );
      } else if (identity && !identity.authAccount) {
        // CAS A.2: Identity existe SANS AuthAccount → Créer l'AuthAccount
        const existingIdentity = identity;
        this.logger.log(
          `ℹ️ Identity existe sans AuthAccount, création en cours...`,
        );

        if (!password) {
          throw new BadRequestException(
            'Mot de passe requis pour activer le compte',
          );
        }

        const passwordHash = await argon2.hash(password);
        authAccount = this.authAccountRepository.create({
          email: invitation.email,
          passwordHash,
          isActive: true,
          emailVerified: true,
          identity: existingIdentity,
        });

        const savedAuthAccount =
          await this.authAccountRepository.save(authAccount);

        // Mise à jour relation bidirectionnelle
        existingIdentity.authAccount = savedAuthAccount;
        await this.identityRepository.save(existingIdentity);
        identity = existingIdentity;
      } else {
        // CAS B: Créer nouvelle identity + AuthAccount
        if (!password) {
          throw new BadRequestException(
            'Mot de passe requis pour nouveau compte',
          );
        }

        // ✅ ÉTAPE 1: Créer une identité minimale
        // Les données personnelles seront complétées plus tard par l'utilisateur
        identity = this.identityRepository.create({
          email: invitation.email,
          phone: invitation.phone,
          verified: false, // Sera true après complete-identity
          dataProcessingConsent: true,
          consentGivenAt: new Date(),
        });

        const createdIdentity = await this.identityRepository.save(identity);
        identity = createdIdentity;

        // ✅ ÉTAPE 2: Créer AuthAccount avec la relation à Identity
        const passwordHash = await argon2.hash(password);
        authAccount = this.authAccountRepository.create({
          email: invitation.email,
          passwordHash,
          isActive: true,
          emailVerified: true,
          identity: createdIdentity, // 🔗 Lier l'Identity ICI, avant de sauvegarder
        });

        const savedAuthAccount =
          await this.authAccountRepository.save(authAccount);

        // ✅ ÉTAPE 3: Mise à jour pour liaison bidirectionnelle
        createdIdentity.authAccount = savedAuthAccount;
        await this.identityRepository.save(createdIdentity);
        identity = createdIdentity;
      }

      if (!identity) {
        throw new NotFoundException('Identité liée à l’invitation introuvable');
      }

      // 3. Créer ou activer membership — dans une transaction avec vérification de la limite
      let membership: StaffMembership;
      const persistMembership = async (
        tx: EntityManager,
      ): Promise<StaffMembership> => {
        // CHECK STAFF LIMIT: atomically count active staff + enforce plan limit
        // within the same transaction that creates the membership row.
        if (this.quotaService) {
          await this.quotaService.checkStaffLimit(invitation.structureId, tx);
        }

        const membershipRepo = tx.getRepository(StaffMembership);
        const roleRepo = tx.getRepository(MembershipRole);

        let m = await membershipRepo.findOne({
          where: {
            identityId: identity.id,
            structureId: invitation.structureId,
          },
        });

        if (!m) {
          m = membershipRepo.create({
            identityId: identity.id,
            structureId: invitation.structureId,
            departmentId: invitation.departmentId,
            status: MembershipStatus.ACTIVE,
            startDate: new Date(),
          });
        } else {
          m.status = MembershipStatus.ACTIVE;
          m.startDate = new Date();
        }

        m = await membershipRepo.save(m);

        // 4. Créer rôles (dans la même transaction)
        for (const roleType of invitation.roles) {
          const roleScope = invitation.departmentId
            ? RoleScope.DEPARTMENT
            : RoleScope.GLOBAL;

          const role = roleRepo.create({
            membership: m,
            role: roleType as StaffRole,
            assignedBy: invitation.invitedBy,
            assignedAt: new Date(),
            validFrom: new Date(),
            scope: roleScope,
            departmentId:
              roleScope === RoleScope.DEPARTMENT
                ? invitation.departmentId
                : undefined,
          });

          await roleRepo.save(role);
        }

        return m;
      };

      membership =
        this.quotaService && structureOwner
          ? await this.quotaService.executeWithQuota(
              structureOwner.id,
              QuotaModuleType.STAFF,
              persistMembership,
              {
                metadata: {
                  endpoint: '/staff/accept-invitation',
                },
              },
            )
          : await this.dataSource.transaction(persistMembership);

      // 5. Marquer invitation comme acceptée puis supprimer du store
      //    La suppression garantit qu'un token déjà utilisé ne peut pas être
      //    rejoué même si le statut ACCEPTED était l'unique garde.
      await this.redisStore.update(invitation.id, {
        status: 'ACCEPTED',
        acceptedAt: Date.now(),
      });
      // Hard-delete after marking so the token cannot be replayed.
      try {
        await this.redisStore.delete(invitation.id);
      } catch (deleteErr) {
        // Log but do not fail the overall flow — the ACCEPTED status already
        // prevents re-use even if the delete temporarily fails.
        this.logger.warn(
          `Could not hard-delete invitation ${invitation.id} from Redis after acceptance: ${deleteErr instanceof Error ? deleteErr.message : deleteErr}`,
        );
      }

      // 6. Audit acceptation
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: membership.id,
        identityId: identity.id,
        endpoint: '/staff/accept-invitation',
        httpMethod: 'POST',
        metadata: {
          invitationId: invitation.id,
          structureId: invitation.structureId,
          roles: invitation.roles,
        },
      });

      this.logger.log(
        `✅ Invitation acceptée: ${invitation.id} par ${identity.id}`,
      );

      return {
        membershipId: membership.id,
        identityId: identity.id,
        message: 'Invitation acceptée avec succès',
      };
    } catch (error) {
      this.logger.error(
        `Error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }

  /**
   * CANCEL INVITATION
   */
  async cancelInvitation(
    invitationId: string,
    cancelledBy: string,
  ): Promise<void> {
    const invitation = await this.redisStore.getById(invitationId);

    if (!invitation) {
      throw new NotFoundException('Invitation non trouvée');
    }

    if (invitation.status !== 'PENDING') {
      throw new BadRequestException(
        'Cette invitation ne peut plus être annulée',
      );
    }

    // Marquer comme annulée en Redis
    await this.redisStore.update(invitationId, { status: 'CANCELLED' });

    // Supprimer membership PENDING si existant
    const identity = await this.findIdentityByEmail(invitation.email);
    if (identity) {
      await this.membershipRepository.delete({
        identity: { id: identity.id },
        structureId: invitation.structureId,
        status: MembershipStatus.PENDING,
      });
    }

    // Audit annulation
    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.STAFF,
      resourceId: invitationId,
      identityId: cancelledBy,
      endpoint: '/staff/cancel-invitation',
      httpMethod: 'DELETE',
      metadata: {
        invitationId,
        cancelledEmail: invitation.email,
      },
    });

    this.logger.log(
      `✅ Invitation annulée: ${invitationId} par ${cancelledBy}`,
    );
  }

  /**
   * 🔍 UTILITAIRES PRIVÉS
   */
  private async findIdentityByEmail(email: string): Promise<Identity | null> {
    // ✅ Chercher directement dans Identity (elle peut exister sans AuthAccount)
    const identity = await this.identityRepository.findOne({
      where: { email: email.toLowerCase().trim() },
      relations: ['authAccount'],
    });

    return identity || null;
  }

  /**
   * Mapper StoredInvitation (from Redis) → StaffInvitation (internal model)
   * Handles type conversions: string[] → StaffRole[], timestamps → Dates
   */
  private mapStoredToStaffInvitation(
    stored: StoredInvitation | null,
  ): StaffInvitation | null {
    if (!stored) return null;

    return {
      ...stored,
      roles: stored.roles.map((r: string) => r as StaffRole), // Convert string[] → StaffRole[]
      expiresAt: new Date(stored.expiresAt), // Convert timestamp → Date
      createdAt: new Date(stored.createdAt), // Convert timestamp → Date
      acceptedAt: stored.acceptedAt ? new Date(stored.acceptedAt) : undefined,
    };
  }

  private async findInvitationByToken(
    token: string,
  ): Promise<StaffInvitation | null> {
    const stored = await this.redisStore.getByToken(token);
    return this.mapStoredToStaffInvitation(stored);
  }

  /**
   * 🔍 OBTENIR INVITATIONS STRUCTURE
   */
  async getStructureInvitations(
    structureId: string,
  ): Promise<StaffInvitation[]> {
    const invitations = await this.redisStore.listByStructure(structureId);

    // Masquer token pour sécurité, mapper types
    return invitations
      .map((inv) => this.mapStoredToStaffInvitation(inv))
      .filter((inv): inv is StaffInvitation => inv !== null)
      .map((inv) => ({
        ...inv,
        token: '***',
      }));
  }

  /**
   * 🔄 RENVOYER INVITATION (Admin utility)
   * Génère un nouveau token et prolonge l'expiration
   */
  async resendInvitation(
    invitationId: string,
    adminMembershipId: string,
    structureId?: string,
  ): Promise<{
    message: string;
    token: string;
    expiresAt: Date;
    nextResendAvailableAt?: Date;
  }> {
    try {
      // 1. Récupérer l'invitation par ID
      const stored = await this.redisStore.getById(invitationId);
      if (!stored) {
        throw new NotFoundException('Invitation non trouvée');
      }

      // ✅ SÉCURITÉ: un admin ne peut renvoyer que les invitations de SA structure.
      if (structureId && stored.structureId !== structureId) {
        this.logger.warn(
          `Tentative de renvoi cross-tenant: membership ${adminMembershipId} → invitation ${invitationId}`,
        );
        throw new ForbiddenException(
          'Vous ne pouvez renvoyer que les invitations de votre propre structure',
        );
      }

      const invitation = this.mapStoredToStaffInvitation(stored);
      if (!invitation) {
        throw new NotFoundException('Invitation non trouvée');
      }

      // 2. Vérifier que l'invitation n'est pas expirée ou terminée
      if (invitation.status !== 'PENDING') {
        throw new BadRequestException(
          `Impossible de renvoyer une invitation ${invitation.status.toLowerCase()}`,
        );
      }

      // 3. Rate limiting: max 3 resends/day per email
      await this.rateLimiter.checkAndIncrement(
        'resend-invitation',
        invitation.email,
        3,
        86400,
      );

      // 4. Générer nouveau token
      const newToken = RedisInvitationStore.generateToken();
      const newExpiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 jours

      // 5. Mettre à jour l'invitation dans Redis
      await this.redisStore.update(invitationId, {
        token: newToken,
        expiresAt: newExpiresAt,
        resendCount: (stored.resendCount || 0) + 1,
        lastResendAt: Date.now(),
      });

      this.logger.log(
        `✅ Invitation renvoyée: ${invitationId} à ${invitation.email} | Renvois: ${(stored.resendCount || 0) + 1}`,
      );

      return {
        message: `Invitation renvoyée avec succès. Renvois totaux: ${(stored.resendCount || 0) + 1}`,
        token: newToken,
        expiresAt: new Date(newExpiresAt),
        nextResendAvailableAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h later
      };
    } catch (error) {
      this.logger.error(
        `Error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }

  async resumeInvitation(email: string): Promise<{
    status: string;
    email: string;
    identityId?: string;
    membershipId?: string;
    token: string;
    nextStep: string;
    message: string;
    expiresAt: Date;
  }> {
    try {
      this.logger.log(`Resume inscription for: ${email}`);

      const identity = await this.findIdentityByEmail(email);

      if (!identity) {
        throw new NotFoundException(
          'Aucune inscription trouvée pour cet email. Demandez une nouvelle invitation.',
        );
      }

      const authAccount = await this.authAccountRepository.findOne({
        where: { email: email.toLowerCase().trim() },
      });

      const membership = await this.membershipRepository.findOne({
        where: { identityId: identity.id },
        order: { createdAt: 'DESC' },
      });

      if (!membership) {
        throw new NotFoundException(
          'Aucun membership trouvé pour cette identité',
        );
      }

      const token = RedisInvitationStore.generateToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      await this.redisStore.create({
        email: email.toLowerCase().trim(),
        structureId: membership.structureId,
        departmentId: membership.departmentId,
        roles: [],
        invitedBy: 'system',
        token,
        expiresAt: expiresAt.getTime(),
        origin: 'RESUME',
      });

      let status = 'incomplete_identity';
      let nextStep = 'complete-identity';
      let message = 'Inscription partiellement complétée. Continuons...';

      if (!identity.prenom || !identity.nom) {
        status = 'incomplete_identity';
        nextStep = 'complete-identity';
        message = 'Complétez votre profil pour terminer inscription';
      } else if (authAccount && identity.prenom && identity.nom) {
        status = 'has_auth';
        nextStep = 'login';
        message = 'Votre compte est prêt. Connectez-vous maintenant.';
      } else if (!authAccount && (identity.prenom || identity.nom)) {
        status = 'incomplete_auth';
        nextStep = 'accept-invitation';
        message = 'Créez votre mot de passe pour activer votre compte';
      }

      await this.auditService.logAsync({
        action: 'RESUME_INVITATION' as any,
        resourceType: AuditResourceType.STAFF,
        resourceId: identity.id,
        endpoint: '/staff/resume-invitation',
        httpMethod: 'POST',
        metadata: {
          email,
          status,
          nextStep,
          hasAuth: !!authAccount,
        },
      });

      this.logger.log(
        `Inscription reprise: ${identity.id}, next step: ${nextStep}`,
      );

      return {
        status,
        email,
        identityId: identity.id,
        membershipId: membership.id,
        token,
        nextStep,
        message,
        expiresAt,
      };
    } catch (error) {
      this.logger.error(
        `Error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      throw error;
    }
  }
}
