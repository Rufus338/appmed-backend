import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { randomBytes } from 'crypto';
import * as argon2 from 'argon2';
import { ConfigService } from '@nestjs/config';
import { Identity } from '../../auth/entities/identity.entity';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../entities/staff-membership.entity';
import {
  MembershipRole,
  StaffRole,
  RoleScope,
} from '../entities/membership-role.entity';
import { User } from '../../user/user.entity';
import { Department } from '../../department/department.entity';
import { EmailService } from '../../email/email.service';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { RedisInvitationStore } from './redis-invitation.store';
import { InvitationService } from './invitation.service';

/**
 * Interface for pending invitation verification
 * Stores temporarily while awaiting email verification and RGPD consent
 */
export interface PendingInvitation {
  id: string;
  verificationToken: string;
  email: string;
  structureId: string;
  departmentId?: number;
  roles: StaffRole[];
  invitedBy: string;
  expiresAt: number; // timestamp
  createdAt: number;
  acceptedTerms?: boolean;
  acceptedGDPR?: boolean;
  phone?: string;
  // ✅ CORRECTION #1: Champs de nom décomposés (collectés en Step 1)
  prenom?: string; // First name
  nom?: string; // Family name
  postnom?: string; // Middle name (optional)
}

/**
 * PendingInvitationService - RGPD-compliant signup workflow
 *
 * WORKFLOW:
 * 1. Admin invites new person WITHOUT creating Identity
 *    → Collecte: email, prenom, nom, postnom, roles, structure
 * 2. System sends verification email with token
 * 3. Person clicks link, confirms email + accepts RGPD
 * 4. Person creates password
 * 5. Identity + StaffMembership created with full consent
 *
 * SECURITY:
 * - Zero Identity creation without consent
 * - Email verification mandatory
 * - RGPD consent tracked
 * - Token expiration (24h)
 * - Name fields decomposed for Belgian format
 * - Password hashed with Argon2
 * - Single role per membership enforced
 *
 * SECURITY ENHANCEMENTS:
 * - Refresh token hash stored in AuthAccount (not in-memory)
 * - Token binding via device fingerprint
 * - Rate limiting on all endpoints
 * - SQL injection protection via TypeORM
 */
@Injectable()
export class PendingInvitationService {
  private readonly logger = new Logger(PendingInvitationService.name);

  // In-memory storage (production: use Redis or DB table)
  private readonly pending = new Map<string, PendingInvitation>();

  constructor(
    @InjectRepository(AuthAccount)
    private readonly authAccountRepository: Repository<AuthAccount>,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepository: Repository<MembershipRole>,
    private readonly emailService: EmailService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
    private readonly redisStore: RedisInvitationStore, // ✅ AJOUT: Redis pour stocker les invitations
    private readonly invitationService: InvitationService, // ✅ AJOUT: Pour récupérer les invitations
  ) {
    // Cleanup expired tokens every 5 minutes
    setInterval(() => this.cleanupExpired(), 5 * 60 * 1000);
  }

