import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, QueryFailedError, Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { randomBytes, createHash } from 'crypto';
import { AuthAccount, AccountStatus } from '../../auth/entities/auth-account.entity';
import { Identity, StaffProfession } from '../../auth/entities/identity.entity';
import { User } from '../../user/user.entity';
import {
  MembershipStatus,
  OnboardingSource,
  StaffMembership,
} from '../entities/staff-membership.entity';
import {
  MembershipRole,
  RoleScope,
  StaffRole,
} from '../entities/membership-role.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { QuotaService } from '../../quota/services/quota.service';
import { QuotaModuleType } from '../../quota/quota.types';
import { canInviteRoles, IT_PROVISION_ALLOWED_ROLES } from '../permissions/role-groups';
import { IdentityResolverService } from './identity-resolver.service';
import { PhoneNormalizationService } from './phone-normalization.service';
import { SmsService } from './sms.service';
import { StaffOtpService } from './staff-otp.service';
import { RateLimitingService } from './rate-limiting.service';
import { RedisInvitationStore } from './redis-invitation.store';
import {
  DirectCreateStaffDto,
  OnboardingChannel,
} from '../dto/direct-create-staff.dto';
import { AttachExistingStaffDto, VerifyAttachmentDto } from '../dto/attach-existing-staff.dto';

export interface OnboardingActor {
  identityId: string;
  membership: StaffMembership;
  roles: StaffRole[];
}

export interface DirectCreateResult {
  identityId: string;
  membershipId: string;
  accountStatus: AccountStatus;
  mustChangePassword: boolean;
  activation?: {
    channel: OnboardingChannel;
    expiresAt: Date;
    /** Retourné UNIQUEMENT pour le canal CODE (communiqué en main propre) */
    code?: string;
  };
}

export interface AttachResult {
  identityId: string;
  membershipId: string;
  status: MembershipStatus;
  activation: {
    channel: OnboardingChannel;
    expiresAt: Date;
    code?: string;
  };
}

/**
 * 🧑⚕️ StaffOnboardingService
 *
 * Deux flux distincts (décisions produit):
 *
 * 1. `createDirectStaff` — l'admin hôpital crée un profil/compоte. Acte de
 *    gestion RH : pas de consentement préalable. Avec `initialPassword`
 *    (canal NONE/CODE), le compte passe ACTIVE + changement forcé. Sans mot
 *    de passe (canal SMS/CODE), le compte reste PENDING_ACTIVATION + OTP.
 *
 * 2. `attachExistingStaff` — un `Identity` existe déjà (créé par un autre
 *    hôpital). Le consentement de la personne est OBLIGATOIRE : un OTP/code
 *    est émis, le `StaffMembership` naît PENDING_ACTIVATION et ne devient
 *    ACTIVE qu'après `verifyAttachment`.
 */
@Injectable()
export class StaffOnboardingService {
  private readonly logger = new Logger(StaffOnboardingService.name);

  constructor(
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(AuthAccount)
    private readonly authAccountRepo: Repository<AuthAccount>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepo: Repository<MembershipRole>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly resolver: IdentityResolverService,
    private readonly phoneNormalization: PhoneNormalizationService,
    private readonly smsService: SmsService,
    private readonly otpService: StaffOtpService,
    private readonly rateLimiter: RateLimitingService,
    private readonly redisStore: RedisInvitationStore,
    private readonly dataSource: DataSource,
    @Optional() private readonly auditService?: AuditService,
    @Optional() private readonly quotaService?: QuotaService,
  ) {}

  // ============================================================
  // 1bis. PROVISIONING PAR L'INFORMATIQUE (allowlist stricte)
  // ============================================================

  /**
   * 🖥️ Provisioning IT : crée un compte avec un rôle de l'allowlist.
   *
   * - Un `INFORMATICIEN` ne peut attribuer QUE `IT_PROVISION_ALLOWED_ROLES`
   *   (jamais direction, clinique prescripteur, finance).
   * - Un rôle élevé (super admin/admin/MD) conserve les règles normales.
   */
  async provisionStaffByIt(
    dto: DirectCreateStaffDto,
    actor: OnboardingActor,
  ): Promise<DirectCreateResult> {
    const elevated = actor.roles.some((r) =>
      [
        StaffRole.SUPER_ADMIN,
        StaffRole.ADMIN_HOPITAL,
        StaffRole.MEDECIN_DIRECTEUR,
      ].includes(r),
    );

    if (!elevated && !IT_PROVISION_ALLOWED_ROLES.includes(dto.role)) {
      throw new ForbiddenException(
        `L'informatique ne peut provisionner que les rôles suivants: ${IT_PROVISION_ALLOWED_ROLES.join(', ')}`,
      );
    }

    return this.createDirectStaff(dto, actor);
  }

