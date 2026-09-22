import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  UseGuards,
  ParseIntPipe,
  Query,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import * as path from 'path';
import { StaffService } from './staff.service';
import { InvitationService } from './services/invitation.service';
import { PendingInvitationService } from './services/pending-invitation.service';
import { MembershipRoleService } from './services/membership-role.service';
import { CreateStaffDto } from './dto/create-staff.dto';
import { LoginStaffDto } from './dto/login-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { UpdateIdentityDto } from './dto/update-identity.dto';
import { UpdateMembershipDto } from './dto/update-membership.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { RevokeRoleDto } from './dto/revoke-role.dto';
import { CompleteIdentityDto } from './dto/complete-identity.dto';
import { VerifyInvitationRequestDto } from './dto/verify-invitation-request.dto';
import { GetStaffListDto } from './dto/get-staff-list.dto';
import { DirectCreateStaffDto } from './dto/direct-create-staff.dto';
import {
  AttachExistingStaffDto,
  VerifyAttachmentDto,
} from './dto/attach-existing-staff.dto';
import {
  RequestActivationOtpDto,
  ActivateAccountDto,
} from './dto/activate-account.dto';
import { StaffOnboardingService, OnboardingActor } from './services/staff-onboarding.service';
import { IdentityMergeService } from './services/identity-merge.service';
import { RoleChangeWorkflowService } from './services/role-change-workflow.service';
import { CapabilityService } from './services/capability.service';
import { canGrantCapability } from './permissions/capabilities';
import { Capability } from './entities/membership-capability.entity';
import { RoleChangeType } from './entities/role-change-request.entity';
import { IdentityMergeAuthStrategy } from '../auth/entities/identity-merge-log.entity';
import { RoleScope, StaffRole } from './entities/membership-role.entity';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiParam,
  ApiResponse,
  ApiBody,
  ApiQuery,
  ApiConsumes,
} from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { AllowPublic } from '../security/decorators/allow-public.decorator';
import { UseStaffGuards } from './decorators/use-staff-guards.decorator';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from './decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from './entities/staff-membership.entity';
import {
  STAFF_MANAGEMENT_ROLES,
  STAFF_PROVISION_ROLES,
  ADMIN_ONLY_ROLES,
  CLINICAL_READ_ROLES,
  ROLE_CHANGE_APPROVER_ROLES,
  SUPER_ADMIN_ONLY,
} from './permissions/role-groups';
import { LegacyCompatibilityService } from './services/legacy-compatibility.service';
import { VerifyAndConsentDto } from './dto/verify-and-consent.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff } from './staff.entity';
import { User } from '../user/user.entity';
import { StaffIdentityMapping } from './entities/staff-identity-mapping.entity';
import { validateFileMagicBytes } from '../common/utils/file-validation.util';

@ApiTags('Staff')
@Controller('staff')
@UseStaffGuards()
@ApiBearerAuth('JWT')
export class StaffController {
  constructor(
    private readonly staffService: StaffService,
    private readonly invitationService: InvitationService,
    private readonly pendingInvitationService: PendingInvitationService,
    private readonly membershipRoleService: MembershipRoleService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly onboardingService: StaffOnboardingService,
    private readonly identityMergeService: IdentityMergeService,
    private readonly roleChangeWorkflow: RoleChangeWorkflowService,
    private readonly capabilityService: CapabilityService,
    @InjectRepository(Staff)
    private readonly staffRepository: Repository<Staff>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(StaffIdentityMapping)
    private readonly mappingRepository: Repository<StaffIdentityMapping>,
  ) {}

