import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  UnauthorizedException,
  Logger,
  Inject,
  forwardRef,
  Optional,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like, ILike } from 'typeorm';
import { plainToInstance } from 'class-transformer';
import { User, UserRole, ApprovalStatus } from './user.entity';
import { PasswordHistory } from './password-history.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateStructureDto } from './dto/update-structure.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { GetUsersDto } from './dto/get-users.dto';
import { PaginatedResponse } from '../common/dto/pagination-query.dto';
import { HashService } from '../security/hash.service';
import { AppLogger } from '../common/logger/logger.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notification/notification.service';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';
import { randomBytes, createHash } from 'crypto';
import { Identity } from '../auth/entities/identity.entity';
import * as bcrypt from 'bcrypt';
import {
  PlanType,
  Subscription,
  SubscriptionBillingCycle,
  SubscriptionPaymentProvider,
  SubscriptionStatus,
} from '../subscription/subscription.entity';
import {
  DEFAULT_TRIAL_DAYS,
  applyPlanConfig,
  ensureSubscriptionDefaults,
} from '../subscription/subscription-plan.config';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(PasswordHistory)
    private readonly historyRepo: Repository<PasswordHistory>,
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    private readonly hashService: HashService,
    private readonly appLogger: AppLogger,
    private readonly auditService: AuditService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService, // Optionnel
  ) {}

  /**
   * Créer un nouvel utilisateur
   */
  async create(dto: CreateUserDto): Promise<UserResponseDto> {
    // ✅ Vérifier si l'utilisateur existe déjà (User table)
    const existingUser = await this.userRepo.findOne({
      where: [{ email: dto.email }, { username: dto.username }],
    });

    if (existingUser) {
      throw new ConflictException(
        'Un compte avec cet email ou username existe déjà. Veuillez utiliser un email différent.',
      );
    }

    // ✅ SÉCURITÉ: Vérifier que l'email n'existe pas non plus dans la table Identity (staff)
    const normalizedEmail = dto.email?.toLowerCase().trim();
    const existingIdentity = await this.identityRepo.findOne({
      where: { email: normalizedEmail },
    });

    if (existingIdentity) {
      throw new ConflictException(
        'Cet email est déjà associé à un compte professionnel (staff). ' +
          'Veuillez utiliser un email différent pour créer un compte structure ou vous connecter directement avec cet email.',
      );
    }

    const hashedPassword = await this.hashService.hash(dto.password);

    // ✅ SÉCURITÉ: Le rôle par défaut est toujours 'user' (Hospital Structure).
    // Le rôle 'admin' (Platform Owner) est unique et réservé.
    // ✅ NOUVEAU: Compte créé en attente d'approbation manuelle par admin
    const user = this.userRepo.create({
      ...dto,
      hashedPassword,
      role: UserRole.USER, // ✅ Force le rôle user pour toute nouvelle inscription
      emailVerified: false,
      isActive: false, // ✅ NOUVEAU: Compte inactif jusqu'à approbation + vérification email
      approvalStatus: ApprovalStatus.PENDING_APPROVAL, // ✅ NOUVEAU: En attente de validation admin
      revokedRefreshTokenJtis: [],
    });

    // ✅ SÉCURITÉ SUPPLÉMENTAIRE: Vérifier si un admin global tente d'être créé
    // (même si non possible via DTO, une précaution de plus)
    if ((dto as any).role === UserRole.ADMIN) {
      const adminExists = await this.userRepo.findOne({
        where: { role: UserRole.ADMIN },
      });
      if (adminExists) {
        throw new ForbiddenException(
          'Le compte administrateur global existe déjà et est unique.',
        );
      }
    }

    const savedUser = await this.userRepo.save(user);

    // Sauvegarder le mot de passe dans l'historique
    await this.savePasswordHistory(savedUser.id, hashedPassword);

    // ✅ NOUVEAU: NE PAS initialiser l'abonnement trial ici
    // Le trial sera initié APRÈS approbation admin + confirmation email
    // await this.initializeTrialSubscription(savedUser.id);

    this.logger.log(
      `Nouvel utilisateur créé (en attente d'approbation): ${savedUser.email}`,
    );
    return this.buildUserResponse(savedUser);
  }

  /**
   * Trouver un utilisateur par email
   */
  async findByEmail(email: string): Promise<User | null> {
    // ✅ Normaliser l'email en lowercase pour la recherche
    const normalizedEmail = email?.toLowerCase().trim();
    if (!normalizedEmail) {
      return null;
    }

    // Ne pas filtrer sur isActive ici : l'email de vérification doit pouvoir
    // être envoyé à un compte approuvé mais pas encore activé.
    return this.userRepo.findOne({
      where: { email: normalizedEmail, isDeleted: false },
    });
  }

  /**
   * Trouver un utilisateur par ID
   */
  async findUserById(id: number): Promise<User | null> {
    // Ne pas filtrer sur isActive ici : un compte approuvé mais pas encore
    // activé (email non vérifié) doit pouvoir être retrouvé pour la vérification d'email.
    const user = await this.userRepo.findOne({
      where: { id, isDeleted: false },
    });

    if (!user) {
      // Certains tests unitaires s'attendent à une exception lorsque l'utilisateur est introuvable
      throw new NotFoundException('Utilisateur introuvable');
    }

    return user;
  }

  /**
   * Trouver un utilisateur par UUID public
   */
  async findByPublicId(publicId: string): Promise<User | null> {
    const user = await this.userRepo.findOne({
      where: { publicId, isActive: true, isDeleted: false },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    return user;
  }

  /**
   * Obtenir un utilisateur par ID (retourne DTO)
   */
  async getById(id: number): Promise<UserResponseDto> {
    const user = await this.findUserById(id);
    if (!user) {
      throw new NotFoundException(`Utilisateur avec ID ${id} introuvable`);
    }
    return this.buildUserResponse(user);
  }

  /**
   * Lister tous les utilisateurs avec pagination
   */
  async getAllUsers(
    query: GetUsersDto,
    structureId?: string,
  ): Promise<PaginatedResponse<UserResponseDto>> {
    const { limit = 10, page = 1, search, sort = 'DESC' } = query;
    const skip = (page - 1) * limit;

    const queryBuilder = this.userRepo
      .createQueryBuilder('user')
      .where('user.isDeleted = :isDeleted', { isDeleted: false })
      .andWhere('user.isActive = :isActive', { isActive: true });

    if (structureId) {
      queryBuilder.andWhere('user.publicId = :structureId', { structureId });
    }

    if (search) {
      queryBuilder.andWhere(
        '(user.email ILIKE :search OR user.username ILIKE :search OR user.legalName ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const sortOrder = query.sort === 'ASC' ? 'ASC' : 'DESC';
    queryBuilder.orderBy('user.createdAt', sortOrder);

    const [users, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: users.map((user) => this.toResponseDto(user)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Mettre à jour les informations de structure
   */
  async updateStructureInfo(
    userId: number,
    dto: UpdateStructureDto,
    membershipId?: string,
    request?: any,
  ): Promise<UserResponseDto> {
    this.logger.log(
      `Mise à jour des informations de structure pour user ${userId}`,
    );

    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException(`Structure avec ID ${userId} introuvable`);
    }

    // Sauvegarder l'état AVANT modification pour l'audit
    const oldData: Record<string, any> = {
      legalName: user.legalName,
      phone: user.phone,
      address: user.address,
      capacity: user.capacity,
      website: user.website,
      registrationNumber: user.registrationNumber,
      structureType: user.structureType,
      legalForm: user.legalForm,
    };

    // Appliquer les modifications autorisées (Protection Mass Assignment)
    Object.keys(oldData).forEach((key) => {
      if (key in dto && dto[key as keyof UpdateStructureDto] !== undefined) {
        (user as any)[key] = dto[key as keyof UpdateStructureDto];
      }
    });

    const updatedUser = await this.userRepo.save(user);

    // Audit: Enregistrer les modifications
    if (membershipId) {
      await this.auditService.logStructureUpdate(
        membershipId,
        userId,
        oldData,
        dto,
        request?.ip || request?.connection?.remoteAddress,
        request?.get('user-agent'),
      );
    }

    this.logger.log(
      `Informations de structure mises à jour pour user ${userId} (${updatedUser.legalName})`,
    );

    return this.buildUserResponse(updatedUser);
  }

  /**
   * Mettre à jour la photo de profil
   */
  async updateProfilePhoto(
    userId: number,
    photoUrl: string,
  ): Promise<UserResponseDto> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException(`Utilisateur avec ID ${userId} introuvable`);
    }

    user.profilePhoto = photoUrl;
    const updatedUser = await this.userRepo.save(user);

    this.logger.log(`Photo de profil mise à jour pour user ${userId}`);
    return this.buildUserResponse(updatedUser);
  }

  /**
   * Supprimer la photo de profil
   */
  async deleteProfilePhoto(userId: number): Promise<UserResponseDto> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException(`Utilisateur avec ID ${userId} introuvable`);
    }

    user.profilePhoto = undefined;
    const updatedUser = await this.userRepo.save(user);

    this.logger.log(`Photo de profil supprimée pour user ${userId}`);
    return this.buildUserResponse(updatedUser);
  }

  /**
   * Mettre à jour les refresh tokens
   */
  async updateRefreshTokens(
    userId: number,
    tokens: {
      currentRefreshTokenJti?: string;
      revokedRefreshTokenJtis?: string[];
      tokenRotatedAt?: Date; // ✅ CRITIQUE #2: Ajouter support tokenRotatedAt
    },
  ): Promise<void> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (tokens.currentRefreshTokenJti) {
      user.currentRefreshTokenJti = tokens.currentRefreshTokenJti;
    }
    if (tokens.revokedRefreshTokenJtis) {
      user.revokedRefreshTokenJtis = tokens.revokedRefreshTokenJtis;
    }
    if (tokens.tokenRotatedAt) {
      user.tokenRotatedAt = tokens.tokenRotatedAt; // ✅ CRITIQUE #2
    }
    await this.userRepo.save(user);
  }

  /**
   * Générer un token de réinitialisation de mot de passe
   */
  async generatePasswordResetToken(email: string): Promise<string | null> {
    const user = await this.findByEmail(email);
    if (!user) {
      // Pour des raisons de sécurité, on ne révèle pas si l'email existe
      return null;
    }

    // Générer un token sécurisé
    const resetToken = randomBytes(32).toString('hex');
    // ✅ SÉCURITÉ: Hasher le token avant stockage (si la DB est compromise, les tokens sont inutilisables)
    const hashedToken = createHash('sha256').update(resetToken).digest('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // Token valide 1 heure

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = expiresAt;
    await this.userRepo.save(user);

    this.logger.log(`Token de réinitialisation généré pour ${email}`);
    return resetToken; // Retourner le token brut (envoyé par email)
  }

  /**
   * Réinitialiser le mot de passe avec un token
   */
  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    // ✅ SÉCURITÉ: Hasher le token reçu pour le comparer au hash stocké
    const hashedToken = createHash('sha256').update(token).digest('hex');
    const user = await this.userRepo.findOne({
      where: {
        resetPasswordToken: hashedToken,
        isActive: true,
        isDeleted: false,
      },
    });

    if (!user) {
      throw new BadRequestException('Token de réinitialisation invalide');
    }

    if (!user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
      throw new BadRequestException('Token de réinitialisation expiré');
    }

    // Vérifier que le nouveau mot de passe n'a pas été utilisé récemment
    const hashedNewPassword = await this.hashService.hash(newPassword);
    // ✅ SÉCURITÉ: Utiliser bcrypt.compare (constant-time) pour l'historique
    const recentPasswords =
      (await this.historyRepo.find({
        where: { user: { id: user.id } },
        order: { changedAt: 'DESC' },
        take: 5,
      } as any)) || [];

    for (const entry of recentPasswords) {
      const matches = await bcrypt.compare(
        newPassword,
        (entry as any).hashedPassword,
      );
      if (matches) {
        throw new ConflictException(
          'Ce mot de passe a été utilisé récemment. Veuillez en choisir un autre.',
        );
      }
    }

    // Mettre à jour le mot de passe
    user.hashedPassword = hashedNewPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await this.userRepo.save(user);

    // Sauvegarder dans l'historique
    await this.savePasswordHistory(user.id, hashedNewPassword);

    this.logger.log(`Mot de passe réinitialisé pour user ${user.id}`);

    // ✅ Notification : Mot de passe réinitialisé
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId: user.id,
          type: NotificationType.PASSWORD_RESET,
          priority: NotificationPriority.HIGH,
          title: 'Mot de passe réinitialisé',
          message: 'Votre mot de passe a été réinitialisé avec succès.',
          data: { email: user.email },
        });
      } catch (notifError) {
        this.logger.error(
          'Erreur création notification reset password:',
          notifError,
        );
      }
    }

    // ✅ Audit log : Réinitialisation mot de passe
    if (this.auditService) {
      try {
        const {
          AuditAction,
          AuditResourceType,
        } = require('../audit/audit.entity');
        await this.auditService.logAsync({
          userId: user.id,
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.USER,
          resourceId: user.id,
          endpoint: '/auth/reset-password',
          httpMethod: 'POST',
          success: true,
          metadata: { action: 'password_reset' },
        });
      } catch (auditError) {
        this.logger.error('Erreur audit log reset password:', auditError);
      }
    }

    return true;
  }

  /**
   * Changer le mot de passe (pour utilisateur connecté)
   */
  async changePassword(
    userId: number,
    oldPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    // ✅ Vérifier que l'ancien mot de passe est correct
    const isOldPasswordValid = await this.hashService.compare(
      oldPassword,
      user.hashedPassword,
    );
    if (!isOldPasswordValid) {
      throw new UnauthorizedException('Ancien mot de passe incorrect');
    }

    // Hacher le nouveau mot de passe
    const hashedNewPassword = await this.hashService.hash(newPassword);

    // Vérifier si le mot de passe a été utilisé récemment
    // ✅ SÉCURITÉ: Utiliser bcrypt.compare (constant-time) au lieu de l'égalité stricte
    const recentPasswords =
      (await this.historyRepo.find({
        where: { user: { id: userId } },
      } as any)) || [];

    for (const entry of recentPasswords) {
      const matches = await bcrypt.compare(
        newPassword,
        (entry as any).hashedPassword,
      );
      if (matches) {
        throw new ConflictException(
          'Ce mot de passe a été utilisé récemment. Veuillez en choisir un autre.',
        );
      }
    }

    // Mettre à jour le mot de passe
    await this.userRepo.update(userId, {
      hashedPassword: hashedNewPassword,
    } as any);

    // Sauvegarder dans l'historique
    await this.savePasswordHistory(userId, hashedNewPassword);

    this.logger.log(`Mot de passe changé pour user ${userId}`);

    // ✅ Notification : Mot de passe changé
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId,
          type: NotificationType.PASSWORD_CHANGED,
          priority: NotificationPriority.HIGH,
          title: 'Mot de passe modifié',
          message: 'Votre mot de passe a été modifié avec succès.',
        });
      } catch (notifError) {
        this.logger.error(
          'Erreur création notification change password:',
          notifError,
        );
      }
    }

    // ✅ Audit log : Changement de mot de passe
    if (this.auditService) {
      try {
        const {
          AuditAction,
          AuditResourceType,
        } = require('../audit/audit.entity');
        await this.auditService.logAsync({
          userId,
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.USER,
          resourceId: userId,
          endpoint: '/auth/change-password',
          httpMethod: 'POST',
          success: true,
          metadata: { action: 'password_change' },
        });
      } catch (auditError) {
        this.logger.error('Erreur audit log change password:', auditError);
      }
    }
  }

  /**
   * Définir le secret 2FA pour un utilisateur
   */
  async setTwoFactorSecret(userId: number, secret: string): Promise<void> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    user.twoFactorSecret = secret;
    await this.userRepo.save(user);
  }

  /**
   * Activer l'authentification à deux facteurs
   */
  async enableTwoFactor(userId: number): Promise<void> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    user.isTwoFactorEnabled = true;
    await this.userRepo.save(user);
  }

  /**
   * Marquer l'email comme vérifié
   */
  async markEmailVerified(userId: number): Promise<void> {
    const user = await this.findUserById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // ✅ PHASE 2: Vérifier que le compte a été approuvé avant activation
    if (user.approvalStatus !== ApprovalStatus.APPROVED) {
      this.logger.warn(
        `Tentative de vérification email pour un compte non approuvé: user=${userId}, status=${user.approvalStatus}`,
      );
      throw new ForbiddenException(
        'Votre compte doit être approuvé par un administrateur avant de pouvoir vérifier votre email.',
      );
    }

    user.emailVerified = true;
    // ✅ PHASE 2: Activer le compte après vérification email
    user.isActive = true;
    await this.userRepo.save(user);
    this.logger.log(`Email vérifié et compte activé pour user ${user.id}`);

    // ✅ PHASE 2: Démarrer l'abonnement d'essai après activation
    try {
      await this.initializeTrialSubscription(userId);
      this.logger.log(`Abonnement d'essai initialisé pour user ${user.id}`);
    } catch (subError) {
      this.logger.error(
        `Échec initialisation abonnement pour user ${user.id}: ${subError instanceof Error ? subError.message : String(subError)}`,
      );
      // Ne pas bloquer l'activation si l'abonnement échoue
    }
  }

  /**
   * Vérifie si un token JWT est révoqué
   * ✅ CRITIQUE #8: Vérification de révocation des tokens
   */
  async isTokenRevoked(userId: number, jti: string): Promise<boolean> {
    try {
      const user = await this.userRepo.findOne({
        where: { id: userId },
        select: ['id', 'revokedRefreshTokenJtis', 'currentRefreshTokenJti'],
      });

      if (!user) {
        return true; // Utilisateur inexistant = token invalide
      }

      // Vérifier si le jti est dans la liste des tokens révoqués
      return (user.revokedRefreshTokenJtis || []).includes(jti);
    } catch (error) {
      this.logger.error('Erreur lors de la vérification de révocation:', error);
      return true; // En cas d'erreur, considérer comme révoqué (fail-secure)
    }
  }

  /**
   * Sauvegarder le mot de passe dans l'historique
   */
  private async savePasswordHistory(
    userId: number,
    hashedPassword: string,
  ): Promise<void> {
    // Use save directly to be compatible with test mocks that may not implement .create()
    await this.historyRepo.save({
      user: { id: userId } as User,
      hashedPassword,
    } as any);

    // Garder seulement les 5 derniers mots de passe
    const allHistory =
      (await this.historyRepo.find({
        where: { user: { id: userId } },
      } as any)) || [];

    if (allHistory.length > 5) {
      const toDelete = allHistory.slice(5);
      await this.historyRepo.remove(toDelete);
    }
  }

  private async initializeTrialSubscription(userId: number): Promise<void> {
    const existingSubscription = await this.subscriptionRepo.findOne({
      where: { userId },
      select: ['id'],
    });

    if (existingSubscription) {
      return;
    }

    const now = new Date();
    const trialEnd = new Date(now);
    trialEnd.setDate(trialEnd.getDate() + DEFAULT_TRIAL_DAYS);

    const subscription = this.subscriptionRepo.create({
      userId,
      status: SubscriptionStatus.TRIALING,
      paymentProvider: SubscriptionPaymentProvider.MANUAL,
      trialStart: now,
      trialEnd,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
      billingCycle: SubscriptionBillingCycle.MONTHLY,
    });

    applyPlanConfig(subscription, PlanType.FREE);

    try {
      await this.subscriptionRepo.save(subscription);
    } catch (error) {
      this.logger.error(
        `Impossible d'initialiser l'abonnement trial pour user=${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new InternalServerErrorException(
        "Impossible d'initialiser l'abonnement d'essai.",
      );
    }
  }

  /**
   * Convertir User en UserResponseDto
   */
  async getSubscriptionSummary(userId: number) {
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      return undefined;
    }

    ensureSubscriptionDefaults(subscription);

    return {
      plan: subscription.planType,
      planType: subscription.planType,
      status: subscription.status,
      billingCycle: subscription.billingCycle,
      daysRemaining: subscription.getDaysRemaining(),
      currentPeriodStart: subscription.currentPeriodStart ?? null,
      currentPeriodEnd: subscription.currentPeriodEnd ?? null,
      modulesEnabled: subscription.getNormalizedModulesEnabled(),
    };
  }

  private async buildUserResponse(user: User): Promise<UserResponseDto> {
    const subscription = await this.getSubscriptionSummary(user.id);
    return this.toResponseDto(user, subscription);
  }

  private toResponseDto(
    user: User,
    subscription?: Record<string, any>,
  ): UserResponseDto {
    return plainToInstance(
      UserResponseDto,
      { ...user, subscription },
      {
        excludeExtraneousValues: true,
      },
    );
  }
}