  // ============================================================
  // 1. CRÉATION DIRECTE
  // ============================================================

  async createDirectStaff(
    dto: DirectCreateStaffDto,
    actor: OnboardingActor,
  ): Promise<DirectCreateResult> {
    await this.rateLimiter.checkAndIncrement('direct-create', actor.identityId);
    this.assertCanAssignRole(actor.roles, [dto.role]);

    // ✅ SÉCURITÉ: un acteur non-SUPER_ADMIN ne peut créer que dans SA structure,
    // même si le client fournit un autre `structureId` (anti cross-tenant).
    const structureId =
      actor.roles.includes(StaffRole.SUPER_ADMIN) && dto.structureId
        ? dto.structureId
        : actor.membership.structureId;
    const defaultCountry = await this.getStructureCountry(structureId);

    const email = this.resolver.normalizeEmail(dto.email);
    const phoneE164 = dto.phone
      ? this.phoneNormalization.normalize(dto.phone, defaultCountry)
      : undefined;

    if (!email && !phoneE164) {
      throw new BadRequestException('Email ou téléphone requis');
    }

    await this.resolver.assertNoCrossConflict({ email, phoneE164 });

    const existing = await this.resolver.findExisting({ email, phoneE164 });
    if (existing.identity) {
      await this.assertNoActiveMembership(existing.identity.id, structureId);
      const otherMemberships = await this.membershipRepo.count({
        where: {
          identityId: existing.identity.id,
          status: MembershipStatus.ACTIVE,
        },
      });
      if (otherMemberships > 0) {
        throw new ConflictException(
          'Ce profil existe déjà dans une autre structure. Le rattachement ' +
            '(consentement requis via OTP) doit être utilisé: POST /staff/attach.',
        );
      }
    }

    const hasInitialPassword = Boolean(dto.initialPassword);
    const accountStatus = hasInitialPassword
      ? AccountStatus.ACTIVE
      : AccountStatus.PENDING_ACTIVATION;
    const membershipStatus = hasInitialPassword
      ? MembershipStatus.ACTIVE
      : MembershipStatus.PENDING_ACTIVATION;

    const result = await this.withUniqueMapping(() => this.runWithQuota(
      structureId,
      async (manager) => {
        const identityRepo = manager.getRepository(Identity);
        const authRepo = manager.getRepository(AuthAccount);
        const membershipRepo = manager.getRepository(StaffMembership);
        const roleRepo = manager.getRepository(MembershipRole);

        let identity =
          existing.identity ??
          identityRepo.create({
            email,
            phoneE164,
            phone: phoneE164,
            prenom: dto.prenom,
            nom: dto.nom,
            postnom: dto.postnom,
            profession: dto.profession,
            numeroOrdre: dto.numeroOrdre,
            createdBy: actor.identityId,
            dataProcessingConsent: true,
            consentGivenAt: new Date(),
          });
        if (!identity.id) {
          identity = await identityRepo.save(identity);
        } else {
          // Compléter les champs manquants du profil orphelin réutilisé
          identity.prenom = identity.prenom ?? dto.prenom;
          identity.nom = identity.nom ?? dto.nom;
          identity.postnom = identity.postnom ?? dto.postnom;
          if (!identity.phoneE164 && phoneE164) {
            identity.phoneE164 = phoneE164;
            identity.phone = phoneE164;
          }
          if (!identity.profession && dto.profession) {
            identity.profession = dto.profession;
          }
          identity = await identityRepo.save(identity);
        }

        // AuthAccount (créer si absent)
        let account = await authRepo.findOne({
          where: { identityId: identity.id },
        });
        if (!account) {
          const passwordHash = hasInitialPassword
            ? await argon2.hash(dto.initialPassword!, {
                type: argon2.argon2id,
                memoryCost: 2 ** 16,
                timeCost: 3,
                parallelism: 1,
              })
            : await argon2.hash(randomBytes(32).toString('hex'), {
                type: argon2.argon2id,
              });

          account = authRepo.create({
            identityId: identity.id,
            email,
            phoneE164,
            phoneVerified: false,
            passwordHash,
            isActive: true,
            emailVerified: Boolean(email),
            emailVerifiedAt: email ? new Date() : undefined,
            status: accountStatus,
            mustChangePassword: hasInitialPassword,
          });
          account = await authRepo.save(account);
        }

        // Membership
        let membership = await membershipRepo.findOne({
          where: {
            identityId: identity.id,
            structureId,
            deletedAt: IsNull(),
          },
        });
        if (!membership) {
          membership = membershipRepo.create({
            identityId: identity.id,
            structureId,
            departmentId: dto.departmentId,
            positionTitle: dto.positionTitle,
            matricule: dto.matricule,
            status: membershipStatus,
            startDate: new Date(),
            onboardingSource: OnboardingSource.DIRECT_CREATED,
            createdBy: actor.identityId,
          });
        } else {
          membership.status = membershipStatus;
          membership.departmentId = dto.departmentId ?? membership.departmentId;
          membership.positionTitle = dto.positionTitle ?? membership.positionTitle;
          membership.matricule = dto.matricule ?? membership.matricule;
          membership.onboardingSource = OnboardingSource.DIRECT_CREATED;
          membership.updatedBy = actor.identityId;
        }
        membership = await membershipRepo.save(membership);

        // Rôle unique (règle tranchée: un seul rôle actif)
        await roleRepo.delete({ membershipId: membership.id });
        await roleRepo.save(
          roleRepo.create({
            membershipId: membership.id,
            role: dto.role,
            scope: dto.departmentId ? RoleScope.DEPARTMENT : RoleScope.GLOBAL,
            departmentId: dto.departmentId,
            validFrom: new Date(),
            assignedBy: actor.identityId,
            assignedAt: new Date(),
          }),
        );

        return { identity, membership, account };
      },
    ), 'direct');

    // Activation hors transaction (OTP/SMS)
    let activation: DirectCreateResult['activation'];
    if (!hasInitialPassword) {
      activation = await this.issueActivation(
        result.identity.phoneE164 ?? email ?? result.identity.publicId,
        result.membership.id,
        result.identity.phoneE164,
        dto.onboardingChannel,
        structureId,
        actor.identityId,
        result.identity,
        'ACTIVATION',
      );
    }

    await this.safeAudit('CREATE', result.membership.id, actor.identityId, {
      mode: 'DIRECT_CREATED',
      structureId,
      role: dto.role,
      channel: dto.onboardingChannel,
      accountStatus,
      hasInitialPassword,
    });

    return {
      identityId: result.identity.id,
      membershipId: result.membership.id,
      accountStatus,
      mustChangePassword: hasInitialPassword,
      activation,
    };
  }