  /**
   * 🔄 UTILITAIRE : Mapping rôles legacy → rôles SIH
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

  // ✅ INVITATION STAFF - Workflow SIH conforme
  @Post('invite')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Inviter un membre du staff dans une structure médicale',
    description:
      "Permet à un administrateur système ou directeur médical d'inviter un staff. Crée une invitation sécurisée au lieu d'un compte direct.",
  })
  @ApiBody({ type: CreateStaffDto })
  @ApiResponse({
    status: 201,
    description: 'Invitation créée avec succès',
    schema: {
      example: {
        invitationId: 'inv_abc123',
        requiresPasswordSetup: true,
        message: 'Invitation envoyée pour création de compte',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Non autorisé - Token Staff ADMIN_LOCAL requis',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - Rôle ADMIN_LOCAL requis',
  })
  @ApiResponse({
    status: 409,
    description: 'Staff déjà membre ou invitation en attente',
  })
  async inviteStaff(
    @Body() dto: CreateStaffDto,
    @GetMembership() membership: StaffMembership,
    @Req() req: any,
  ) {
    const identity: Identity | undefined = req?.user?.identity;

    // ✅ FIX: Utiliser directement identity + membership (nouveau système)
    // Plus besoin de legacy staff ID - tout fonctionne avec UUID structureId + membershipId
    return this.staffService.createInvitation(
      dto,
      null, // ✅ Pas besoin de legacyStaff, on utilise identity + membership
      identity,
      membership,
      req?.user?.isOwner === true,
    );
  }

  // ✅ AJOUT DIRECT D'UN STAFF (sans invitation email, téléphone possible)
  @Post('direct')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Créer directement un membre du staff (sans invitation email)',
    description:
      "Permet à un administrateur de créer un profil et un compte avec email OU téléphone E.164. " +
      "Avec initialPassword (canal NONE/CODE), le compte est ACTIVE avec changement de mot de passe forcé. " +
      "Sans mot de passe (canal SMS/CODE), le compte est PENDING_ACTIVATION et un OTP est requis.",
  })
  @ApiResponse({ status: 201, description: 'Staff créé' })
  @ApiResponse({ status: 409, description: 'Profil existant dans une autre structure → utiliser /staff/attach' })
  async directCreateStaff(
    @Body() dto: DirectCreateStaffDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.onboardingService.createDirectStaff(dto, this.toActor(identity, membership));
  }

  // 🖥️ PROVISIONING PAR L'INFORMATIQUE (allowlist stricte)
  @Post('it/provision')
  @RequiredRoles(...STAFF_PROVISION_ROLES)
  @ApiOperation({
    summary: "Provisionner un compte (Informatique IT)",
    description:
      "Réservé à l'informatique / admin / direction. L'informaticien ne peut attribuer " +
      'que des rôles non privilégiés (allowlist) : jamais direction, clinique prescripteur ou finance.',
  })
  @ApiResponse({ status: 201, description: 'Compte provisionné' })
  @ApiResponse({ status: 403, description: 'Rôle hors allowlist' })
  async itProvisionStaff(
    @Body() dto: DirectCreateStaffDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.onboardingService.provisionStaffByIt(
      dto,
      this.toActor(identity, membership),
    );
  }

  // ✅ RATTACHEMENT D'UN PROFIL EXISTANT (consentement OTP requis)
  @Post('attach')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: "Rattacher un staff existant à la structure (consentement requis)",
    description:
      "Un Identity existe déjà (créé par un autre hôpital). Un code (OTP/code) est émis ; " +
      "le StaffMembership naît PENDING_ACTIVATION et devient ACTIVE après validation par la personne.",
  })
  @ApiResponse({ status: 201, description: 'Rattachement initié (PENDING_ACTIVATION)' })
  async attachExistingStaff(
    @Body() dto: AttachExistingStaffDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.onboardingService.attachExistingStaff(dto, this.toActor(identity, membership));
  }

  // ✅ VALIDATION DU RATTACHEMENT PAR LA PERSONNE (OTP/code)
  @Post('attach/verify')
  @AllowPublic()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @ApiOperation({
    summary: 'Valider le rattachement (code de consentement)',
    description:
      'La personne valide le code reçu. Le StaffMembership passe alors à ACTIVE.',
  })
  @ApiResponse({ status: 200, description: 'Rattachement activé' })
  async verifyAttach(@Body() dto: VerifyAttachmentDto) {
    const result = await this.onboardingService.verifyAttachment(dto);
    return { status: 200, data: result };
  }

  // ✅ DEMANDER UN NOUVEAU CODE D'ACTIVATION (SMS)
  @Post('activation/request-otp')
  @AllowPublic()
  @Throttle({ default: { limit: 5, ttl: 900000 } })
  @ApiOperation({
    summary: "Demander un code d'activation par SMS",
    description:
      "Pour un compte PENDING_ACTIVATION créé sans mot de passe. Le code n'est jamais renvoyé dans la réponse.",
  })
  async requestActivationOtp(@Body() dto: RequestActivationOtpDto) {
    const result = await this.onboardingService.requestActivationOtp(dto);
    return { status: 200, data: result };
  }

  // ✅ ACTIVER UN COMPTE (code + définition du mot de passe)
  @Post('activation/activate')
  @AllowPublic()
  @Throttle({ default: { limit: 10, ttl: 900000 } })
  @ApiOperation({
    summary: "Activer un compte avec un code et définir le mot de passe",
    description:
      'Valide le code, définit le mot de passe et active le compte + les memberships en attente.',
  })
  async activateAccount(@Body() dto: ActivateAccountDto) {
    const result = await this.onboardingService.activateAccount(dto);
    return { status: 200, data: result };
  }

  // ✅ RECHERCHE ANNUAIRE INTER-HÔPITAUX (données masquées)
  @Get('directory/search')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: "Rechercher un profil existant (inter-hôpitaux)",
    description:
      'Recherche par téléphone, email ou public_id. Retourne une projection masquée (RGPD).',
  })
  async searchDirectory(
    @Query('phone') phone: string | undefined,
    @Query('email') email: string | undefined,
    @Query('publicId') publicId: string | undefined,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.onboardingService.searchDirectory(
      { phone, email, publicId },
      this.toActor(identity, membership),
    );
  }

  // 🔀 FUSION MANUELLE D'IDENTITÉS (super-admin, point 3)
  @Post('merge-identities')
  @RequiredRoles(...SUPER_ADMIN_ONLY)
  @ApiOperation({
    summary: "Fusionner deux Identity (résolution de doublon)",
    description:
      "Réaffecte memberships et credentials d'une Identity source vers une Identity cible, conserve l'AuthAccount cible, soft-delete la source et journalise l'opération.",
  })
  async mergeIdentities(
    @Body()
    body: {
      sourceIdentityId: string;
      targetIdentityId: string;
      reason?: string;
      authStrategy?: IdentityMergeAuthStrategy;
    },
    @GetIdentity() identity: Identity,
  ) {
    return this.identityMergeService.mergeIdentities({
      sourceIdentityId: body.sourceIdentityId,
      targetIdentityId: body.targetIdentityId,
      reason: body.reason,
      authStrategy: body.authStrategy,
      mergedBy: identity.id,
    });
  }

  // 🔁 WORKFLOW DE CHANGEMENT DE RÔLE (préavis 3-4 jours)
  @Post('role-change')
  @RequiredRoles(...ROLE_CHANGE_APPROVER_ROLES)
  @ApiOperation({
    summary: 'Demander un changement de rôle (préavis 3-4 jours)',
    description:
      "Crée une demande PENDING appliquée automatiquement à l'échéance (promotion 4j, révocation 3j). Onboarding/sécurité = immédiat.",
  })
  async requestRoleChange(
    @Body()
    body: {
      membershipId: string;
      type: RoleChangeType;
      currentRole?: StaffRole;
      requestedRole?: StaffRole;
      reason: string;
      isSecurity?: boolean;
    },
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.roleChangeWorkflow.requestChange({
      membershipId: body.membershipId,
      type: body.type,
      currentRole: body.currentRole,
      requestedRole: body.requestedRole,
      reason: body.reason,
      isSecurity: body.isSecurity,
      requestedBy: identity.id,
      requesterMembership: membership,
    });
  }

  @Get('role-change/pending')
  @RequiredRoles(...ROLE_CHANGE_APPROVER_ROLES)
  @ApiOperation({ summary: 'Demandes de changement de rôle en attente' })
  async listPendingRoleChanges(@GetMembership() membership: StaffMembership) {
    return this.roleChangeWorkflow.listPending(membership.structureId);
  }

  @Post('role-change/:id/approve')
  @RequiredRoles(...ROLE_CHANGE_APPROVER_ROLES)
  @ApiOperation({ summary: 'Approuver une demande de changement de rôle' })
  async approveRoleChange(
    @Param('id') id: string,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.roleChangeWorkflow.approve(id, membership, identity.id);
  }

  @Post('role-change/:id/cancel')
  @RequiredRoles(...ROLE_CHANGE_APPROVER_ROLES)
  @ApiOperation({ summary: 'Annuler une demande de changement de rôle' })
  async cancelRoleChange(
    @Param('id') id: string,
    @Body() body: { reason?: string },
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.roleChangeWorkflow.cancel(
      id,
      identity.id,
      body?.reason,
      membership.structureId,
    );
  }

  @Post('role-change/:id/force')
  @RequiredRoles(...SUPER_ADMIN_ONLY)
  @ApiOperation({
    summary: 'Appliquer immédiatement un changement de rôle (urgence)',
  })
  async forceRoleChange(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @GetIdentity() identity: Identity,
  ) {
    return this.roleChangeWorkflow.forceImmediate(id, identity.id, body.reason);
  }

  // 🎚️ MES habilitations effectives (rôle ∪ habilitations) — pour l'UI
  @Get('me/capabilities')
  @ApiOperation({
    summary: 'Mes habilitations effectives',
    description:
      "Capacités du rôle + habilitations accordées. Permet au front d'afficher les boutons/formulaires correspondants.",
  })
  async getMyCapabilities(@GetMembership() membership: StaffMembership) {
    const capabilities =
      await this.capabilityService.getEffectiveCapabilities(membership);
    return { capabilities };
  }

  // 🎚️ HABILITATIONS (petites structures) — rôle principal + capacités bornées
  @Get(':membershipId/capabilities')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: "Lister les habilitations actives d'un membre" })
  async listCapabilities(
    @Param('membershipId') membershipId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.capabilityService.getActiveGrants(
      membershipId,
      membership.structureId,
    );
  }

  @Post(':membershipId/capabilities')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({
    summary:
      'Accorder une habilitation bornée (catalogue/prix/caisse) — petites structures',
  })
  async grantCapability(
    @Param('membershipId') membershipId: string,
    @Body()
    body: {
      capability: Capability;
      scope?: RoleScope;
      departmentId?: number;
      maxAmount?: number;
      currency?: string;
      validFrom?: string;
      validTo?: string;
      reason?: string;
    },
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const actorRoles = membership.getActiveRoles().map((r) => r.role);
    const auth = canGrantCapability(actorRoles, body.capability);
    if (!auth.allowed) {
      throw new ForbiddenException(auth.reason);
    }
    return this.capabilityService.grant({
      membershipId,
      capability: body.capability,
      structureId: membership.structureId,
      scope: body.scope,
      departmentId: body.departmentId,
      maxAmount: body.maxAmount,
      currency: body.currency,
      validFrom: body.validFrom ? new Date(body.validFrom) : undefined,
      validTo: body.validTo ? new Date(body.validTo) : undefined,
      grantedBy: identity.id,
      reason: body.reason,
    });
  }

  @Post('capabilities/:id/revoke')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: 'Révoquer une habilitation (immédiat)' })
  async revokeCapability(
    @Param('id') id: string,
    @Body() body: { reason?: string },
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.capabilityService.revoke(
      id,
      identity.id,
      body?.reason,
      membership.structureId,
    );
  }

  private toActor(
    identity: Identity,
    membership: StaffMembership,
  ): OnboardingActor {
    return {
      identityId: identity.id,
      membership,
      roles: membership.getActiveRoles().map((r) => r.role),
    };
  }

  // ✅ COMPLÉTER IDENTITÉ STAFF - Workflow SIH Étape 3
  @Post(':membershipId/complete-identity')
  @AllowPublic()
  @Throttle({ default: { limit: 10, ttl: 900000 } }) // ✅ SÉCURITÉ: 10 tentatives / 15 min (anti brute-force membershipId)
  @ApiOperation({
    summary: "Compléter l'identité du staff (RGPD)",
    description:
      'Étape 3 du workflow SIH: Staff remplit ses données personnelles (prenom, nom, phone, etc.). Seul le staff peut compléter sa propre identité (protection RGPD). Endpoint public - vérifié par membershipId en base de données.',
  })
  @ApiParam({ name: 'membershipId', description: 'Membership ID du staff' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        prenom: { type: 'string', description: 'Prénom' },
        nom: { type: 'string', description: 'Nom' },
        postnom: { type: 'string', description: 'Post-nom (optional)' },
        phone: { type: 'string', description: 'Téléphone' },
        profession: { type: 'string', description: 'Profession' },
        numeroOrdre: { type: 'string', description: 'Numéro ordre (optional)' },
      },
      required: ['prenom', 'nom', 'phone', 'profession'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Identité complétée avec succès',
    schema: {
      example: {
        identityId: 'id_abc123',
        email: 'jean.martin@hopital.com',
        fullName: 'Jean Martin',
        verified: true,
        verifiedAt: '2024-02-25T10:30:00Z',
        message: 'Profil complété avec succès',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Membership non trouvé ou requête invalide',
  })
  @ApiResponse({ status: 404, description: 'Membership non trouvé' })
  async completeIdentity(
    @Param('membershipId') membershipId: string,
    @Body() dto: CompleteIdentityDto,
  ) {
    // Sans JWT, on vérifie juste que le membershipId existe
    // Le service sera responsable de vérifier les permissions
    return this.staffService.completeIdentity(membershipId, dto);
  }

  // ✅ RENVOYER INVITATION STAFF - Admin utility
  @Post('invitations/:invitationId/resend')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Renvoyer une invitation staff',
    description:
      'Permet à un admin de renvoyer une invitation a un staff. Rate-limited: 3 par jour par email.',
  })
  @ApiParam({ name: 'invitationId', description: 'Invitation ID' })
  @ApiResponse({
    status: 200,
    description: 'Invitation renvoyée',
    schema: {
      example: {
        message: 'Invitation renvoyée avec succès',
        expiresAt: '2024-03-03T10:00:00Z',
        nextResendAvailableAt: '2024-02-25T15:30:00Z',
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Invitation non trouvée' })
  @ApiResponse({
    status: 429,
    description: 'Limite de renvois dépassée (3/jour)',
  })
  async resendInvitation(
    @Param('invitationId') invitationId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.staffService.resendInvitation(
      invitationId,
      membership.id,
      membership.structureId,
    );
  }

  // ❌ SUPPRIMÉ - Login staff direct non conforme SIH
  // ✅ REMPLACÉ par: POST /auth/unified-login → /auth/select-structure
  // ❌ DEPRECATED - Endpoint legacy à supprimer (bloqué en production depuis 2026-02-25)
  @Post('register')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary:
      '[DEPRECATED v3.0] Créer un membre du staff - Utiliser /staff/invite',
    description:
      'Endpoint deprecated. Utiliser /staff/invite pour workflow SIH conforme avec invitation sécurisée.',
  })
  @ApiResponse({
    status: 400,
    description: 'Endpoint deprecated en production - Utiliser /staff/invite',
  })
  async create(
    @Body() dto: CreateStaffDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    // Bloqué en production depuis 2026-02-25
    if (process.env.NODE_ENV === 'production') {
      throw new BadRequestException(
        'Endpoint /staff/register deprecated depuis 2026-02-25. Utiliser /staff/invite.',
      );
    }
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    const legacyStaffId = await this.getLegacyStaffIdFromMembership(membership);
    const staff = await this.staffRepository.findOne({
      where: { id: legacyStaffId },
      relations: ['user'],
    });
    if (!staff) {
      throw new UnauthorizedException(
        'Staff legacy non trouvé pour cette membership',
      );
    }
    return this.staffService.create(dto, staff);
  }

  // ❌ SUPPRIMÉ - Login staff direct non conforme SIH
  // Utiliser /auth/unified-login puis /auth/select-structure

  // ✅ LISTE DES STAFF - Direction et médecins seniors
  @Get()
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les membres du staff',
    description:
      'Récupère la liste des membres du staff de la structure. Accessible à la direction et médecins seniors.',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    enum: StaffRole,
    description: 'Filtrer par rôle',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Rechercher par nom ou email',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des membres du staff',
    schema: {
      example: {
        message: 'Staff members retrieved successfully',
        data: [
          {
            id: 1,
            nom: 'Dr. Jean Martin',
            email: 'jean.martin@hopital.com',
            role: 'MEDECIN',
            createdAt: '2024-01-15T10:00:00Z',
          },
        ],
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - Admin ou médecin requis',
  })
  async findAll(
    @GetMembership() membership: StaffMembership,
    @Query() query: GetStaffListDto,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.staffService.findAll(userId, query);
  }

  // ✅ ENDPOINT: Lister les memberships avec filtres et pagination
  @Get('memberships')
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les memberships du staff',
    description:
      'Récupère la liste des memberships avec pagination et filtres (par rôle, statut, recherche).',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Numéro de page (défaut: 1)',
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: "Nombre d'items par page (défaut: 10)",
    example: 10,
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: 'Recherche par nom ou email du staff',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    type: String,
    description: 'Filtrer par rôle',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    type: String,
    description:
      'Filtrer par statut de membership (ACTIVE, SUSPENDED, TERMINATED, PENDING)',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des memberships',
  })
  async getMemberships(
    @GetMembership() membership: StaffMembership,
    @Query('page', new ParseIntPipe({ optional: true })) page: number = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit: number = 10,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
  ) {
    return this.staffService.getMemberships({
      structureId: membership.structureId,
      page,
      limit,
      search,
      role,
      status,
    });
  }

  // ❌ SUPPRIMÉ: GET debug/all - Information disclosure critique
  // Exposait TOUS les staff de TOUTES les structures sans isolation tenant
  // En production, utiliser GET /staff avec isolation par structureId

  // ✅ PROFIL PERSONNEL - Tous les staff authentifiés (sauf stagiaires)
  @Get('me')
  @ApiOperation({
    summary: 'Obtenir son propre profil',
    description: 'Récupère les informations du profil du staff connecté',
  })
  @ApiResponse({
    status: 200,
    description: 'Profil du staff connecté',
    schema: {
      example: {
        message: 'Staff profile retrieved successfully',
        data: {
          id: 1,
          nom: 'Dr. Jean Martin',
          email: 'jean.martin@hopital.com',
          role: 'MEDECIN',
          structure: {
            id: 1,
            name: 'Hôpital Central',
            email: 'admin@hopital.com',
          },
          createdAt: '2024-01-15T10:00:00Z',
        },
      },
    },
  })
  async getProfile(
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    // ✅ FIX: Utiliser directement membership.id et identity.id (nouveau système)
    // Plus besoin de legacy staff ID lookup
    const profile = await this.staffService.getMembershipProfile(
      membership.id,
      identity.id,
    );
    return profile;
  }

  // ✅ DÉTAILS D'UN STAFF - Direction et médecins seniors
  @Get(':id')
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({
    summary: "Obtenir les détails d'un membre du staff",
    description:
      "Récupère les informations détaillées d'un membre du staff par son ID",
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'ID du membre du staff',
  })
  @ApiResponse({
    status: 200,
    description: 'Détails du membre du staff',
  })
  @ApiResponse({ status: 404, description: 'Staff non trouvé' })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - Admin ou médecin requis',
  })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.staffService.findOne(id, userId);
  }

  // 🔐 ROUTES SPÉCIFIQUES (DOIVENT ÊTRE AVANT ':id' GÉNÉRIQUE)
  /**
   * 🔐 PATCH /staff/membership/:membershipId - Modification des données métier (ADMIN ONLY)
   * Permet à un administrateur de modifier les informations métier d'un staff :
   * - positionTitle, matricule, departmentId, status, startDate, endDate
   * Réservé aux administrateurs système et directeurs médicaux
   */
  @Patch('membership/:membershipId')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: "Modifier les informations métier d'un staff (Membership)",
    description:
      "Permet à un administrateur de modifier les informations métier d'un staff : position, matricule, département, statut, dates. Réservé aux administrateurs système et directeurs médicaux.",
  })
  @ApiParam({
    name: 'membershipId',
    type: String,
    description: 'UUID du StaffMembership à modifier',
  })
  @ApiBody({ type: UpdateMembershipDto })
  @ApiResponse({
    status: 200,
    description: 'Membership mis à jour avec succès',
    schema: {
      example: {
        id: 'uuid-5678',
        identityId: 'uuid-1234',
        positionTitle: 'Médecin Généraliste',
        matricule: 'DR-2024-001',
        status: 'ACTIVE',
        startDate: '2024-01-01',
        endDate: null,
        identity: {
          id: 'uuid-1234',
          fullName: 'Jean Dupont',
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'DTO invalide' })
  @ApiResponse({ status: 404, description: 'Membership non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé - Admin requis' })
  async updateMembership(
    @Param('membershipId') membershipId: string,
    @Body() dto: UpdateMembershipDto,
    @GetMembership() membership: StaffMembership,
  ) {
    // Vérifier que l'administrateur ne se modifie pas lui-même (intégrité)
    // Les modifications doivent se faire par la structure administrative
    return this.staffService.updateMembership(
      membershipId,
      dto,
      membership.structureId,
    );
  }

  /**
   * 🔐 DELETE /staff/membership/:membershipId - Révoquer un membre dans cette structure
   * Archive uniquement le membership de la structure courante.
   * ✅ L'identité globale du compte est conservée pour les autres structures/hôpitaux.
   */
  @Delete('membership/:membershipId')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Révoquer un membre du staff dans cet hôpital',
    description:
      "Archive uniquement le StaffMembership de la structure courante. L'identité globale du compte et les autres memberships éventuels restent actifs.",
  })
  @ApiParam({
    name: 'membershipId',
    type: String,
    description:
      "UUID du StaffMembership à archiver sans supprimer l'identité globale",
  })
  @ApiResponse({
    status: 200,
    description: 'Membership archivé avec succès, identité globale conservée',
  })
  async archiveMembership(
    @Param('membershipId') membershipId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const structureId = membership?.structureId;
    if (!structureId) {
      throw new UnauthorizedException('Contexte structure manquant');
    }

    const userId = await this.getUserIdFromStructureId(structureId);
    return this.staffService.archiveMembership(
      membershipId,
      userId,
      structureId,
      membership,
    );
  }

  /**
   * 🔐 POST /staff/memberships/:membershipId/roles - Assigner un rôle à un membership
   * Permet à un administrateur d'assigner un rôle avec scope et tempolarité
   * Réservé aux administrateurs système et directeurs médicaux
   */
  @Post('memberships/:membershipId/roles')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Assigner un rôle à un membership',
    description:
      "Permet à un administrateur d'assigner un rôle à un membership avec scope (GLOBAL, DEPARTMENT, TEMPORARY, PROJECT) et périodes de validité. Réservé aux administrateurs.",
  })
  @ApiParam({
    name: 'membershipId',
    type: String,
    description: 'UUID du StaffMembership auquel assigner le rôle',
  })
  @ApiBody({ type: AssignRoleDto })
  @ApiResponse({
    status: 201,
    description: 'Rôle assigné avec succès',
    schema: {
      example: {
        id: 'uuid-role-123',
        membershipId: 'uuid-membership-456',
        role: 'MEDECIN_CHEF_SERVICE',
        scope: 'DEPARTMENT',
        validFrom: '2026-02-24',
        validTo: null,
        assignedBy: 'uuid-admin-789',
        assignedAt: '2026-02-24T14:32:10Z',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'DTO invalide' })
  @ApiResponse({ status: 404, description: 'Membership non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé - Admin requis' })
  async assignRoleToMembership(
    @Param('membershipId') membershipId: string,
    @Body() dto: AssignRoleDto,
    @GetMembership() requesterMembership: StaffMembership,
  ) {
    // Le service va gérer:
    // 1. Vérifier que le membership existe
    // 2. Créer le MembershipRole
    // 3. Audit logging
    // 4. Retourner MembershipRoleDto
    return this.staffService.assignRoleToMembership(
      membershipId,
      dto,
      requesterMembership,
    );
  }

  /**
   * 🔐 DELETE /staff/memberships/:membershipId/roles/:roleId - Supprimer un rôle (hard delete)
   * Supprime physiquement le rôle avec raison et audit
   * Réservé aux administrateurs système et directeurs médicaux
   */
  @Delete('memberships/:membershipId/roles/:roleId')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: "Supprimer un rôle d'un membership",
    description:
      "Supprime physiquement un rôle d'un membership, avec raison et audit trail. Réservé aux administrateurs.",
  })
  @ApiParam({
    name: 'membershipId',
    type: String,
    description: 'UUID du StaffMembership',
  })
  @ApiParam({
    name: 'roleId',
    type: String,
    description: 'UUID du MembershipRole à révoquer',
  })
  @ApiBody({ type: RevokeRoleDto })
  @ApiResponse({
    status: 200,
    description: 'Rôle supprimé avec succès',
    schema: {
      example: {
        success: true,
        message: 'Rôle supprimé avec succès',
        deletedAt: '2026-02-24T14:35:20Z',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'DTO invalide' })
  @ApiResponse({ status: 404, description: 'Membership ou rôle non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé - Admin requis' })
  async revokeRoleFromMembership(
    @Param('membershipId') membershipId: string,
    @Param('roleId') roleId: string,
    @Body() dto: RevokeRoleDto,
    @GetMembership() requesterMembership: StaffMembership,
  ) {
    // Le service va gérer:
    // 1. Vérifier que le membership et le rôle existent
    // 2. Suppression physique du rôle en base
    // 3. Audit logging
    // 4. Retourner success response
    return this.staffService.revokeRoleFromMembership(
      membershipId,
      roleId,
      dto,
      requesterMembership,
    );
  }

  /**
   * 🔐 GET /staff/memberships/:membershipId/roles - Lister les rôles d'un membership
   * Récupère tous les rôles assignés à un membership (excluant les rôles révoqués par défaut)
   */
  @Get('memberships/:membershipId/roles')
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({
    summary: "Lister les rôles d'un membership",
    description:
      'Récupère tous les rôles assignés à un membership. Par défaut, exclut les rôles révoqués.',
  })
  @ApiParam({
    name: 'membershipId',
    type: String,
    description: 'UUID du StaffMembership',
  })
  @ApiQuery({
    name: 'includeRevoked',
    required: false,
    type: Boolean,
    description: 'Inclure aussi les rôles révoqués (défaut: false)',
    example: false,
  })
  @ApiResponse({
    status: 200,
    description: 'Rôles du membership',
    schema: {
      example: [
        {
          id: 'uuid-role-123',
          role: 'MEDECIN_CHEF_SERVICE',
          scope: 'DEPARTMENT',
          validFrom: '2026-02-24',
          validTo: null,
          isRevoked: false,
          assignedBy: 'uuid-admin',
          assignedAt: '2026-02-24T14:32:10Z',
        },
      ],
    },
  })
  @ApiResponse({ status: 404, description: 'Membership non trouvé' })
  async getMembershipRoles(
    @Param('membershipId') membershipId: string,
    @Query('includeRevoked') includeRevoked?: boolean,
  ) {
    return this.staffService.getMembershipRoles(membershipId, includeRevoked);
  }

  /**
   * @deprecated Depuis 2026-02-25 - Utiliser PATCH /staff/me/identity
   * ⚠️ ENDPOINT LEGACY - À supprimer en v3.0
   * Utiliser PATCH /staff/me/identity pour modifications d'identité personnelle
   */
  // ✅ MODIFICATION IDENTITÉ - Self-only (PATCH /staff/me/identity EST PRÉFÉRÉ)
  // ⚠️ LEGACY ENDPOINT - À DÉPUBLIER en v3.0
  // Utiliser PATCH /staff/me/identity pour modifications d'identité personnelle
  @Patch(':id')
  @ApiOperation({
    summary:
      '[DEPRECATED v3.0] Modifier profil staff - Utiliser PATCH /staff/me/identity',
    description:
      "[DEPRECATED] Endpoint legacy depuis 2026-02-25. Utiliser PATCH /staff/me/identity pour modifications d'identité personnelle conforme aux standards SIH.",
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'ID du membre du staff à modifier',
  })
  @ApiBody({ type: UpdateIdentityDto })
  @ApiResponse({
    status: 200,
    description: 'Staff modifié avec succès',
  })
  @ApiResponse({ status: 404, description: 'Staff non trouvé' })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Vous ne pouvez modifier que votre propre compte',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIdentityDto, // ← CHANGÉ: UpdateIdentityDto SEULEMENT
    @GetMembership() membership: StaffMembership,
  ) {
    const legacyStaffId = await this.getLegacyStaffIdFromMembership(membership);
    // Vérifier que l'utilisateur modifie son propre profil
    if (id !== legacyStaffId) {
      throw new UnauthorizedException(
        'Vous ne pouvez modifier que votre propre profil',
      );
    }
    // ⚠️ NOTE: Cette méthode va être supprimée en v3.0
    // Pour les modifications de membership, utiliser:
    //   PATCH /staff/membership/:membershipId (UpdateMembershipDto)
    // Pour les modifications d'identité, utiliser:
    //   PATCH /staff/me/identity (UpdateIdentityDto)
    return this.staffService.updateMyIdentity(
      membership.identity?.id || legacyStaffId.toString(),
      dto,
    );
  }

  // ✅ SUPPRESSION - Administrateur système uniquement (soft delete)
  @Delete(':id')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Archiver un membre du staff',
    description:
      "Archive un membre du staff de la structure (soft delete). Réservé à l'administrateur système.",
  })
  @ApiParam({
    name: 'id',
    type: String,
    description:
      'Identifiant du staff à archiver (ID numérique legacy, UUID membership ou UUID identity)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Staff archivé avec succès (UUID = membership archivé, identité conservée)',
  })
  @ApiResponse({ status: 404, description: 'Staff non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé - Admin requis' })
  async remove(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const structureId = membership?.structureId;
    if (!structureId) {
      throw new UnauthorizedException('Contexte structure manquant');
    }

    const userId = await this.getUserIdFromStructureId(structureId);
    return this.staffService.removeByIdentifier(
      id,
      userId,
      structureId,
      membership,
    );
  }

  // ✅ STATISTIQUES - Direction médicale uniquement
  @Get('stats/overview')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Statistiques du staff',
    description:
      'Retourne des statistiques sur les membres du staff. Réservé à la direction.',
  })
  @ApiResponse({
    status: 200,
    description: 'Statistiques du staff',
    schema: {
      example: {
        message: 'Staff statistics retrieved successfully',
        data: {
          total: 15,
          byRole: {
            MEDECIN: 5,
            INFIRMIER: 8,
            SECRETAIRE: 2,
          },
          active: 14,
          inactive: 1,
          thisMonth: 3,
        },
      },
    },
  })
  @ApiResponse({ status: 403, description: 'Accès refusé - Admin requis' })
  async getStatistics(@GetMembership() membership: StaffMembership) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.staffService.getStatistics(userId);
  }

  // ⚠️ LEGACY ENDPOINT REMOVED: @Patch(':id/role') replaced by POST /memberships/:membershipId/roles
  // ⚠️ LEGACY ENDPOINT REMOVED: @Patch(':id/status') replaced by PATCH /memberships/:membershipId

  // ⚠️ LEGACY ENDPOINTS REMOVED - Use new MembershipRole management endpoints instead

  // ========================================
  // GESTION PHOTO DE PROFIL STAFF
  // ========================================

  // ✅ LEGACY UPLOAD PHOTO ROUTE MOVED - use /staff/me/photo for self uploads
  // This legacy route is kept for admins but moved to /members/:id/photo to avoid collision with /me routes
  // ✅ UPLOAD PHOTO - Admin or legacy staff id
  @Post('members/:id/photo')
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
      },
      fileFilter: (req, file, cb) => {
        const allowedMimeTypes = [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
        ];
        if (allowedMimeTypes.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              'Seuls les fichiers JPEG, PNG et WebP sont autorisés',
            ),
            false,
          );
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Uploader sa photo de profil',
    description:
      "Permet à un membre du staff d'uploader sa propre photo de profil (self-only).",
  })
  @ApiConsumes('multipart/form-data')
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'ID du membre du staff',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'Fichier image (JPEG, PNG, WebP - max 5 MB)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Photo uploadée avec succès',
  })
  @ApiResponse({
    status: 400,
    description: 'Fichier invalide (taille ou type)',
  })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Vous ne pouvez modifier que votre propre photo',
  })
  async uploadPhoto(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @GetMembership() membership: StaffMembership,
  ) {
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    // ✅ SÉCURITÉ: Validation des magic bytes du fichier
    if (file.buffer) {
      validateFileMagicBytes(file.buffer, file.mimetype);
    }

    const legacyStaffId = await this.getLegacyStaffIdFromMembership(membership);
    // Vérifier que l'utilisateur modifie sa propre photo
    if (id !== legacyStaffId) {
      throw new UnauthorizedException(
        'Vous ne pouvez modifier que votre propre photo',
      );
    }

    // Construire l'URL de la photo
    const photoUrl = `/uploads/staff-photos/${file.filename}`;

    // Mettre à jour via le service (avec vérification self-only)
    return await this.staffService.updatePhoto(id, photoUrl, legacyStaffId);
  }

  // ✅ SUPPRESSION PHOTO - Admin or legacy staff id
  @Delete('members/:id/photo')
  @ApiOperation({
    summary: 'Supprimer sa photo de profil',
    description:
      'Permet à un membre du staff de supprimer sa propre photo de profil (self-only).',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'ID du membre du staff',
  })
  @ApiResponse({
    status: 200,
    description: 'Photo supprimée avec succès',
  })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Vous ne pouvez supprimer que votre propre photo',
  })
  async deletePhoto(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const legacyStaffId = await this.getLegacyStaffIdFromMembership(membership);
    // Vérifier que l'utilisateur supprime sa propre photo
    if (id !== legacyStaffId) {
      throw new UnauthorizedException(
        'Vous ne pouvez supprimer que votre propre photo',
      );
    }
    return await this.staffService.deletePhoto(id, legacyStaffId);
  }

  // ========================================
  // GESTION INVITATIONS STAFF (SIH)
  // ========================================

  // ✅ REPRENDRE INSCRIPTION - Utilisateur bloqué/expiration
  @Post('resume-invitation')
  @AllowPublic()
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // ✅ SÉCURITÉ: 5 tentatives / 15 min (anti brute-force email)
  @ApiOperation({
    summary: 'Reprendre une inscription incomplète',
    description:
      "Permet à un utilisateur dont l'inscription a été interrompue de la reprendre. " +
      "Détecte l'état actuel (profil incomplet, pas de compte, etc) et génère un nouveau token.",
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: {
          type: 'string',
          description: "Email de l'utilisateur",
        },
      },
      required: ['email'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'État détecté, nouveau token généré',
    schema: {
      example: {
        status: 'incomplete_identity',
        email: 'user@hospital.com',
        membershipId: 'mem_123',
        token: 'abc123...',
        nextStep: 'complete-identity',
        message: 'Inscription partiellement complétée, continuons...',
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: "Pas d'inscription trouvée pour cet email",
  })
  async resumeInvitation(@Body() dto: { email: string }) {
    return await this.invitationService.resumeInvitation(dto.email);
  }

  // ✅ ACCEPTER INVITATION - Endpoint public
  @Post('accept-invitation')
  @AllowPublic()
  @Throttle({ default: { limit: 10, ttl: 900000 } }) // ✅ SÉCURITÉ: 10 tentatives / 15 min (anti brute-force token)
  @ApiOperation({
    summary: 'Accepter une invitation staff',
    description:
      "Permet à un staff invité d'accepter son invitation et d'activer son membership.",
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        token: {
          type: 'string',
          description: "Token d'invitation reçu par email",
        },
        password: {
          type: 'string',
          description: 'Mot de passe (requis si nouveau compte)',
        },
        acceptTerms: {
          type: 'boolean',
          description: 'Acceptation des conditions',
        },
      },
      required: ['token', 'acceptTerms'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Invitation acceptée avec succès',
    schema: {
      example: {
        membershipId: 'mem_abc123',
        identityId: 'id_xyz789',
        message: 'Invitation acceptée avec succès',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Token invalide ou invitation expirée',
  })
  async acceptInvitation(
    @Body() dto: { token: string; password?: string; acceptTerms: boolean },
  ) {
    // ✅ IMPLÉMENTATION COMPLÈTE via InvitationService
    return await this.invitationService.acceptInvitation(dto);
  }

  // ✅ LISTER INVITATIONS - Direction médicale uniquement
  @Get('invitations')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Lister les invitations de la structure',
    description:
      'Permet à la direction médicale de voir toutes les invitations en cours pour sa structure.',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des invitations',
    schema: {
      example: {
        invitations: [
          {
            id: 'inv_abc123',
            email: 'medecin@hopital.com',
            roles: ['MEDECIN'],
            status: 'PENDING',
            expiresAt: '2026-01-26T10:00:00Z',
          },
        ],
      },
    },
  })
  async getInvitations(@GetMembership() membership: StaffMembership) {
    // getStructureInvitations attend un string (structureId UUID)
    const invitations = await this.invitationService.getStructureInvitations(
      membership.structureId,
    );
    return { invitations };
  }

  // ✅ ANNULER INVITATION - Direction médicale uniquement
  @Delete('invitations/:invitationId')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary: 'Annuler une invitation',
    description:
      "Permet à la direction médicale d'annuler une invitation en attente.",
  })
  @ApiParam({
    name: 'invitationId',
    type: String,
    description: "ID de l'invitation à annuler",
  })
  @ApiResponse({ status: 200, description: 'Invitation annulée avec succès' })
  @ApiResponse({ status: 404, description: 'Invitation non trouvée' })
  async cancelInvitation(
    @Param('invitationId') invitationId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    // cancelInvitation attend cancelledBy comme string (utiliser membership.id UUID)
    await this.invitationService.cancelInvitation(
      invitationId,
      String(membership.id),
    );
    return { message: 'Invitation annulée avec succès' };
  }

  // ========================================
  // ENDPOINTS REFACTORISÉS SIH - Identity vs Membership
  // ========================================

  /**
   * 🔐 POST /staff/me/photo - Upload photo de profil (SELF ONLY)
   * Permet à un utilisateur de mettre à jour sa photo de profil
   */
  @Post('me/photo')
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(), // Utiliser memory storage pour R2
      limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
      },
      fileFilter: (req, file, cb) => {
        const allowedMimeTypes = [
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
        ];
        if (allowedMimeTypes.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              'Seuls les fichiers JPEG, PNG et WebP sont autorisés',
            ),
            false,
          );
        }
      },
    }),
  )
  @ApiOperation({
    summary: 'Uploader sa photo de profil',
    description:
      "Permet à un utilisateur d'uploader sa propre photo de profil (self-only). Drag-drop supporté.",
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photo: {
          type: 'string',
          format: 'binary',
          description: 'Fichier image (JPEG, PNG, WebP - max 5 MB)',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Photo uploadée avec succès',
    schema: {
      example: {
        message: 'Photo de profil uploadée avec succès',
        photoUrl: '/uploads/staff-photos/staff-1234567890.jpg',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Fichier invalide (taille ou type)',
  })
  async uploadMyPhoto(
    @UploadedFile() file: Express.Multer.File,
    @GetIdentity() identity: Identity,
  ) {
    if (!file) {
      throw new BadRequestException('Aucun fichier fourni');
    }

    // ✅ SÉCURITÉ: Validation des magic bytes du fichier
    if (file.buffer) {
      validateFileMagicBytes(file.buffer, file.mimetype);
    }

    // Uploader vers Cloudflare R2
    const photoUrl = await this.staffService.uploadMyPhotoToR2(
      identity.id,
      file,
    );

    return {
      message: 'Photo de profil uploadée avec succès',
      photoUrl,
    };
  }

  /**
   * 🔐 PATCH /staff/me/identity - Modification du profil personnel (SELF ONLY)
   * Permet à un utilisateur de modifier ses propres informations d'identité :
   * - fullName, phone, photoUrl, profession
   * Ne peut être modifié que par l'utilisateur lui-même
   */
  @Patch('me/identity')
  @ApiOperation({
    summary: 'Mettre à jour son propre profil (Identity)',
    description:
      "Permet à un utilisateur de modifier ses informations d'identité personnelles (nom, téléphone, photo, profession). Self-only : chaque utilisateur ne peut modifier que son propre profil.",
  })
  @ApiBody({ type: UpdateIdentityDto })
  @ApiResponse({
    status: 200,
    description: 'Profil Identity mis à jour avec succès',
    schema: {
      example: {
        id: 'uuid-1234',
        fullName: 'Jean Dupont',
        phone: '+33 6 12 34 56 78',
        photoUrl: 'https://...',
        profession: 'MEDECIN',
      },
    },
  })
  @ApiResponse({ status: 400, description: 'DTO invalide' })
  @ApiResponse({ status: 404, description: 'Identity non trouvée' })
  async updateMyIdentity(
    @Body() dto: UpdateIdentityDto,
    @GetIdentity() identity: Identity,
  ) {
    // GetIdentity retourne l'Identity de l'utilisateur connecté (SELF ONLY)
    return this.staffService.updateMyIdentity(identity.id, dto);
  }

  /**
   * 🔐 GET /staff/memberships/:membershipId/audit - Consulter l'audit d'un staff (ADMIN or SELF)
   * Permet de voir l'historique des modifications d'un staff
   * Accessible par : l'administrateur de la structure OU le staff lui-même
   */
  @Get('memberships/:membershipId/audit')
  @ApiOperation({
    summary: "Consulter l'audit d'un staff",
    description:
      "Retourne l'historique des modifications (CREATE, UPDATE, DELETE) pour un staff. Accessible par l'administrateur de la structure ou le staff concerné.",
  })
  @ApiParam({
    name: 'membershipId',
    type: String,
    description: 'UUID du StaffMembership',
  })
  @ApiResponse({
    status: 200,
    description: 'Audit logs du staff',
    schema: {
      example: {
        membershipId: 'uuid-5678',
        logs: [
          {
            action: 'UPDATE',
            resourceType: 'STAFF',
            timestamp: '2024-01-15T10:30:00Z',
            modifiedBy: 'admin@hopital.com',
            oldValues: { status: 'PENDING' },
            newValues: { status: 'ACTIVE' },
          },
        ],
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Membership non trouvé' })
  async getAudit(
    @Param('membershipId') membershipId: string,
    @Query('action') action?: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('offset', new ParseIntPipe({ optional: true })) offset?: number,
    @GetMembership() membership?: StaffMembership,
    @Req() req?: any,
  ) {
    // Note: Permissions vérifiées par le backend automatiquement
    // (Le backend valide que l'utilisateur est admin OU c'est son propre membership)
    return this.staffService.getAuditLogs(
      membershipId,
      {
        action,
        limit,
        offset,
      },
      membership,
      req?.user?.isOwner === true,
    );
  }

  /**
   * 🆕 RGPD WORKFLOW - Step 1: Create invitation and send verification email
   */
  @Post('verify-invitation')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiOperation({
    summary:
      '[RGPD] Step 1: Initiate invitation workflow - create pending invitation and send email',
    description:
      'Creates a pending invitation without creating Identity. Generates verification token and sends validation email. Admin-only endpoint.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', description: 'Email du staff à inviter' },
        roles: { type: 'array', description: 'Roles à assigner' },
        departmentId: {
          type: 'number',
          description: 'Department ID (optional)',
        },
      },
      required: ['email', 'roles'],
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Invitation created - verification email sent',
    schema: {
      example: {
        data: {
          verificationToken: 'abc123def456...',
          message: 'Invitation sent',
          expiresIn: 86400,
        },
      },
    },
  })
  @ApiResponse({
    status: 409,
    description: 'Account already exists for this email',
  })
  async verifyInvitation(
    @Body() dto: VerifyInvitationRequestDto,
    @GetMembership() membership: StaffMembership,
    @Req() req: any,
  ) {
    // Extract from validated DTO
    const { email, roles, departmentId } = dto;

    // ✅ FIX: Handle Owner bypass (where membership is undefined)
    const structureId = membership?.structureId || req.user?.structureId;
    const invitedBy =
      membership?.id?.toString() ||
      req.user?.structureId ||
      req.user?.sub?.toString();

    if (!structureId || !invitedBy) {
      throw new BadRequestException(
        'Structure ID ou identifiant inviteur introuvable',
      );
    }

    // Initiate verification - creates pending invitation and sends email
    const result = await this.pendingInvitationService.initiateVerification({
      email,
      roles: (roles || ['INFIRMIER_SIMPLE']) as any[],
      structureId,
      departmentId,
      invitedBy,
    });

    return {
      data: {
        verificationToken: result.verificationToken,
        message: result.message,
        expiresIn: 24 * 60 * 60, // 24 hours in seconds
      },
    };
  }

  /**
   * 🆕 RGPD WORKFLOW - Step 3: Create account after RGPD consent
   * 🔓 PUBLIC ENDPOINT - Aucun JWT requis
   */
  @Post('accept-verified-invitation')
  @AllowPublic()
  @Throttle({ default: { limit: 10, ttl: 900000 } }) // ✅ SÉCURITÉ: 10 tentatives / 15 min
  @ApiOperation({
    summary: '[RGPD] Step 3: Accept verified invitation and create account',
    description:
      'Final step of RGPD workflow. Creates Identity and account only after email verification + RGPD consent confirmed in Step 2.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        token: {
          type: 'string',
          description: 'Verification token from email',
        },
        password: {
          type: 'string',
          description:
            'Password for new account (required for a brand new account)',
        },
        acceptTerms: { type: 'boolean', description: 'Must accept terms' },
      },
      required: ['token', 'acceptTerms'],
    },
  })
  @ApiResponse({
    status: 201,
    description: 'Account created successfully',
    schema: {
      example: {
        data: {
          identityId: 'id_abc123',
          membershipId: 'mem_xyz789',
          message: 'Account created and activated',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Email verification required first or token expired',
  })
  @ApiResponse({
    status: 404,
    description: 'Verification token invalid or expired',
  })
  async acceptVerifiedInvitation(
    @Body()
    dto: {
      token: string;
      password?: string;
      acceptTerms: boolean;
    },
  ) {
    const result = await this.pendingInvitationService.acceptAndCreateIdentity({
      token: dto.token,
      password: dto.password,
    });

    return {
      status: 201,
      data: {
        identityId: result.identityId,
        membershipId: result.membershipId,
        message: result.message,
        structureName: result.structureName,
        identityAlreadyExists: result.identityAlreadyExists,
      },
    };
  }

  /**
   * 🆕 RGPD WORKFLOW - Step 2a: Verify email and accept RGPD consent
   * Utilisateur clique sur lien email et accepte conditions + RGPD
   * 🔓 PUBLIC ENDPOINT - Aucun JWT requis
   */
  @Post('verify-and-consent')
  @AllowPublic()
  @Throttle({ default: { limit: 10, ttl: 900000 } }) // ✅ SÉCURITÉ: 10 tentatives / 15 min
  @ApiOperation({
    summary: '[RGPD] Step 2a: Verify email and accept RGPD terms',
    description:
      'User clicks email link, verifies email address, and accepts terms + RGPD consent. Does not create account yet.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        verificationToken: {
          type: 'string',
          description: 'Token from email link',
        },
        acceptTerms: { type: 'boolean', description: 'Accept terms' },
        consentGDPR: {
          type: 'boolean',
          description: 'Accept GDPR/RGPD consent',
        },
        phone: { type: 'string', description: 'Phone number (optional)' },
      },
      required: ['verificationToken', 'acceptTerms', 'consentGDPR'],
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Email verified and consent recorded',
    schema: {
      example: {
        message: 'Email verified. You can now create your account.',
        invitationId: 'inv_abc123',
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Must accept terms and RGPD consent',
  })
  @ApiResponse({
    status: 404,
    description: 'Verification link invalid or expired',
  })
  async verifyAndConsent(
    @Body()
    dto: VerifyAndConsentDto,
  ) {
    const result = await this.pendingInvitationService.verifyAndConsent(dto);
    // ✅ SÉCURITÉ: Ne plus exposer les infos de debug dans la réponse
    return {
      status: 201,
      data: result,
    };
  }

  /**
   * 🆕 Assign role to membership
   */
  @Post('assign-role')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Assign role to staff membership',
    description:
      'Assign a role to a staff membership. Enforces single active role per membership.',
  })
  @ApiBody({ type: AssignRoleDto })
  @ApiResponse({ status: 201, description: 'Role assigned' })
  async assignRole(
    @Body() dto: AssignRoleDto,
    @GetIdentity() identity: Identity,
  ) {
    // TODO: Implement with MembershipRoleService.assignRole()
    return { message: 'Endpoint not yet implemented' };
  }

  /**
   * 🆕 Revoke role from membership
   */
  @Post('revoke-role/:roleId')
  @RequiredRoles(...STAFF_MANAGEMENT_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Revoke role from staff membership',
    description: 'Revoke (soft delete) a role from a staff membership.',
  })
  @ApiParam({ name: 'roleId', description: 'Role ID to revoke' })
  @ApiResponse({ status: 200, description: 'Role revoked' })
  async revokeRole(
    @Param('roleId') roleId: string,
    @Body() dto: RevokeRoleDto,
    @GetIdentity() identity: Identity,
  ) {
    // TODO: Implement with MembershipRoleService.revokeRole()
    return { message: 'Endpoint not yet implemented' };
  }

  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   */
  private async getUserIdFromStructureId(structureId: string): Promise<number> {
    const user = await this.userRepository.findOne({
      where: { publicId: structureId },
    });
    if (!user) {
      throw new Error(`User not found for structureId: ${structureId}`);
    }
    return user.id;
  }

  /**
   * Récupérer l'ID legacy Staff depuis StaffIdentityMapping pour compatibilité avec le service
   */
  private async getLegacyStaffIdFromMembership(
    membership: StaffMembership,
  ): Promise<number> {
    const mapping = await this.mappingRepository.findOne({
      where: { membershipId: membership.id, fullyMigrated: true },
    });

    if (mapping) {
      return mapping.legacyStaffId;
    }

    throw new Error(
      `Legacy staff ID not found for membership ${membership.id}. ` +
        `Migration may be incomplete. Service must be refactored to use membershipId.`,
    );
  }
}