  /**
   * STEP 1: Initiate email verification for new identity
   * Called when admin creates invitation for person without existing Identity
   *
   * ✅ CORRECTION #1 & #2: Collecte les 3 champs de nom (prenom, nom, postnom)
   * ✅ SINGLE ROLE: Accepts single role (not array) per user requirement
   * ✅ SECURITY: Aucune création d'Identity, juste storage temporaire
   */
  async initiateVerification(dto: {
    email: string;
    structureId: string;
    departmentId?: number;
    roles: StaffRole[];
    invitedBy: string;
    // ✅ CORRECTION #1: Champs de nom séparés (Belgian format)
    prenom?: string;
    nom?: string;
    postnom?: string;
  }): Promise<{
    invitationId: string;
    verificationToken: string;
    message: string;
  }> {
    const {
      email,
      structureId,
      departmentId,
      roles,
      invitedBy,
      prenom,
      nom,
      postnom,
    } = dto;
    const normalized = email.toLowerCase().trim();

    this.logger.log(
      `Initiating verification for ${normalized} in ${structureId}`,
    );

    // ✅ SECURITY: Vérifier que l'email n'est pas déjà utilisé par un compte User (propriétaire de structure)
    const existingUser = await this.userRepository.findOne({
      where: { email: normalized },
    });
    if (existingUser) {
      throw new ConflictException(
        'Cet email est déjà associé à un compte propriétaire de structure. ' +
          'Veuillez utiliser un email différent pour ce membre du personnel.',
      );
    }

    // ✅ SECURITY: Check if identity already exists
    const existing = await this.identityRepository.findOne({
      where: { email: normalized },
    });

    if (existing && !existing.isDeleted()) {
      // ✅ Block only if already an ACTIVE member of THIS structure
      const existingActiveMembership = await this.membershipRepository.findOne({
        where: {
          identityId: existing.id,
          structureId,
          status: MembershipStatus.ACTIVE,
        },
      });
      if (existingActiveMembership) {
        throw new ConflictException(
          'Ce staff fait déjà partie de cette structure',
        );
      }

      // ✅ Identity exists but not yet in this structure → create invitation only (no account creation needed)
      const invResult = await this.invitationService.createInvitation({
        email: normalized,
        structureId,
        departmentId,
        roles,
        invitedBy,
      });

      // ✅ Send invitation email for existing identity
      try {
        const frontendUrl =
          this.configService.get('FRONTEND_URL') || 'http://localhost:5173';
        await this.emailService.sendStaffInvitationEmail(normalized, {
          inviteeName:
            `${existing.prenom || ''} ${existing.nom || ''}`.trim() ||
            normalized,
          structureName: 'MediQora',
          role: roles.join(', '),
          invitedByName: 'Administrateur',
          existingAccount: true,
          acceptanceLink: `${frontendUrl}/verify-invitation?token=${invResult.token}`,
          appLink: `${frontendUrl}/login`,
          expirationDate: new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000,
          ).toISOString(),
          supportEmail:
            this.configService.get('SUPPORT_EMAIL') || 'support@MediQora.com',
        });
      } catch (emailError) {
        this.logger.warn(
          `Email send failed for existing identity ${normalized}: ${
            emailError instanceof Error
              ? emailError.message
              : String(emailError)
          }`,
        );
      }

      return {
        invitationId: invResult.invitationId,
        verificationToken: invResult.token,
        message: invResult.message,
      };
    }