  // ============================================================
  // 2. RATTACHEMENT D'UN PROFIL EXISTANT (consentement requis)
  // ============================================================

  async attachExistingStaff(
    dto: AttachExistingStaffDto,
    actor: OnboardingActor,
  ): Promise<AttachResult> {
    await this.rateLimiter.checkAndIncrement('attach-staff', actor.identityId);
    this.assertCanAssignRole(actor.roles, [dto.role]);

    if (
      dto.onboardingChannel !== OnboardingChannel.SMS &&
      dto.onboardingChannel !== OnboardingChannel.CODE
    ) {
      throw new BadRequestException(
        'Le rattachement exige une validation par consentement (SMS ou CODE)',
      );
    }

    // ✅ SÉCURITÉ: un acteur non-SUPER_ADMIN ne peut rattacher que dans SA structure,
    // même si le client fournit un autre `structureId` (anti cross-tenant).
    const structureId =
      actor.roles.includes(StaffRole.SUPER_ADMIN) && dto.structureId
        ? dto.structureId
        : actor.membership.structureId;
    const defaultCountry = await this.getStructureCountry(structureId);

    const identity = await this.resolveIdentityForAttach(dto, defaultCountry);
    await this.assertNoActiveMembership(identity.id, structureId);

    const identifier =
      identity.phoneE164 ??
      identity.email ??
      identity.publicId;
    if (!identifier) {
      throw new BadRequestException(
        "Impossible d'identifier la personne pour l'OTP",
      );
    }

    const membership = await this.withUniqueMapping(
      () =>
        this.runWithQuota(structureId, async (manager) => {
          const membershipRepo = manager.getRepository(StaffMembership);
          const roleRepo = manager.getRepository(MembershipRole);

          let m = await membershipRepo.findOne({
            where: { identityId: identity.id, structureId, deletedAt: IsNull() },
          });
          if (!m) {
            m = membershipRepo.create({
              identityId: identity.id,
              structureId,
              departmentId: dto.departmentId,
              positionTitle: dto.positionTitle,
              status: MembershipStatus.PENDING_ACTIVATION,
              startDate: new Date(),
              onboardingSource: OnboardingSource.ATTACHED_EXISTING,
              createdBy: actor.identityId,
            });
          } else {
            m.status = MembershipStatus.PENDING_ACTIVATION;
            m.onboardingSource = OnboardingSource.ATTACHED_EXISTING;
            m.updatedBy = actor.identityId;
          }
          m = await membershipRepo.save(m);

          await roleRepo.delete({ membershipId: m.id });
          await roleRepo.save(
            roleRepo.create({
              membershipId: m.id,
              role: dto.role,
              scope: dto.departmentId ? RoleScope.DEPARTMENT : RoleScope.GLOBAL,
              departmentId: dto.departmentId,
              validFrom: new Date(),
              assignedBy: actor.identityId,
              assignedAt: new Date(),
            }),
          );

          return m;
        }),
      'attach',
    );

    const activation = await this.issueActivation(
      identifier,
      membership.id,
      identity.phoneE164,
      dto.onboardingChannel,
      structureId,
      actor.identityId,
      identity,
      'ATTACH',
    );

    await this.safeAudit('CREATE', membership.id, actor.identityId, {
      mode: 'ATTACHED_EXISTING',
      structureId,
      role: dto.role,
      channel: dto.onboardingChannel,
    });

    return {
      identityId: identity.id,
      membershipId: membership.id,
      status: MembershipStatus.PENDING_ACTIVATION,
      activation,
    };
  }

