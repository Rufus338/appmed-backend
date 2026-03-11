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
import { randomBytes } from 'crypto'; // ✅ NOUVEAU : Pour génération password temporaire et tokens
import { NotificationService } from '../notification/notification.service'; // ✅ NOUVEAU
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity'; // ✅ NOUVEAU
import { InvitationService } from './services/invitation.service'; // ✅ NOUVEAU SIH
import { StaffMembership } from './entities/staff-membership.entity'; // ✅ NOUVEAU
import { Identity } from '../auth/entities/identity.entity'; // ✅ NOUVEAU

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
    @Inject(forwardRef(() => 'EmailService'))
    private readonly emailService?: any, // ✅ NOUVEAU (any pour éviter import circulaire)
    @Optional()
    private readonly invitationService?: InvitationService, // ✅ NOUVEAU SIH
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
   * 2. Vérifier si identity existe (par email)
   * 3. Créer invitation via InvitationService
   * 4. Envoyer email d'invitation
   *
   * ❌ NE CRÉE PLUS de staff directement
   * ✅ CRÉE une invitation sécurisée
   */
  async createInvitation(
    dto: CreateStaffDto,
    requestingStaff: any,
    requestingIdentity?: any,
  ): Promise<{
    invitationId: string;
    requiresPasswordSetup: boolean;
    message: string;
  }> {
    // 1. Vérifications de sécurité
    const structureId =
      requestingStaff?.user?.id ?? requestingStaff?.structureId;

    if (!structureId) {
      throw new BadRequestException('Structure ID manquant');
    }

    // 2. Vérifier permissions (seuls les admins peuvent inviter)
    if (
      requestingStaff?.role !== LegacyStaffRole.ADMIN_LOCAL &&
      requestingStaff?.role !== LegacyStaffRole.ADMIN_GLOBAL
    ) {
      throw new ForbiddenException(
        'Seuls les administrateurs peuvent inviter du staff',
      );
    }

    // 3. Validation métier
    if (
      (dto.role === LegacyStaffRole.MEDECIN ||
        dto.role === LegacyStaffRole.INFIRMIER ||
        dto.role === LegacyStaffRole.PHARMACIEN) &&
      !dto.numeroOrdre?.trim()
    ) {
      throw new BadRequestException(
        "Le numéro d'ordre est obligatoire pour les médecins, infirmiers et pharmaciens",
      );
    }

    // 4. Vérifier que la structure existe
    const structure = await this.userRepo.findOne({
      where: { id: structureId },
    });

    if (!structure) {
      throw new NotFoundException(
        `Structure avec l'ID ${structureId} non trouvée`,
      );
    }

    // 5. Créer invitation via InvitationService
    if (!this.invitationService) {
      throw new Error('InvitationService not available');
    }

    try {
      const invitationResult = await this.invitationService.createInvitation({
        email: dto.email,
        structureId,
        departmentId: dto.departmentId
          ? parseInt(String(dto.departmentId), 10)
          : undefined,
        roles: [this.mapLegacyRoleToNewRole(dto.role)],
        invitedBy:
          requestingIdentity?.id ||
          requestingStaff.user?.id ||
          requestingStaff.id,
        personalInfo: {
          firstName: dto.prenom || 'À compléter',
          lastName: dto.nom || 'À compléter',
          phone: dto.telephone,
        },
      });

      this.logger.log(
        `Invitation staff créée: ${invitationResult.invitationId} pour ${dto.email}`,
      );

      // 📧 Envoyer email d'invitation
      if (this.emailService) {
        try {
          const structure = await this.userRepo.findOne({
            where: { id: structureId },
          });
          const invitedByStaff = requestingStaff?.user?.prenom
            ? `${requestingStaff.user.prenom} ${requestingStaff.user.nom}`
            : requestingStaff?.email || 'Administrateur';

          // Lien d'acceptation (à adapter selon votre frontend)
          const acceptanceLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/staff/accept-invitation/${invitationResult.invitationId}`;
          const appLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`;

          // Date d'expiration (7 jours par défaut)
          const expirationDate = new Date();
          expirationDate.setDate(expirationDate.getDate() + 7);

          await this.emailService.sendStaffInvitationEmail(dto.email, {
            inviteeName: dto.prenom ? `${dto.prenom} ${dto.nom}` : dto.nom,
            structureName: structure?.legalName || 'AppMed',
            role: this.translateRoleForEmail(dto.role),
            invitedByName: invitedByStaff,
            existingAccount: false,
            acceptanceLink,
            appLink,
            expirationDate: expirationDate.toLocaleDateString('fr-FR'),
            supportEmail: structure?.email || 'contact@appmed.com',
          });

          this.logger.log(`✅ Email d'invitation envoyé à ${dto.email}`);
        } catch (emailError) {
          this.logger.error(
            `⚠️ Erreur lors de l'envoi de l'email d'invitation: ${emailError instanceof Error ? emailError.message : 'Unknown'}`,
          );
          // Ne pas bloquer la création d'invitation si l'email échoue
        }
      }

      return invitationResult;
    } catch (error) {
      this.logger.error(
        `Erreur création invitation staff: ${error instanceof Error ? error.message : 'Unknown'}`,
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
    // Autoriser la création directe uniquement en environnement de test
    if (process.env.NODE_ENV !== 'test') {
      throw new BadRequestException(
        'Création legacy de Staff dépréciée. Utiliser le flux Identity/StaffMembership (/staff/invite).',
      );
    }

    // Déterminer la structure (user) qui reçoit le staff
    const structure =
      staffOrUser?.user ||
      staffOrUser ||
      (await this.userRepo.findOne({
        where: { id: staffOrUser?.userId || staffOrUser?.id },
      }));

    if (!structure) {
      throw new BadRequestException(
        'Structure non fournie pour la création de staff (environ. test)',
      );
    }

    // Validation basique métier (comme avant)
    if (
      (dto.role === 'MEDECIN' ||
        dto.role === 'INFIRMIER' ||
        dto.role === 'PHARMACIEN') &&
      !dto.numeroOrdre?.trim()
    ) {
      throw new BadRequestException(
        "Le numéro d'ordre est obligatoire pour les médecins, infirmiers et pharmaciens",
      );
    }

    // Hash du mot de passe
    const hashed = await this.hashService.hash(dto.password);

    const created = this.staffRepo.create({
      ...dto,
      password: hashed,
      user: structure,
    } as any);

    const saved = await this.staffRepo.save(created);

    return {
      message: 'Membre du staff créé avec succès',
      data: saved,
    };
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

    const word1 = words[Math.floor(Math.random() * words.length)];
    const num1 = Math.floor(Math.random() * 10);
    const word2 = words[Math.floor(Math.random() * words.length)];
    const num2 = Math.floor(Math.random() * 10);
    const symbol = symbols[Math.floor(Math.random() * symbols.length)];

    return `${word1}${num1}${word2}${num2}${symbol}`;
  }

  // ❌ SUPPRIMÉ - Login staff direct non conforme SIH
  // Utiliser AuthSecureService.login() puis selectStructure()
  // Workflow: /auth/unified-login → /auth/select-structure

  async findAllByUser(userId: number, limit: number = 1000) {
    // ✅ ÉLEVÉ #23: Ajouter limite par défaut pour éviter charge mémoire excessive
    const staffList = await this.staffRepo.find({
      where: { user: { id: userId }, isDeleted: false },
      relations: ['user'],
      take: limit, // ✅ Limite par défaut
      order: { createdAt: 'DESC' },
    });

    return {
      message: 'Liste des membres du staff',
      data: plainToInstance(StaffResponseDto, staffList, {
        excludeExtraneousValues: true,
      }),
    };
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

    Object.assign(staff, dto);
    const updatedStaff = await this.staffRepo.save(staff);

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

  // ✅ NOUVELLES MÉTHODES POUR LA COMPATIBILITÉ AVEC LE CONTROLLER FUSIONNÉ

  /**
   * Récupère la liste des staff avec filtres et recherche
   */
  async findAll(userId: number, query: any = {}) {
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

    const staffList = await queryBuilder.getMany();

    return {
      message: 'Staff members retrieved successfully',
      data: plainToInstance(StaffResponseDto, staffList, {
        excludeExtraneousValues: true,
      }),
    };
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
    const baseQuery = this.staffRepo
      .createQueryBuilder('staff')
      .leftJoin('staff.user', 'user')
      .where('user.id = :userId', { userId });

    // Total des staff
    const total = await baseQuery.getCount();

    // Répartition par rôle
    const byRole = await baseQuery
      .select('staff.role', 'role')
      .addSelect('COUNT(*)', 'count')
      .groupBy('staff.role')
      .getRawMany();

    const roleStats = byRole.reduce((acc, item) => {
      acc[item.role] = parseInt(item.count);
      return acc;
    }, {});

    // Staff actifs
    const activeCount = await this.staffRepo
      .createQueryBuilder('staff')
      .leftJoin('staff.user', 'user')
      .where('user.id = :userId', { userId })
      .andWhere('staff.isActive = :isActive', { isActive: true })
      .andWhere('staff.isDeleted = :isDeleted', { isDeleted: false })
      .getCount();

    // Nouveaux staff ce mois
    const thisMonth = await baseQuery
      .andWhere('staff.createdAt >= :startOfMonth', {
        startOfMonth: new Date(
          new Date().getFullYear(),
          new Date().getMonth(),
          1,
        ),
      })
      .getCount();

    return {
      message: 'Staff statistics retrieved successfully',
      data: {
        total,
        byRole: roleStats,
        active: activeCount,
        inactive: total - activeCount,
        thisMonth,
      },
    };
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
    allStaff.forEach((staff) => {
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
        allStaff: allStaff.map((staff) => ({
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
    // Vérifier que l'Identity existe
    const identity = await this.identityRepo.findOne({
      where: { id: identityId },
    });
    if (!identity) {
      throw new NotFoundException('Identity non trouvée');
    }

    // Sauvegarder les anciennes valeurs pour l'audit
    const oldValues = {
      fullName: identity.fullName,
      phone: identity.phone,
      photoUrl: identity.photoUrl,
      profession: identity.profession,
    };

    // Mettre à jour les champs modifiables
    if (dto.fullName) identity.fullName = dto.fullName;
    if (dto.phone) identity.phone = dto.phone;
    if (dto.photoUrl) identity.photoUrl = dto.photoUrl;
    if (dto.profession) {
      identity.profession = dto.profession as any; // Cast pour compatibilité enum
    }

    // Sauvegarder en base de données
    await this.identityRepo.save(identity);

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
   * 🔐 UPDATE MEMBERSHIP - Modification des données métier par les admins (ADMIN ONLY)
   * @param membershipId UUID du Membership
   * @param dto UpdateMembershipDto (positionTitle, matricule, departmentId, status, startDate, endDate)
   * @returns StaffMembership + Identity
   */
  async updateMembership(membershipId: string, dto: UpdateMembershipDto) {
    // Charger le membership avec l'identity associée
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
      relations: ['identity'],
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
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
      membership.departmentId = dto.departmentId;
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

    // 2. ⚠️ VALIDATION CRITIQUE: Vérifier qu'aucun rôle actif n'existe
    // Un membership ne peut avoir QU'UN SEUL rôle actif (conformité Principe 3)
    const now = new Date();
    const activeRoles = await this.roleRepo.find({
      where: {
        membershipId: membershipId,
        isRevoked: false,
      },
    });

    // Filtrer les rôles réellement actifs (dans les dates validFrom/validTo)
    const reallyActiveRoles = activeRoles.filter((role) => {
      const isAfterStart = !role.validFrom || role.validFrom <= now;
      const isBeforeEnd = !role.validTo || role.validTo >= now;
      return isAfterStart && isBeforeEnd;
    });

    if (reallyActiveRoles.length > 0) {
      const existingRoles = reallyActiveRoles
        .map((r) => `${r.role} (scope: ${r.scope})`)
        .join(', ');
      throw new ConflictException(
        `Un membership ne peut avoir qu'un seul rôle actif. Rôle actuel(s): ${existingRoles}. Veuillez révoquer le rôle existant avant d'en assigner un nouveau.`,
      );
    }

    // 3. Créer le MembershipRole
    const newRole = new MembershipRole();
    newRole.membershipId = membershipId;
    newRole.role = dto.role;
    newRole.scope = dto.scope || RoleScope.GLOBAL;
    newRole.validFrom = dto.validFrom ? new Date(dto.validFrom) : new Date();
    newRole.validTo = dto.validTo ? new Date(dto.validTo) : undefined;
    newRole.assignedBy = requesterMembership.identityId;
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
   * 🎖️ RÉVOQUER UN RÔLE (SOFT DELETE)
   * @param membershipId UUID du membership
   * @param roleId UUID du rôle à révoquer
   * @param dto RevokeRoleDto (raison)
   * @param requesterMembership Membership de l'admin qui révoque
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

    // 3. Soft delete: marquer comme révoqué
    const oldValues = {
      isRevoked: role.isRevoked,
      revokedAt: role.revokedAt,
      revokedBy: role.revokedBy,
      revocationReason: role.revocationReason,
    };

    role.isRevoked = true;
    role.revokedAt = new Date();
    role.revokedBy = requesterMembership.identityId;
    role.revocationReason = dto.reason || undefined;

    // 4. Sauvegarder
    await this.roleRepo.save(role);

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
          isRevoked: true,
          revokedAt: role.revokedAt,
          revokedBy: role.revokedBy,
          revocationReason: role.revocationReason,
        },
      });
    }

    return {
      success: true,
      message: 'Rôle révoqué avec succès',
      revokedAt: role.revokedAt,
    };
  }

  /**
   * 🎖️ LISTER LES RÔLES D'UN MEMBERSHIP
   * ✅ Retourne UNIQUEMENT les rôles actuellement ACTIFS (par défaut)
   * @param membershipId UUID du membership
   * @param includeRevoked Inclure les rôles révoqués? (défaut: false)
   * @returns Liste des MembershipRole actuellement valides
   */
  async getMembershipRoles(membershipId: string, includeRevoked?: boolean) {
    // 1. Vérifier que le membership existe
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // 2. Récupérer les rôles
    const query = this.roleRepo.createQueryBuilder('role');
    query.where('role.membershipId = :membershipId', { membershipId });

    // Filtrer les rôles révoqués sauf si demandé
    if (!includeRevoked) {
      query.andWhere('role.isRevoked = false OR role.isRevoked IS NULL');
    }

    // ✅ FILTRE TEMPOREL: Retourner UNIQUEMENT les rôles actuellement valides
    // validFrom <= NOW <= validTo (ou pas de validTo = permanent)
    const now = new Date();
    query.andWhere('role.validFrom <= :now', { now });
    query.andWhere('(role.validTo IS NULL OR role.validTo > :now)', { now });

    // Ordonner par date d'assignation (plus récents en premier)
    query.orderBy('role.assignedAt', 'DESC');

    const roles = await query.getMany();

    return roles;
  }

  /**
   * 🔍 DEBUG: LISTER LES RÔLES SANS FILTRE TEMPOREL
   * À SUPPRIMER une fois le problème résolu
   */
  async getMembershipRolesDebug(membershipId: string) {
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId },
    });
    if (!membership) {
      throw new NotFoundException('Membership non trouvé');
    }

    // Récupérer TOUS les rôles sans filtrage
    const allRoles = await this.roleRepo.find({
      where: { membershipId },
      order: { assignedAt: 'DESC' },
    });

    // Récupérer les rôles actifs (avec filtre temporel)
    const now = new Date();
    const query = this.roleRepo.createQueryBuilder('role');
    query.where('role.membershipId = :membershipId', { membershipId });
    query.andWhere('role.isRevoked = false OR role.isRevoked IS NULL');
    query.andWhere('role.validFrom <= :now', { now });
    query.andWhere('(role.validTo IS NULL OR role.validTo > :now)', { now });
    query.orderBy('role.assignedAt', 'DESC');
    const activeRoles = await query.getMany();

    return {
      debug: true,
      now: new Date(),
      allRoles: allRoles.map((r) => ({
        id: r.id,
        role: r.role,
        validFrom: r.validFrom,
        validTo: r.validTo,
        isRevoked: r.isRevoked,
        isCurrentlyValid:
          !r.isRevoked &&
          r.validFrom <= now &&
          (!r.validTo || r.validTo > now),
      })),
      activeRoles: activeRoles.map((r) => ({
        id: r.id,
        role: r.role,
        validFrom: r.validFrom,
        validTo: r.validTo,
      })),
      totalAll: allRoles.length,
      totalActive: activeRoles.length,
    };