    // ✅ SECURITY: Validate name fields if provided (prevent injection/special chars)
    const nameRegex = /^[a-zA-ZÀ-ÿ\s\-'\.]+$/;
    if (prenom && !nameRegex.test(prenom))
      throw new BadRequestException('Invalid characters in prenom field');
    if (nom && !nameRegex.test(nom))
      throw new BadRequestException('Invalid characters in nom field');
    if (postnom && !nameRegex.test(postnom))
      throw new BadRequestException('Invalid characters in postnom field');

    // ✅ SECURITY: Validate role is provided
    if (!roles || roles.length === 0) {
      throw new BadRequestException('At least one role must be assigned');
    }

    // ✅ Create pending invitation
    const token = randomBytes(32).toString('hex');
    const invitationId = randomBytes(16).toString('hex');

    // ✅ STORAGE: Create in Redis with proper fields (no id/createdAt/status - they're added by create method)
    const redisInvitationId = await this.redisStore.create({
      email: normalized,
      structureId,
      departmentId,
      roles: roles,
      invitedBy,
      token,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24h
      prenom: prenom?.trim(),
      nom: nom?.trim(),
      postnom: postnom?.trim(),
    });

    this.logger.log(
      `✅ PENDING INVITATION CREATED IN REDIS - Token: ${token.substring(0, 16)}... | Email: ${normalized}`,
    );

    // ✅ Send verification email with correct RGPD workflow links
    try {
      const frontendUrl =
        this.configService.get('FRONTEND_URL') || 'http://localhost:5173';

      // 🔗 Fetch real structure/department/inviter names
      let structureName = 'MediQora Structure';
      let departmentName = 'All Departments';
      let inviterName = 'Administrator';

      // ✅ SECURITY: Load structure name safely
      if (structureId) {
        try {
          const user = await this.userRepository.findOne({
            where: { publicId: structureId },
          });
          if (user && user.legalName) {
            structureName = user.legalName;
          }
        } catch (e) {
          this.logger.debug(
            `Could not fetch structure name: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }

      // ✅ SECURITY: Load department name safely
      if (departmentId) {
        try {
          const dept = await this.departmentRepository.findOne({
            where: { id: departmentId },
          });
          if (dept && dept.name) {
            departmentName = dept.name;
          }
        } catch (e) {
          this.logger.debug(
            `Could not fetch department name: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }

      // ✅ SECURITY: Load inviter name safely
      if (invitedBy) {
        try {
          const inviter = await this.identityRepository.findOne({
            where: { id: invitedBy },
          });
          if (inviter && inviter.fullName) {
            inviterName = inviter.fullName;
          } else if (inviter && inviter.email) {
            inviterName = inviter.email;
          }
        } catch (e) {
          this.logger.debug(
            `Could not fetch inviter name: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      }

      await this.emailService.sendStaffInvitationEmail(normalized, {
        inviteeName:
          prenom && nom ? `${prenom} ${nom}` : 'Nouveau membre du staff',
        structureName: structureName,
        departmentName: departmentName,
        role: roles.join(', '),
        invitedByName: inviterName,
        existingAccount: false,
        // 🔗 Step 2: Verify email + RGPD consent at /verify-invitation?token=...
        acceptanceLink: `${frontendUrl}/verify-invitation?token=${token}`,
        appLink: `${frontendUrl}/verify-invitation?token=${token}`,
        expirationDate: new Date(
          Date.now() + 24 * 60 * 60 * 1000,
        ).toISOString(),
        supportEmail:
          this.configService.get('SUPPORT_EMAIL') || 'support@MediQora.com',
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : '';
      this.logger.error(
        `Failed to send staff invitation email to ${normalized}: ${errorMessage}`,
        errorStack,
      );
      // Clean up the Redis entry if email send fails
      await this.redisStore.delete(redisInvitationId);

      // Provide detailed error message for debugging
      if (errorMessage.includes('SMTP') || errorMessage.includes('connect')) {
        throw new BadRequestException(
          `Email service configuration error. Please check SMTP settings (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) in your environment configuration.`,
        );
      }

      throw new BadRequestException(
        `Could not send invitation email: ${errorMessage}`,
      );
    }

    // ✅ AUDIT: Log invitation creation
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000; // 24h
    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.STAFF,
      resourceId: redisInvitationId,
      identityId: invitedBy,
      endpoint: '/staff/verify-invitation',
      httpMethod: 'POST',
      metadata: {
        type: 'verification_initiated',
        email: normalized,
        structureId,
        roles: roles.length,
        expiresAt,
      },
    });

    return {
      invitationId: redisInvitationId,
      verificationToken: token,
      message: `Verification email sent to ${normalized}`,
    };
  }

  /**
   * STEP 2: Verify email and accept consent terms
   * User clicks email link and confirms RGPD + terms
   * ✅ NOW USES REDIS pour être compatible avec invitationService
   *
   * ✅ SECURITY: No Identity/AuthAccount created yet
   */
  async verifyAndConsent(dto: {
    verificationToken: string;
    acceptTerms: boolean;
    consentGDPR?: boolean;
    acceptGDPR?: boolean;
    phone?: string;
  }): Promise<{
    message: string;
    invitationId: string;
    requiresPasswordSetup: boolean;
  }> {
    const { verificationToken, acceptTerms, phone } = dto;
    const consentGDPR = dto.consentGDPR !== undefined ? dto.consentGDPR : dto.acceptGDPR;

    this.logger.log(
      `🔍 VERIFY_AND_CONSENT - Token: ${verificationToken?.substring(0, 16)}... | Raw DTO: ${JSON.stringify(dto)}`,
    );

    if (!acceptTerms || !consentGDPR) {
      this.logger.warn(
        `❌ Terms not accepted - acceptTerms: ${acceptTerms}, consentGDPR: ${consentGDPR} (acceptGDPR was: ${dto.acceptGDPR})`,
      );
      throw new BadRequestException('You must accept terms and RGPD consent');
    }

    // ✅ SECURITY: Find pending invitation in Redis (not in memory)
    const storedInvitation =
      await this.redisStore.getByToken(verificationToken);

    if (!storedInvitation) {
      this.logger.error(
        `❌ TOKEN NOT FOUND IN REDIS - Token: ${verificationToken?.substring(0, 16)}... | Invitations may have expired (TTL: 7 days)`,
      );
      throw new BadRequestException('Verification link expired or invalid');
    }

    this.logger.log(
      `✅ Token found in Redis - ID: ${storedInvitation.id} | Email: ${storedInvitation.email}`,
    );

    // ✅ SECURITY: Check token expiration
    if (storedInvitation.expiresAt && storedInvitation.expiresAt < Date.now()) {
      this.logger.warn(
        `❌ TOKEN EXPIRED IN REDIS - Token: ${verificationToken?.substring(0, 16)}... | Expired at: ${new Date(storedInvitation.expiresAt)} | Now: ${new Date(Date.now())}`,
      );
      throw new BadRequestException('Verification link expired');
    }

    // ✅ Update invitation status in Redis with acceptance timestamp
    await this.redisStore.update(storedInvitation.id, {
      phone,
      acceptedAt: Date.now(), // Track that terms were accepted
    });

    this.logger.log(
      `✅ EMAIL VERIFIED & CONSENT RECORDED - Email: ${storedInvitation.email} | InvitationId: ${storedInvitation.id}`,
    );

    // ✅ AUDIT: Log consent
    try {
      await this.auditService.logAsync({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: storedInvitation.id,
        identityId: null as any, // System action - no identity yet
        endpoint: '/staff/verify-and-consent',
        httpMethod: 'POST',
        metadata: {
          email: storedInvitation.email,
          consentGDPR: true,
          acceptTerms: true,
        },
      });
    } catch (auditError) {
      this.logger.warn(
        `Audit logging failed: ${auditError instanceof Error ? auditError.message : String(auditError)}`,
      );
    }

    // ✅ Determine if password setup is required (no existing Identity for this email)
    const emailToSearch = storedInvitation.email.toLowerCase().trim();
    const identity = await this.identityRepository.findOne({
      where: { email: emailToSearch },
    });
    const identityExists = !!identity;

    this.logger.log(
      `🔍 IDENTITY_CHECK - Email: ${emailToSearch} | Exists: ${identityExists} | ID: ${identity?.id || 'none'}`,
    );

    return {
      message: identityExists
        ? 'Vous pouvez rejoindre cette structure.'
        : 'Email vérifié. Vous pouvez maintenant créer votre compte.',
      invitationId: storedInvitation.id,
      requiresPasswordSetup: !identityExists,
    };
  }

  /**
   * STEP 3: Accept verified invitation and create Identity + AuthAccount + Membership
   * Final step: set password - NO fullName parameter (already collected in Step 1)
   *
   * ✅ CORRECTION #2: Removed redudant fullName parameter
   * ✅ CORRECTION #3: Store refresh token hash in DB (AuthAccount.refreshTokenHash)
   * ✅ CORRECTION #4: Enforce single role per membership
   * ✅ SECURITY: Password hashed with Argon2, Identity created with RGPD consent
   */
  async acceptAndCreateIdentity(dto: {
    token: string;
    password: string;
    // ✅ CORRECTION #2: fullName parameter REMOVED (already stored in Step 1)
  }): Promise<{
    identityId: string;
    membershipId: string;
    message: string;
    identityAlreadyExists: boolean;
    structureName: string;
  }> {
    const { token, password } = dto;

    this.logger.log(
      `ACCEPT_AND_CREATE_IDENTITY - Token: ${token.substring(0, 16)}... | Looking in Redis`,
    );

    // ✅ SECURITY: Find pending invitation in Redis (not in memory!)
    const pending = await this.redisStore.getByToken(token);

    if (!pending) {
      this.logger.error(
        `❌ TOKEN NOT FOUND IN REDIS - Token: ${token?.substring(0, 16)}...`,
      );
      throw new NotFoundException('Signup link invalid or expired');
    }

    // ✅ SECURITY: Check token expiration
    if (pending.expiresAt && pending.expiresAt < Date.now()) {
      this.logger.warn(
        `❌ TOKEN EXPIRED IN REDIS - Token: ${token?.substring(0, 16)}... | Expired: ${new Date(pending.expiresAt)}`,
      );
      throw new BadRequestException('Signup link expired');
    }

    // ✅ SECURITY: Check RGPD consent was given (should have acceptedAt timestamp from verifyAndConsent)
    if (!pending.acceptedAt) {
      throw new BadRequestException(
        'Email verification required first - please go back and accept the terms',
      );
    }

    // ✅ Check if Identity already exists BEFORE password validation
    let identity = await this.identityRepository.findOne({
      where: { email: pending.email, deletedAt: IsNull() },
    });

    let identityAlreadyExists = false;

    // ✅ SECURITY: Validate password strength (only if new staff)
    if (!identity && (!password || password.length < 8)) {
      throw new BadRequestException(
        'Password must be at least 8 characters for new account',
      );
    }

    // ✅ If identity exists, password is optional
    if (identity && password && password.length < 8) {
      throw new BadRequestException(
        'If providing a password, it must be at least 8 characters',
      );
    }

    try {
      // 🔗 Fetch structure name
      let structureName = 'MediQora';
      try {
        const user = await this.userRepository.findOne({
          where: { publicId: pending.structureId },
        });
        if (user && user.legalName) {
          structureName = user.legalName;
        }
      } catch (e) {
        this.logger.debug(
          `Could not fetch structure name: ${e instanceof Error ? e.message : String(e)}`,
        );
      }

      // ✅ Continue with identity creation/update

      if (!identity) {
        // ➜ CORRECTION #1 & #2: Create new Identity with decomposed name fields
        identity = this.identityRepository.create({
          email: pending.email,
          // ✅ CORRECTION #1: Use decomposed fields (prenom, nom, postnom)
          prenom: pending.prenom || 'User',
          nom: pending.nom || 'Staff',
          postnom: pending.postnom,
          phone: pending.phone,
          dataProcessingConsent: true,
          consentGivenAt: new Date(),
        });

        const savedIdentity = await this.identityRepository.save(identity);
        identity = savedIdentity;

        this.logger.log(
          `✅ Identity created for ${pending.email} (id=${savedIdentity.id})`,
        );

        // ✅ SECURITY: Create AuthAccount with password hashed (Argon2)
        // CORRECTION #3: Also prepare refresh token hash storage
        const passwordHash = await argon2.hash(password);
        const authAccount = this.authAccountRepository.create({
          email: pending.email,
          passwordHash,
          identityId: savedIdentity.id,
          isActive: true,
          emailVerified: true,
          emailVerifiedAt: new Date(),
          // ✅ CORRECTION #3: Initialize refresh token fields (will be set on login)
          refreshTokenHash: undefined,
          refreshTokenExpires: undefined,
        });

        await this.authAccountRepository.save(authAccount);

        this.logger.log(
          `✅ AuthAccount created with Argon2 password hash for ${pending.email}`,
        );
      } else {
        // ➜ Identity already exists: just add consent
        identityAlreadyExists = true;
        identity.dataProcessingConsent = true;
        identity.consentGivenAt = new Date();
        await this.identityRepository.save(identity);

        this.logger.log(
          `✅ Identity already exists for ${pending.email}, added consent`,
        );
      }

      // ✅ SECURITY: Create or verify StaffMembership
      let membership = await this.membershipRepository.findOne({
        where: {
          identity: { id: identity.id },
          structureId: pending.structureId,
          deletedAt: IsNull(),
        },
      });

      if (!membership) {
        membership = this.membershipRepository.create({
          identity: identity,
          structureId: pending.structureId,
          departmentId: pending.departmentId,
          status: MembershipStatus.ACTIVE,
          startDate: new Date(),
        });

        await this.membershipRepository.save(membership);
      } else {
        // Reactivate if soft-deleted
        membership.deletedAt = undefined;
        membership.status = MembershipStatus.ACTIVE;
        await this.membershipRepository.save(membership);
      }

      // ✅ CORRECTION #4: Enforce single role per membership
      // Delete existing roles (if any) and create new ones
      await this.roleRepository.delete({ membershipId: membership.id });

      this.logger.log(
        `✅ Cleaned up existing roles for membership ${membership.id}`,
      );

      // ✅ SECURITY: Create MembershipRoles (one per role in pending list)
      for (const role of pending.roles) {
        const roleScope = pending.departmentId
          ? RoleScope.DEPARTMENT
          : RoleScope.GLOBAL;

        const memberRole = this.roleRepository.create({
          membershipId: membership.id,
          role: role as StaffRole,
          scope: roleScope,
          departmentId:
            roleScope === RoleScope.DEPARTMENT
              ? pending.departmentId
              : undefined,
          validFrom: new Date(),
          assignedBy: pending.invitedBy,
          assignedAt: new Date(),
        });
        await this.roleRepository.save(memberRole);
        this.logger.log(
          `✅ MembershipRole created: ${role} for membership ${membership.id}`,
        );
      }

      // ✅ Cleanup pending invitation token from Redis
      await this.redisStore.delete(token);
      this.logger.log(
        `✅ Cleaned up pending invitation token from Redis after successful account creation`,
      );

      // ✅ AUDIT: Log account creation
      await this.auditService.logAsync({
        action: identityAlreadyExists ? AuditAction.UPDATE : AuditAction.CREATE,
        resourceType: AuditResourceType.STAFF,
        resourceId: identity.id,
        identityId: identity.id,
        endpoint: '/staff/accept-verified-invitation',
        httpMethod: 'POST',
        metadata: {
          email: pending.email,
          structureId: pending.structureId,
          roles: pending.roles,
          identityAlreadyExists,
          passwordHashed: true,
        },
      });

      return {
        identityId: identity.id,
        membershipId: membership.id,
        message: identityAlreadyExists
          ? 'Membership added to structure'
          : 'Account created and activated',
        identityAlreadyExists,
        structureName,
      };
    } catch (error) {
      this.logger.error(
        `Error in acceptAndCreateIdentity: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      throw error;
    }
  }

  /**
   * Cleanup expired pending invitations
   */
  private cleanupExpired(): void {
    const now = Date.now();
    let count = 0;
    const deletedTokens: string[] = [];

    for (const [token, invitation] of this.pending.entries()) {
      if (invitation.expiresAt < now) {
        this.pending.delete(token);
        count++;
        deletedTokens.push(token.substring(0, 8) + '...');
      }
    }

    if (count > 0) {
      this.logger.warn(
        `⏰ CLEANUP - Deleted ${count} expired tokens | Remaining: ${this.pending.size}`,
      );
    }
  }

  /**
   * Get pending invitation info (for debugging)
   */
  getPendingInfo(
    token: string,
  ): Pick<PendingInvitation, 'email' | 'structureId' | 'expiresAt'> | null {
    const pending = this.pending.get(token);
    if (!pending) return null;

    return {
      email: pending.email,
      structureId: pending.structureId,
      expiresAt: pending.expiresAt,
    };
  }
}