  async verifyAttachment(dto: VerifyAttachmentDto): Promise<{
    identityId: string;
    membershipId: string;
    status: MembershipStatus;
  }> {
    const defaultCountry = await this.getStructureCountry(dto.structureId);
    const identity = await this.resolveIdentifierToIdentity(
      dto.identifier,
      defaultCountry,
    );
    if (!identity) {
      throw new NotFoundException('Profil introuvable pour cet identifiant');
    }

    const identifier = identity.phoneE164 ?? identity.email ?? identity.publicId;
    await this.otpService.verify(identifier, 'ATTACH', dto.code);

    const membership = await this.membershipRepo.findOne({
      where: {
        identityId: identity.id,
        structureId: dto.structureId,
        deletedAt: IsNull(),
      },
    });
    if (!membership) {
      throw new NotFoundException('Membership à activer introuvable');
    }
    if (membership.status === MembershipStatus.ACTIVE) {
      throw new ConflictException('Ce rattachement est déjà actif');
    }

    membership.status = MembershipStatus.ACTIVE;
    membership.startDate = new Date();
    membership.activationTokenHash = undefined;
    membership.updatedBy = identity.id;
    await this.membershipRepo.save(membership);

    // Activer le compte si en attente
    const account = await this.authAccountRepo.findOne({
      where: { identityId: identity.id },
    });
    if (account && account.status === AccountStatus.PENDING_ACTIVATION) {
      account.status = AccountStatus.ACTIVE;
      if (identity.phoneE164) account.phoneVerified = true;
      await this.authAccountRepo.save(account);
    }
    if (identity.phoneE164 && !identity.phoneVerified) {
      identity.phoneVerified = true;
      await this.identityRepo.save(identity);
    }

    await this.safeAudit('UPDATE', membership.id, identity.id, {
      mode: 'ATTACH_VERIFIED',
      structureId: dto.structureId,
    });

    return {
      identityId: identity.id,
      membershipId: membership.id,
      status: MembershipStatus.ACTIVE,
    };
  }

  // ============================================================
  // 2bis. ACTIVATION D'UN COMPTE PENDING_ACTIVATION (OTP + mot de passe)
  // ============================================================

  /**
   * Demande d'un NOUVEAU code d'activation (SMS). Ne renvoie jamais le code
   * (endpoint public) — il est délivré par SMS ou déjà détenu par l'admin.
   */
  async requestActivationOtp(dto: {
    identifier: string;
    structureId?: string;
  }): Promise<{ delivered: boolean; expiresAt: Date; channel: 'SMS' }> {
    const defaultCountry = dto.structureId
      ? await this.getStructureCountry(dto.structureId)
      : process.env.DEFAULT_PHONE_COUNTRY ?? 'CD';

    const identity = await this.resolveIdentifierToIdentity(
      dto.identifier,
      defaultCountry,
    );
    if (!identity) {
      throw new NotFoundException('Aucun compte pour cet identifiant');
    }

    const account = await this.authAccountRepo.findOne({
      where: { identityId: identity.id },
    });
    if (!account) {
      throw new NotFoundException('Compte introuvable');
    }
    if (account.status === AccountStatus.ACTIVE) {
      throw new BadRequestException('Ce compte est déjà activé');
    }
    if (!identity.phoneE164) {
      throw new BadRequestException(
        'Aucun numéro de téléphone associé. Utilisez le code fourni par votre administrateur.',
      );
    }

    const { code, expiresAt } = await this.otpService.issue(
      identity.phoneE164,
      'ACTIVATION',
    );

    const sms = await this.smsService.send(
      identity.phoneE164,
      `MediQora: votre code d'activation est ${code}. Valable 10 minutes.`,
    );

    return { delivered: sms.delivered, expiresAt, channel: 'SMS' };
  }

  /**
   * Active le compte: valide l'OTP, définit le mot de passe, passe
   * AuthAccount ACTIVE et les memberships PENDING_ACTIVATION ACTIVE.
   */
  async activateAccount(dto: {
    identifier: string;
    code: string;
    password: string;
    structureId?: string;
  }): Promise<{ identityId: string; status: AccountStatus }> {
    const defaultCountry = dto.structureId
      ? await this.getStructureCountry(dto.structureId)
      : process.env.DEFAULT_PHONE_COUNTRY ?? 'CD';

    const identity = await this.resolveIdentifierToIdentity(
      dto.identifier,
      defaultCountry,
    );
    if (!identity) {
      throw new NotFoundException('Aucun compte pour cet identifiant');
    }

    const account = await this.authAccountRepo.findOne({
      where: { identityId: identity.id },
    });
    if (!account) {
      throw new NotFoundException('Compte introuvable');
    }

    const target = identity.phoneE164 ?? identity.email;
    if (!target) {
      throw new BadRequestException('Identifiant de vérification indisponible');
    }

    await this.otpService.verify(target, 'ACTIVATION', dto.code);

    account.passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
      memoryCost: 2 ** 16,
      timeCost: 3,
      parallelism: 1,
    });
    account.status = AccountStatus.ACTIVE;
    account.mustChangePassword = false;
    if (identity.phoneE164) account.phoneVerified = true;
    await this.authAccountRepo.save(account);

    if (identity.phoneE164 && !identity.phoneVerified) {
      identity.phoneVerified = true;
      await this.identityRepo.save(identity);
    }

    // Activer tous les memberships en attente d'activation
    await this.membershipRepo.update(
      {
        identityId: identity.id,
        status: MembershipStatus.PENDING_ACTIVATION,
      },
      {
        status: MembershipStatus.ACTIVE,
        startDate: new Date(),
      },
    );

    await this.safeAudit('UPDATE', identity.id, identity.id, {
      mode: 'ACCOUNT_ACTIVATED',
    });

    return { identityId: identity.id, status: AccountStatus.ACTIVE };
  }

  // ============================================================
  // 3. RECHERCHE ANNUAIRE INTER-HÔPITAUX
  // ============================================================

  async searchDirectory(
    query: { phone?: string; email?: string; publicId?: string },
    actor: OnboardingActor,
  ): Promise<{
    found: boolean;
    profile?: {
      publicId: string;
      maskedName: string;
      profession?: StaffProfession;
      phoneLast4?: string;
      hasAccount: boolean;
      activeMemberships: number;
      isMemberOfCurrentStructure: boolean;
    };
  }> {
    await this.rateLimiter.checkAndIncrement('directory-search', actor.identityId);

    const defaultCountry = await this.getStructureCountry(
      actor.membership.structureId,
    );
    const identity = query.publicId
      ? await this.identityRepo.findOne({
          where: { publicId: query.publicId, deletedAt: IsNull() },
          relations: ['authAccount'],
        })
      : (await this.resolver.findExisting({
          email: query.email,
          phone: query.phone,
          defaultCountry,
        })).identity;

    if (!identity) {
      return { found: false };
    }

    // ✅ Throttle ciblé (cumulé tous hôpitaux) sur l'identifiant destinataire
    const target = identity.phoneE164 ?? identity.email ?? identity.publicId;
    await this.rateLimiter.checkAndIncrement('directory-search-target', target);

    const activeMemberships = await this.membershipRepo.count({
      where: { identityId: identity.id, status: MembershipStatus.ACTIVE },
    });
    const isMemberOfCurrentStructure = await this.membershipRepo
      .count({
        where: {
          identityId: identity.id,
          structureId: actor.membership.structureId,
          status: MembershipStatus.ACTIVE,
        },
      })
      .then((c) => c > 0);

    return {
      found: true,
      profile: {
        publicId: identity.publicId,
        maskedName: this.maskName(identity.fullName ?? ''),
        profession: identity.profession,
        phoneLast4: identity.phoneE164
          ? identity.phoneE164.slice(-4)
          : undefined,
        hasAccount: Boolean(identity.authAccount),
        activeMemberships,
        isMemberOfCurrentStructure,
      },
    };
  }

  // ============================================================
  // HELPERS
  // ============================================================

  private assertCanAssignRole(
    inviterRoles: StaffRole[],
    targetRoles: StaffRole[],
  ): void {
    const { allowed, forbiddenRole } = canInviteRoles(
      inviterRoles,
      targetRoles,
    );
    if (!allowed) {
      throw new ForbiddenException(
        `Vous ne pouvez pas assigner le rôle ${forbiddenRole} (niveau supérieur ou égal au vôtre)`,
      );
    }
  }

  /**
   * Intercepte les violations d'index uniques partiels (course entre deux
   * requêtes concurrentes) et les convertit en réponse métier 409 (point 3).
   */
  private async withUniqueMapping<T>(
    fn: () => Promise<T>,
    context: 'direct' | 'attach',
  ): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (!this.isUniqueViolation(error)) throw error;

      const constraint = this.uniqueConstraintName(error);
      const isPhone = constraint?.includes('PHONE');
      const isEmail = constraint?.includes('EMAIL');
      const isMembership = constraint?.includes('MEMBERSHIP');

      const code = isMembership
        ? 'ALREADY_MEMBER'
        : isPhone
          ? 'PROFILE_PHONE_EXISTS'
          : isEmail
            ? 'PROFILE_EMAIL_EXISTS'
            : 'PROFILE_ALREADY_EXISTS';

      const message = isMembership
        ? 'Ce staff est déjà membre de cette structure.'
        : context === 'attach'
          ? 'Un rattachement est déjà en cours pour ce profil (consentement en attente).'
          : 'Un profil existe déjà pour cet identifiant. Utilisez le rattachement (consentement requis) via POST /staff/attach.';

      this.logger.warn(
        `Conflit d'unicité (${constraint ?? 'inconnu'}) lors de ${context}`,
      );
      throw new ConflictException({
        statusCode: 409,
        code,
        message,
        constraint,
      });
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const e = error as unknown as {
      code?: string;
      driverError?: { code?: string };
    };
    return e.code === '23505' || e.driverError?.code === '23505';
  }

  private uniqueConstraintName(error: unknown): string | undefined {
    const e = error as unknown as {
      constraint?: string;
      driverError?: { constraint?: string };
    };
    return e.driverError?.constraint ?? e.constraint;
  }

  private async assertNoActiveMembership(
    identityId: string,
    structureId: string,
  ): Promise<void> {
    const existing = await this.membershipRepo.findOne({
      where: {
        identityId,
        structureId,
        status: MembershipStatus.ACTIVE,
      },
    });
    if (existing) {
      throw new ConflictException('Ce staff fait déjà partie de cette structure');
    }
  }

  private async resolveIdentityForAttach(
    dto: AttachExistingStaffDto,
    defaultCountry: string,
  ): Promise<Identity> {
    if (dto.identityPublicId) {
      const byPublic = await this.identityRepo.findOne({
        where: { publicId: dto.identityPublicId, deletedAt: IsNull() },
      });
      if (!byPublic) {
        throw new NotFoundException('Profil introuvable (public_id)');
      }
      return byPublic;
    }
    const identity = await this.resolveIdentifierToIdentity(
      dto.phone ?? dto.email ?? '',
      defaultCountry,
    );
    if (!identity) {
      throw new NotFoundException(
        'Aucun profil existant pour cet identifiant. Utilisez la création directe.',
      );
    }
    return identity;
  }

  private async resolveIdentifierToIdentity(
    identifier: string,
    defaultCountry: string,
  ): Promise<Identity | null> {
    if (this.phoneNormalization.isPhoneLike(identifier)) {
      const phoneE164 = this.phoneNormalization.normalize(
        identifier,
        defaultCountry,
      );
      return this.identityRepo.findOne({
        where: { phoneE164, deletedAt: IsNull() },
      });
    }
    return this.identityRepo.findOne({
      where: { email: identifier.toLowerCase().trim(), deletedAt: IsNull() },
    });
  }

  private async issueActivation(
    identifier: string,
    membershipId: string,
    phoneE164: string | undefined,
    channel: OnboardingChannel,
    structureId: string,
    invitedBy: string,
    identity: Identity,
    purpose: 'ACTIVATION' | 'ATTACH',
  ): Promise<{ channel: OnboardingChannel; expiresAt: Date; code?: string }> {
    const { code, expiresAt } = await this.otpService.issue(identifier, purpose);

    // Tracer le hash du code sur le membership (jamais le code)
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
    });
    if (membership) {
      membership.activationTokenHash = createHash('sha256')
        .update(code)
        .digest('hex');
      await this.membershipRepo.save(membership);
    }

    // Enregistrer l'invitation dans le store partagé (rattachement par identityId)
    await this.redisStore.create({
      email: identity.email ?? '',
      structureId,
      departmentId: membership?.departmentId,
      roles: [],
      invitedBy,
      token: createHash('sha256')
        .update(`${identifier}:${Date.now()}`)
        .digest('hex'),
      expiresAt: expiresAt.getTime(),
      identityId: identity.id,
      phoneE164,
      channel,
    });

    if (channel === OnboardingChannel.SMS && phoneE164) {
      const smsResult = await this.smsService.send(
        phoneE164,
        `MediQora: votre code de validation est ${code}. Valable 10 minutes.`,
      );
      if (!smsResult.delivered) {
        this.logger.warn(
          `SMS non délivré pour membership ${membershipId} — utiliser le canal CODE`,
        );
      }
      return { channel, expiresAt };
    }

    // Canal CODE: le code est retourné à l'admin (jamais loggué, jamais en SMS)
    return { channel, expiresAt, code };
  }

  private async getStructureCountry(structureId: string): Promise<string> {
    try {
      const structure = await this.userRepo.findOne({
        where: { publicId: structureId },
        select: ['country'],
      });
      return structure?.country ?? process.env.DEFAULT_PHONE_COUNTRY ?? 'CD';
    } catch {
      return process.env.DEFAULT_PHONE_COUNTRY ?? 'CD';
    }
  }

  private maskName(fullName: string): string {
    if (!fullName) return '—';
    return fullName
      .split(/\s+/)
      .filter(Boolean)
      .map((part) =>
        part.length <= 1 ? part : `${part[0]}${'*'.repeat(part.length - 1)}`,
      )
      .join(' ');
  }

  private async runWithQuota<T>(
    structureId: string,
    callback: (manager: import('typeorm').EntityManager) => Promise<T>,
  ): Promise<T> {
    const structureOwner = await this.userRepo.findOne({
      where: { publicId: structureId },
      select: ['id'],
    });
    if (!structureOwner) {
      throw new NotFoundException('Structure introuvable');
    }

    if (!this.quotaService) {
      return this.dataSource.transaction(callback);
    }

    return this.quotaService.executeWithQuota(
      structureOwner.id,
      QuotaModuleType.STAFF,
      async (manager) => {
        await this.quotaService!.checkStaffLimit(structureId, manager);
        return callback(manager);
      },
      { metadata: { endpoint: '/staff/direct|/staff/attach' } },
    );
  }

  private async safeAudit(
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    resourceId: string,
    identityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.auditService) return;
    try {
      await this.auditService.logAsync({
        action: AuditAction[action],
        resourceType: AuditResourceType.STAFF,
        resourceId,
        identityId,
        endpoint: '/staff/onboarding',
        httpMethod: 'POST',
        metadata,
      });
    } catch (error) {
      this.logger.warn(
        `Audit onboarding échoué: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
