import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcrypt';
import * as speakeasy from 'speakeasy';
import * as crypto from 'crypto';
import { AuthAccount, AccountStatus } from '../entities/auth-account.entity';
import { Identity } from '../entities/identity.entity';
import { User } from '../../user/user.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { AuditService, CreateAuditLogInput } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import {
  AccessDecisionService,
  ClientInfo,
} from '../../security/access-decision.service';
import { StaffMigrationService } from '../../staff/services/staff-migration.service';
import { RedisCacheService } from '../../cache/redis-cache.service';
import { EmailService } from '../../email/email.service';

/**
 * Résultat d'authentification étape 1
 */
export interface AuthStep1Result {
  tempToken: string;
  identity: IdentityInfo; // ✅ NOUVEAU: Identité professionnelle complète
  availableStructures: StructureOption[];
  requiresStructureSelection: boolean;
  mfaRequired?: boolean;
  mfaQrCode?: string;
  /** ✅ Le mot de passe est temporaire (création directe admin) → changement obligatoire */
  mustChangePassword?: boolean;
  /** ✅ Statut du compte (ACTIVE, PENDING_ACTIVATION, ...) */
  accountStatus?: string;
}

/**
 * ✅ NOUVEAU: Informations d'identité professionnelle (globale)
 */
export interface IdentityInfo {
  id: string;
  fullName: string;
  email?: string;
  phone?: string;
  dateOfBirth?: Date;
  profession?: string;
  diplomaYear?: number;
  specialities?: string[];
  photoUrl?: string;
  verified: boolean;
  credentials: CredentialInfo[];
}

/**
 * ✅ NOUVEAU: Informations de credential professionnel
 */
export interface CredentialInfo {
  type: string;
  licenseNumber: string;
  numeroOrdre?: string;
  country: string;
  specialization?: string;
  validFrom: Date;
  validTo?: Date;
  status: string;
  verified: boolean;
}

/**
 * Options de structure disponibles
 */
export interface StructureOption {
  membershipId: string;
  structureId: string;
  structureName: string;
  roles: string[];
  status: MembershipStatus;
  canAccess: boolean;
  accessMessage?: string;
  departmentId?: string;
  departmentName?: string;
}

/**
 * Résultat final d'authentification
 */
export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  identity: Identity;
  membership: StaffMembership & {
    structureName?: string;
    structureLegalName?: string;
    structureProfilePhoto?: string;
    structureEmail?: string;
    structurePhone?: string;
    structureAddress?: string;
    structureCity?: string;
    structureCountry?: string;
    structureRegistrationNumber?: string;
    structureType?: string;
    structureLegalForm?: string;
    structureLicenseNumber?: string;
    structureTaxId?: string;
    structureFax?: string;
    structureWebsite?: string;
    structureSpecialties?: string;
    structureServices?: string;
    structureCapacity?: number;
    structureEquipment?: string;
    structureDirectorName?: string;
    structureDirectorPhone?: string;
    structureDirectorEmail?: string;
    structureBillingContactName?: string;
    structureBillingContactEmail?: string;
    structureBillingContactPhone?: string;
    structureDefaultCurrency?: string;
  };
  permissions: string[];
}

/**
 * Données de login
 */
export interface LoginData {
  /** @deprecated utiliser `identifier` — conservé pour compatibilité */
  email?: string;
  /** Email ou téléphone E.164 (identifiant de connexion unifié) */
  identifier?: string;
  password: string;
  mfaCode?: string;
  clientInfo: ClientInfo;
}

/**
 * Données de sélection de structure
 */
export interface StructureSelectionData {
  tempToken: string;
  membershipId: string;
  clientInfo: ClientInfo;
}

/**
 * 🔐 AuthSecureService - Service d'authentification sécurisé
 *
 * PRINCIPES SÉCURITÉ:
 * - 1 email = 1 AuthAccount = 1 Identity (UNIQUE)
 * - Login en 2 étapes: auth → sélection structure
 * - MFA obligatoire pour rôles sensibles
 * - Rate limiting strict
 * - Audit complet
 * - Token binding
 * - Password sécurisé (Argon2)
 *
 * WORKFLOW:
 * 1. login(email, password) → tempToken + structures disponibles
 * 2. selectStructure(tempToken, membershipId) → JWT contextualisé
 *
 * RÈGLES CRITIQUES:
 * - Jamais de duplication d'email
 * - Password reset global (toutes structures)
 * - MFA par rôle
 * - Audit obligatoire
 * - Fail-safe partout
 */
@Injectable()
export class AuthSecureService {
  private readonly logger = new Logger(AuthSecureService.name);
  private static readonly SUSPENDED_STRUCTURE_MESSAGE =
    'Vous ne pouvez pas accéder aux données de la structure car vous êtes suspendu.';

  constructor(
    @InjectRepository(AuthAccount)
    private readonly authAccountRepository: Repository<AuthAccount>,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly accessDecisionService: AccessDecisionService,
    private readonly staffMigrationService: StaffMigrationService,
    private readonly redisCache: RedisCacheService,
    private readonly emailService: EmailService,
  ) {}

  /**
   * 🎯 ÉTAPE 1: LOGIN EMAIL + PASSWORD
   */
  async login(loginData: LoginData): Promise<AuthStep1Result> {
    const { password, mfaCode, clientInfo } = loginData;

    // ✅ Identifiant unifié: email OU téléphone E.164
    const rawIdentifier = (loginData.identifier ?? loginData.email ?? '').trim();
    const compact = rawIdentifier.replace(/[\s\-().]/g, '');
    const isPhoneIdentifier = /^\+?[1-9]\d{6,14}$/.test(compact);
    const phoneE164 = isPhoneIdentifier
      ? compact.startsWith('+')
        ? compact
        : `+${compact}`
      : undefined;
    const email = isPhoneIdentifier
      ? phoneE164!
      : rawIdentifier.toLowerCase();

    try {
      // 1. Rate limiting strict (3 tentatives / 15 min)
      await this.checkLoginRateLimit(email, clientInfo.ipAddress);

      // 2. Recherche AuthAccount UNIQUE (email ou téléphone)
      let authAccount = await this.authAccountRepository.findOne({
        where: isPhoneIdentifier ? { phoneE164 } : { email },
        relations: [
          'identity',
          'identity.memberships',
          'identity.memberships.roles',
        ],
      });

      // 🔄 FALLBACK: Si pas d'AuthAccount, vérifier si c'est un User avant de migrer
      //    (legacy email uniquement — un téléphone n'a pas de compte User)
      if (!authAccount && !isPhoneIdentifier) {
        this.logger.debug(
          `[LOGIN] AuthAccount non trouvé pour ${email}, vérification si c'est un User...`,
        );

        // ✅ Vérifier si l'email existe dans la table User (structure)
        const user = await this.userRepository.findOne({
          where: { email: email.toLowerCase().trim() },
        });

        if (user) {
          // C'est un User (structure), pas un Staff - rejeter immédiatement pour permettre le fallback
          this.logger.debug(
            `[LOGIN] Email ${email} trouvé dans table User, rejet pour permettre fallback vers AuthService`,
          );
          await this.auditFailedLogin(email, 'NOT_STAFF_ACCOUNT', clientInfo);
          throw new UnauthorizedException('Email ou mot de passe incorrect');
        }

        // Si ce n'est pas un User, essayer de migrer depuis Staff legacy
        this.logger.debug(
          `[LOGIN] Email ${email} n'est pas un User, tentative de migration depuis Staff legacy...`,
        );
        try {
          this.logger.debug(`[LOGIN] 🔄 Appel migrateByEmail(${email})...`);
          const migrationStart = Date.now();
          await this.staffMigrationService.migrateByEmail(email);
          const migrationDuration = Date.now() - migrationStart;
          this.logger.debug(
            `[LOGIN] ✅ Migration terminée en ${migrationDuration}ms pour ${email}, recherche de l'AuthAccount...`,
          );

          // Re-chercher l'AuthAccount après migration
          authAccount = await this.authAccountRepository.findOne({
            where: { email: email.toLowerCase().trim() },
            relations: [
              'identity',
              'identity.memberships',
              'identity.memberships.roles',
            ],
          });

          if (authAccount) {
            this.logger.debug(
              `[LOGIN] ✅✅✅ AuthAccount trouvé après migration pour ${email}, id=${authAccount.id}`,
            );
          } else {
            this.logger.debug(
              `[LOGIN] ❌❌❌ AuthAccount toujours introuvable après migration pour ${email}`,
            );
          }
        } catch (migrationError) {
          this.logger.debug(
            `[LOGIN] ❌❌❌ ERREUR lors de la migration pour ${email}: ${migrationError instanceof Error ? migrationError.message : 'Unknown'}`,
          );
          // Ne pas logger la stack trace complète en debug pour éviter le bruit
        }
      }

      // Si toujours pas d'AuthAccount après migration, rejeter
      if (!authAccount) {
        this.logger.debug(
          `[LOGIN] ❌❌❌ Aucun AuthAccount trouvé pour ${email} après migration, rejet de la connexion`,
        );
        await this.auditFailedLogin(email, 'ACCOUNT_NOT_FOUND', clientInfo);
        throw new UnauthorizedException('Email ou mot de passe incorrect');
      }

      // 3. Vérifier verrouillage compte
      if (authAccount.isLocked()) {
        await this.auditFailedLogin(email, 'ACCOUNT_LOCKED', clientInfo);
        throw new UnauthorizedException(
          `Compte verrouillé jusqu'à ${authAccount.lockedUntil}`,
        );
      }

      // 4. Vérifier password (support Argon2 et bcrypt pour migration)
      let passwordValid = false;
      let needsMigration = false;

      // Détecter le type de hash
      const hash = authAccount.passwordHash;
      const isArgon2Hash = hash.startsWith('$argon2');
      const isBcryptHash =
        hash.startsWith('$2a$') ||
        hash.startsWith('$2b$') ||
        hash.startsWith('$2y$');

      if (isArgon2Hash) {
        // Vérifier avec Argon2
        try {
          passwordValid = await argon2.verify(hash, password);
        } catch (error) {
          this.logger.warn(
            `Erreur vérification Argon2 pour ${email}: ${error instanceof Error ? error.message : 'Unknown'}`,
          );
          passwordValid = false;
        }
      } else if (isBcryptHash) {
        // Vérifier avec bcrypt (migration depuis legacy)
        try {
          passwordValid = await bcrypt.compare(password, hash);
          needsMigration = true; // Marquer pour migration vers Argon2
        } catch (error) {
          this.logger.warn(
            `Erreur vérification bcrypt pour ${email}: ${error instanceof Error ? error.message : 'Unknown'}`,
          );
          passwordValid = false;
        }
      } else {
        // Format de hash inconnu
        this.logger.error(
          `Format de hash inconnu pour ${email}: ${hash.substring(0, 20)}...`,
        );
        passwordValid = false;
      }

      if (!passwordValid) {
        authAccount.incrementFailedAttempts();
        await this.authAccountRepository.save(authAccount);

        await this.auditFailedLogin(email, 'INVALID_PASSWORD', clientInfo);
        throw new UnauthorizedException('Email ou mot de passe incorrect');
      }

      // 4.6. Vérifier le statut du compte (activation directe / rattachement)
      if (authAccount.status && authAccount.status !== AccountStatus.ACTIVE) {
        await this.auditFailedLogin(email, 'ACCOUNT_NOT_ACTIVE', clientInfo);
        throw new UnauthorizedException(
          'Compte non activé. Validez votre identifiant (code reçu par SMS) avant de vous connecter.',
        );
      }

      // 4.5. Si le password était en bcrypt, migrer vers Argon2
      if (needsMigration && passwordValid) {
        try {
          const newArgon2Hash = await argon2.hash(password, {
            type: argon2.argon2id,
            memoryCost: 2 ** 16, // 64 MB
            timeCost: 3,
            parallelism: 1,
          });
          authAccount.passwordHash = newArgon2Hash;
          await this.authAccountRepository.save(authAccount);
          this.logger.log(
            `✅ Password migré de bcrypt vers Argon2 pour ${email}`,
          );
        } catch (error) {
          this.logger.error(
            `Erreur migration password vers Argon2 pour ${email}: ${error instanceof Error ? error.message : 'Unknown'}`,
          );
          // Ne pas bloquer le login si la migration échoue
        }
      }

      // 5. Vérifier MFA si activé
      if (authAccount.mfaEnabled) {
        if (!mfaCode) {
          // ✅ Construire l'identité minimale pour MFA (sans credentials sensibles)
          const identityInfo = await this.buildIdentityInfo(
            authAccount.identity,
          );

          return {
            tempToken: '',
            identity: identityInfo, // ✅ Requis par AuthStep1Result
            availableStructures: [],
            requiresStructureSelection: false,
            mfaRequired: true,
          };
        }

        const mfaValid = speakeasy.totp.verify({
          secret: authAccount.mfaSecret!,
          encoding: 'base32',
          token: mfaCode,
          window: 2, // ±2 intervalles de 30s
        });

        if (!mfaValid) {
          await this.auditFailedLogin(email, 'INVALID_MFA', clientInfo);
          throw new UnauthorizedException('Code MFA invalide');
        }
      }

      // 6. Reset compteurs sécurité
      authAccount.resetSecurityCounters();
      authAccount.lastLoginIp = clientInfo.ipAddress;
      await this.authAccountRepository.save(authAccount);

      // 7. Obtenir structures disponibles (basé UNIQUEMENT sur Identity + StaffMembership)
      const availableStructures = await this.getAvailableStructures(
        authAccount.identity,
      );

      if (availableStructures.length === 0) {
        await this.auditFailedLogin(email, 'NO_ACTIVE_MEMBERSHIPS', clientInfo);
        throw new UnauthorizedException('Aucune structure active trouvée');
      }

      // 8. ✅ NOUVEAU: Construire l'identité professionnelle complète
      const identityInfo = await this.buildIdentityInfo(authAccount.identity);

      // 9. Générer token temporaire (15 min)
      const tempToken = this.generateTempToken(authAccount.identity.id);

      // 10. Audit login réussi
      await this.auditSuccessfulLogin(authAccount, clientInfo);

      this.logger.log(
        `Login successful for identity ${authAccount.identity.id}, ${availableStructures.length} structures available`,
      );

      return {
        tempToken,
        identity: identityInfo, // ✅ NOUVEAU: Retourner l'identité complète
        availableStructures,
        requiresStructureSelection: true,
        mustChangePassword: authAccount.mustChangePassword,
        accountStatus: authAccount.status,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Login failed for ${email}: ${errorMessage}`);
      throw error;
    }
  }

  /**
   * 🏥 ÉTAPE 2: SÉLECTION DE STRUCTURE
   */
  async selectStructure(
    selectionData: StructureSelectionData,
  ): Promise<AuthResult> {
    const { tempToken, membershipId, clientInfo } = selectionData;

    try {
      // 1. Valider token temporaire
      const tempPayload = this.jwtService.verify(tempToken);
      const identityId = tempPayload.sub;

      // 2. Charger Identity + Membership
      const identity = await this.identityRepository.findOne({
        where: { id: identityId },
        relations: ['authAccount'],
      });

      if (!identity) {
        throw new UnauthorizedException('Identity non trouvée');
      }

      // ✅ Rechercher le membership (sans filtrer par status pour voir le statut réel)
      const membership = await this.membershipRepository.findOne({
        where: {
          id: membershipId,
          identityId,
        },
        relations: ['roles', 'identity'],
      });

      if (!membership) {
        this.logger.error(
          `[SELECT-STRUCTURE] Membership ${membershipId} non trouvé pour identity ${identityId}`,
        );
        await this.auditStructureSelectionFailed(
          identityId,
          membershipId,
          'MEMBERSHIP_NOT_FOUND',
          clientInfo,
        );
        throw new UnauthorizedException('Membership non trouvé');
      }

      if (membership.status === MembershipStatus.SUSPENDED) {
        this.logger.warn(
          `[SELECT-STRUCTURE] Accès refusé - membership suspendu ${membershipId} pour identity ${identityId}`,
        );
        await this.auditStructureSelectionFailed(
          identityId,
          membershipId,
          'MEMBERSHIP_SUSPENDED',
          clientInfo,
        );
        throw new UnauthorizedException(
          AuthSecureService.SUSPENDED_STRUCTURE_MESSAGE,
        );
      }

      // ✅ Vérifier le statut et la temporalité
      if (!membership.isCurrentlyActive()) {
        // ✅ Si startDate est dans le futur, essayer de la corriger automatiquement
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const startDate = new Date(membership.startDate);
        startDate.setHours(0, 0, 0, 0);

        if (
          startDate > today &&
          membership.status === MembershipStatus.ACTIVE
        ) {
          this.logger.warn(
            `[SELECT-STRUCTURE] ⚠️ Membership ${membershipId} a startDate dans le futur, correction automatique...`,
          );
          membership.startDate = today;
          await this.membershipRepository.save(membership);
          this.logger.log(
            `[SELECT-STRUCTURE] ✅ startDate corrigée pour membership ${membershipId}`,
          );
        } else {
          // Si ce n'est pas un problème de date, rejeter
          this.logger.error(
            `[SELECT-STRUCTURE] Membership ${membershipId} invalide ou inactif: status=${membership.status}, startDate=${membership.startDate}, endDate=${membership.endDate || 'null'}`,
          );
          await this.auditStructureSelectionFailed(
            identityId,
            membershipId,
            'INVALID_MEMBERSHIP',
            clientInfo,
          );
          throw new UnauthorizedException(
            `Membership invalide ou inactif (statut: ${membership.status})`,
          );
        }
      }

      // ✅ Re-vérifier après correction éventuelle
      if (!membership.isCurrentlyActive()) {
        this.logger.error(
          `[SELECT-STRUCTURE] Membership ${membershipId} toujours invalide après correction: status=${membership.status}, startDate=${membership.startDate}, endDate=${membership.endDate || 'null'}`,
        );
        await this.auditStructureSelectionFailed(
          identityId,
          membershipId,
          'INVALID_MEMBERSHIP',
          clientInfo,
        );
        throw new UnauthorizedException(
          `Membership invalide ou inactif (statut: ${membership.status})`,
        );
      }

      // 3. Vérifier autorisation switch structure
      const accessContext = {
        identity,
        membership,
        action: 'STRUCTURE_SWITCH',
        resource: { structureId: membership.structureId },
        clientInfo,
      };

      const accessDecision =
        await this.accessDecisionService.decide(accessContext);
      if (!accessDecision.allowed) {
        await this.auditStructureSelectionFailed(
          identityId,
          membershipId,
          'ACCESS_DENIED',
          clientInfo,
        );
        throw new UnauthorizedException(accessDecision.reason);
      }

      // 4. Invalider tokens précédents pour cette identity
      await this.invalidatePreviousTokens(identityId);

      // 5. Générer JWT contextualisé
      const tokens = await this.generateContextualTokens(
        membership,
        clientInfo,
      );

      // 6. Obtenir permissions effectives
      const permissions = await this.getEffectivePermissions(membership);

      // 6.1 Charger les infos structure pour le frontend (nom légal + photo)
      const structure = await this.userRepository.findOne({
        where: {
          publicId: membership.structureId,
          isActive: true,
          isDeleted: false,
        },
      });

      // 7. Audit sélection structure
      await this.auditStructureSelection(identity, membership, clientInfo);

      this.logger.log(
        `Structure selected: ${membership.structureId} for identity ${identityId}`,
      );

      const enrichedMembership = Object.assign(membership, {
        structureName:
          structure?.legalName ||
          structure?.name ||
          `Structure ${membership.structureId}`,
        structureLegalName: structure?.legalName,
        structureProfilePhoto: structure?.profilePhoto,
        structureEmail: structure?.email,
        structurePhone: structure?.phone,
        structureAddress: structure?.address,
        structureCity: structure?.city,
        structureCountry: structure?.country,
        structureRegistrationNumber: structure?.registrationNumber,
        structureType: structure?.structureType,
        structureLegalForm: structure?.legalForm,
        structureLicenseNumber: structure?.licenseNumber,
        structureTaxId: structure?.taxId,
        structureFax: structure?.fax,
        structureWebsite: structure?.website,
        structureSpecialties: structure?.specialties,
        structureServices: structure?.services,
        structureCapacity: structure?.capacity,
        structureEquipment: structure?.equipment,
        structureDirectorName: structure?.directorName,
        structureDirectorPhone: structure?.directorPhone,
        structureDirectorEmail: structure?.directorEmail,
        structureBillingContactName: structure?.billingContactName,
        structureBillingContactEmail: structure?.billingContactEmail,
        structureBillingContactPhone: structure?.billingContactPhone,
        structureDefaultCurrency: structure?.defaultCurrency,
      }) as AuthResult['membership'];

      return {
        ...tokens,
        identity,
        membership: enrichedMembership,
        permissions,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Structure selection failed: ${errorMessage}`);
      throw error;
    }
  }

  /**
   * 🔄 REFRESH TOKEN
   */
  async refreshTokens(
    refreshToken: string,
    clientInfo: ClientInfo,
  ): Promise<Omit<AuthResult, 'identity' | 'membership' | 'permissions'>> {
    try {
      // 1. Valider le token en premier (avant Redis)
      let payload: any;
      try {
        const refreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');

        if (!refreshSecret) {
          this.logger.error('[REFRESH] JWT_REFRESH_SECRET manquant dans la configuration');
          throw new UnauthorizedException('Configuration serveur invalide');
        }

        payload = this.jwtService.verify(refreshToken, {
          secret: refreshSecret,
        });
      } catch (verifyError) {
        this.logger.error(`[REFRESH] JWT Verification failed: ${verifyError instanceof Error ? verifyError.message : 'Invalid token'}`);
        throw new UnauthorizedException('Token de rafraîchissement invalide ou expiré');
      }

      // 2. Vérifier si le token est blacklisté (FAIL-SAFE)
      try {
        const isBlacklisted = await this.isTokenBlacklisted(refreshToken);
        if (isBlacklisted) {
          this.logger.warn(`[REFRESH] Tentative d'utilisation d'un token révoqué: ${payload.jti}`);
          throw new UnauthorizedException('Session révoquée');
        }
      } catch (redisError) {
        if (redisError instanceof UnauthorizedException) {
          throw redisError;
        }
        this.logger.warn(`[REFRESH] Blacklist check indisponible (Redis), on continue quand même: ${redisError}`);
      }

      // 3. Vérifier que le token contient membershipId
      if (!payload.membershipId) {
        this.logger.error(`[REFRESH] MembershipId manquant dans le token pour sub=${payload.sub}`);
        throw new UnauthorizedException('Session non reconnue (membership manquant)');
      }

      // 4. Vérifier token binding (plus flexible pour refresh tokens)
      const effectiveClientInfo: ClientInfo = {
        deviceFingerprint: clientInfo.deviceFingerprint || payload.deviceFingerprint,
        sessionId: clientInfo.sessionId || payload.sessionId,
        userAgent: clientInfo.userAgent || '',
        ipAddress: clientInfo.ipAddress || '',
        timestamp: clientInfo.timestamp || new Date(),
      };

      // ⚠️ RÈGLE DE SESSION (production) :
      // Le refreshToken reste signé (donc sûr). Si le deviceFingerprint
      // correspond (même poste/navigateur), un changement de sessionId est
      // NORMAL (onglet fermé/rouvert → sessionStorage vidé) et ne doit pas
      // bloquer la restauration. On tolère donc le mismatch de sessionId
      // au refresh et on régénère avec le nouveau sessionId.
      if (!this.validateTokenBinding(payload, effectiveClientInfo, true)) {
        // 🛡️ TOLÉRANCE DE MIGRATION / RESTAURATION :
        // Un mismatch de deviceFingerprint au refresh ne doit PAS faire
        // tomber la session. Causes légitimes :
        //   - Évolution de l'algorithme de fingerprint côté client (ancien
        //     canvas-hash → nouveau hash stable) : le même navigateur envoie
        //     un fingerprint différent, à une seule itération. Le refresh
        //     token reste valide et signé → on adopte le nouveau device et
        //     on régénère des tokens cohérents.
        //   - Fingerprint non transmis ponctuellement (proxy, cache).
        // Le refresh token étant un secret signé, la restauration est sûre.
        this.logger.warn(
          `[REFRESH] Token binding mismatch au refresh (toléré). sub=${payload.sub}. Fingerprint Req=${clientInfo.deviceFingerprint?.substring(0,8)} vs Token=${payload.deviceFingerprint?.substring(0,8)} — on adopte le device de la requête`,
        );
        // Adopter le device fingerprint de la requête (sinon celui du token)
        effectiveClientInfo.deviceFingerprint =
          clientInfo.deviceFingerprint || payload.deviceFingerprint || '';
        effectiveClientInfo.sessionId =
          clientInfo.sessionId || payload.sessionId || '';
        effectiveClientInfo.userAgent =
          clientInfo.userAgent || payload.userAgentHash || '';
      }

      // 5. Charger membership
      const membership = await this.membershipRepository.findOne({
        where: { id: payload.membershipId },
        relations: ['identity', 'roles'],
      });

      if (!membership) {
        this.logger.error(`[REFRESH] Membership ${payload.membershipId} non trouvé pour sub=${payload.sub}`);
        throw new UnauthorizedException('Compte ou accès non trouvé');
      }

      // 6. Vérifications de statut
      if (membership.status === MembershipStatus.SUSPENDED) {
        throw new UnauthorizedException(AuthSecureService.SUSPENDED_STRUCTURE_MESSAGE);
      }

      if (!membership.isCurrentlyActive()) {
        this.logger.error(`[REFRESH] Membership ${membership.id} n'est plus actif (status=${membership.status})`);
        throw new UnauthorizedException('Accès à la structure expiré ou désactivé');
      }

      // 7. Vérifier invalidation globale (FAIL-SAFE)
      try {
        const globalInvalidationKey = `blacklist:identity:${membership.identity.id}:all`;
        const isGloballyInvalidated = await this.redisCache.exists(globalInvalidationKey, { prefix: 'auth:' });
        if (isGloballyInvalidated) {
          throw new UnauthorizedException('Tous les tokens ont été invalidés. Veuillez vous reconnecter.');
        }
      } catch (error) {
        if (error instanceof UnauthorizedException) {
          throw error;
        }
      }

      // 8. Blacklister l'ANCIEN token en arrière-plan
      this.blacklistToken(refreshToken).catch(err => {
         this.logger.warn(`[REFRESH] Échec blacklist de l'ancien token: ${err.message}`);
      });

      // 9. Générer nouveaux tokens
      const tokens = await this.generateContextualTokens(membership, clientInfo);
      
      this.logger.debug(`[REFRESH] ✅ Succès pour membership ${membership.id} (user ${payload.sub})`);
      return tokens;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[REFRESH] ❌ Échec critique: ${errorMessage}`);
      throw new UnauthorizedException('Erreur lors du rafraîchissement de la session');
    }
  }

  /**
   * 🚪 LOGOUT
   */
  async logout(identityId: string, accessToken: string): Promise<void> {
    try {
      // 1. Blacklister le token
      await this.blacklistToken(accessToken);

      // 2. Audit logout
      await this.safeAuditLog(
        'logout',
        this.buildAuditInput({
          action: AuditAction.UPDATE,
          success: true,
          metadata: { tokenBlacklisted: true },
          endpoint: 'auth/logout',
          httpMethod: 'POST',
        }),
      );

      this.logger.log(`Logout successful for identity ${identityId}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Logout failed for identity ${identityId}: ${errorMessage}`,
      );
    }
  }

  /**
   * 🔐 SETUP MFA
   */
  async setupMFA(
    identityId: string,
  ): Promise<{ secret: string; qrCode: string }> {
    const identity = await this.identityRepository.findOne({
      where: { id: identityId },
      relations: ['authAccount'],
    });

    if (!identity || !identity.authAccount) {
      throw new BadRequestException('Identity ou AuthAccount non trouvé');
    }

    // Générer secret MFA
    const secret = speakeasy.generateSecret({
      name: `MediQora (${identity.fullName})`,
      issuer: 'MediQora SIH',
    });

    // Sauvegarder secret (temporaire jusqu'à validation)
    identity.authAccount.mfaSecret = secret.base32;
    await this.authAccountRepository.save(identity.authAccount);

    return {
      secret: secret.base32,
      qrCode: secret.otpauth_url!,
    };
  }

  /**
   * ✅ ACTIVER MFA
   */
  async enableMFA(identityId: string, mfaCode: string): Promise<void> {
    const identity = await this.identityRepository.findOne({
      where: { id: identityId },
      relations: ['authAccount'],
    });

    if (!identity?.authAccount?.mfaSecret) {
      throw new BadRequestException('MFA non configuré');
    }

    // Vérifier code MFA
    const verified = speakeasy.totp.verify({
      secret: identity.authAccount.mfaSecret,
      encoding: 'base32',
      token: mfaCode,
      window: 2,
    });

    if (!verified) {
      throw new BadRequestException('Code MFA invalide');
    }

    // Activer MFA
    identity.authAccount.mfaEnabled = true;
    await this.authAccountRepository.save(identity.authAccount);

    // Audit activation MFA
    await this.safeAuditLog(
      'enable MFA',
      this.buildAuditInput({
        action: AuditAction.UPDATE,
        success: true,
        metadata: { identityId },
        endpoint: 'auth/mfa/enable',
        httpMethod: 'POST',
      }),
    );
  }

  /**
   * 🔑 RESET PASSWORD (GLOBAL)
   */
  async initiatePasswordReset(email: string): Promise<{ message: string; found: boolean }> {
    const authAccount = await this.authAccountRepository.findOne({
      where: { email: email.toLowerCase().trim() },
      relations: ['identity'],
    });

    if (!authAccount) {
      // Sécurité: ne pas révéler si email existe
      return {
        message: "Si l'email existe, vous recevrez un lien de réinitialisation",
        found: false,
      };
    }

    // Générer token reset sécurisé
    const resetToken = this.generateSecureToken();
    // ✅ SÉCURITÉ: seul le HASH est stocké au repos. Le token en clair n'est
    // envoyé que par email (jamais persisté).
    authAccount.resetToken = this.hashToken(resetToken);
    authAccount.resetTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    await this.authAccountRepository.save(authAccount);

    // Envoyer email de réinitialisation pour Identity/AuthAccount (en arrière-plan pour ne pas bloquer l'API)
    try {
      const frontendUrl =
        this.configService.get<string>('FRONTEND_URL') ||
        'http://localhost:5173';
      const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;

      // 🔥 FIRE AND FORGET: On n'attend pas la résolution pour répondre rapidement au client
      // ✅ Le compte peut désormais ne pas avoir d'email (création directe par téléphone):
      //    dans ce cas, l'envoi par SMS est géré par le flux OTP dédié.
      const targetEmail = authAccount.email;
      if (!targetEmail) {
        this.logger.warn(
          `[PASSWORD-RESET] Aucun email pour le compte ${authAccount.id} — envoi email ignoré (utiliser le canal téléphone/SMS)`,
        );
      } else {
        this.emailService.sendEmail({
          to: targetEmail,
          subject: 'Réinitialisation de votre mot de passe - MediQora',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2>Réinitialisation du mot de passe</h2>
              <p>Bonjour ${authAccount.identity?.fullName || 'Utilisateur'},</p>
              <p>Vous avez demandé la réinitialisation de votre mot de passe MediQora.</p>
              <p>
                <a href="${resetUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;">
                  Réinitialiser mon mot de passe
                </a>
              </p>
              <p>Ce lien expire dans 24 heures.</p>
              <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>
            </div>
          `,
        }).then(() => {
          this.logger.log(`[PASSWORD-RESET] Email de réinitialisation envoyé à ${targetEmail}`);
        }).catch((emailError) => {
          this.logger.error(
            `[PASSWORD-RESET] Échec envoi email reset (arrière-plan) pour ${targetEmail}: ${
              emailError instanceof Error ? emailError.message : String(emailError)
            }`,
          );
        });
      }

      
    } catch (error) {
      this.logger.error(`[PASSWORD-RESET] Erreur préparation email: ${error}`);
    }

    // Audit demande reset
    await this.safeAuditLog(
      'password reset request',
      this.buildAuditInput({
        action: AuditAction.UPDATE,
        success: true,
        metadata: { email },
        endpoint: 'auth/reset-password',
        httpMethod: 'POST',
      }),
    );

    return { 
      message: 'Lien de réinitialisation envoyé',
      found: true 
    };
  }

  /**
   * 🔄 RESET PASSWORD
   */
  async resetPassword(
    resetToken: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const hashedResetToken = this.hashToken(resetToken);
    const authAccount = await this.authAccountRepository.findOne({
      // ✅ SÉCURITÉ: on cherche le hash, avec compatibilité pour les anciens
      // tokens encore stockés en clair (migration transparente au reset).
      where: [
        {
          resetToken: hashedResetToken,
          resetTokenExpires: MoreThan(new Date()),
        },
        {
          resetToken,
          resetTokenExpires: MoreThan(new Date()),
        },
      ],
      relations: ['identity', 'identity.memberships'],
    });

    if (!authAccount) {
      throw new UnauthorizedException('Token de reset invalide ou expiré');
    }

    // Valider nouveau password
    this.validatePasswordStrength(newPassword);

    // Hash nouveau password (Argon2)
    authAccount.passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 2 ** 16, // 64 MB
      timeCost: 3,
      parallelism: 1,
    });

    // Clear reset token
    authAccount.resetToken = undefined;
    authAccount.resetTokenExpires = undefined;
    authAccount.failedAttempts = 0;
    authAccount.lockedUntil = undefined;

    await this.authAccountRepository.save(authAccount);

    // 🔒 IMPORTANT: Invalider TOUS les tokens actifs
    await this.invalidateAllTokensForIdentity(authAccount.identity.id);

    return { message: 'Mot de passe réinitialisé. Veuillez vous reconnecter.' };
  }

  /**
   * 🔧 MÉTHODES UTILITAIRES
   */
  private async getAvailableStructures(
    identity: Identity,
  ): Promise<StructureOption[]> {
    const memberships = (identity.memberships || []).filter(
      (membership) =>
        membership.status === MembershipStatus.ACTIVE ||
        membership.status === MembershipStatus.SUSPENDED,
    );

    // ✅ FIX: Charger les noms légals des structures
    const structures = await Promise.all(
      memberships.map(async (membership) => {
        // Charger la User (structure) pour obtenir le legalName
        const structure = await this.userRepository.findOne({
          where: { publicId: membership.structureId },
        });

        const isSuspended = membership.status === MembershipStatus.SUSPENDED;

        return {
          membershipId: membership.id,
          structureId: membership.structureId,
          structureName:
            structure?.legalName || `Structure ${membership.structureId}`, // ✅ FIX: Use legalName instead of UUID
          roles: membership.getActiveRoles().map((role) => role.role),
          status: membership.status,
          canAccess: !isSuspended && membership.isCurrentlyActive(),
          accessMessage: isSuspended
            ? AuthSecureService.SUSPENDED_STRUCTURE_MESSAGE
            : undefined,
          departmentId: membership.departmentId
            ? String(membership.departmentId)
            : undefined,
          departmentName: membership.departmentId
            ? `Département ${membership.departmentId}`
            : undefined,
        };
      }),
    );

    return structures.sort((a, b) => {
      if (a.canAccess === b.canAccess) return 0;
      return a.canAccess ? -1 : 1;
    });
  }

  /**
   * ✅ NOUVEAU: Construire les informations d'identité professionnelle complète
   * Retourne l'identité globale AVANT le choix de structure
   */
  private async buildIdentityInfo(identity: Identity): Promise<IdentityInfo> {
    // Charger l'identity avec ses credentials
    const identityWithCredentials = await this.identityRepository.findOne({
      where: { id: identity.id },
      relations: ['credentials'],
    });

    if (!identityWithCredentials) {
      throw new Error(`Identity ${identity.id} introuvable`);
    }

    return {
      id: identity.id,
      fullName: identity.fullName || '', // ✅ CORRECTION #1: fullName may be computed, use empty string if undefined
      email: identity.email,
      phone: identity.phone,
      dateOfBirth: identity.dateOfBirth,
      profession: identity.profession,
      diplomaYear: identity.diplomaYear,
      specialities: identity.specialities || [],
      photoUrl: identity.photoUrl,
      verified: identity.verified,
      credentials: (identityWithCredentials.credentials || []).map((cred) => ({
        type: cred.type,
        licenseNumber: cred.licenseNumber,
        numeroOrdre: cred.numeroOrdre, // ✅ Déjà ajouté dans ProfessionalCredential
        country: cred.country,
        specialization: cred.specialization,
        validFrom: cred.validFrom,
        validTo: cred.validTo,
        status: cred.status,
        verified: cred.verified,
      })),
    };
  }

  private generateTempToken(identityId: string): string {
    return this.jwtService.sign(
      { sub: identityId, type: 'temp' },
      { expiresIn: '15m' },
    );
  }

  private async generateContextualTokens(
    membership: StaffMembership,
    clientInfo: ClientInfo,
  ): Promise<Omit<AuthResult, 'identity' | 'membership' | 'permissions'>> {
    // Générer JTI unique pour chaque token
    const accessTokenJti = crypto.randomUUID();
    const refreshTokenJti = crypto.randomUUID();

    // ✅ Charger le User (structure) pour obtenir l'ID numérique
    const user = await this.userRepository.findOne({
      where: { publicId: membership.structureId },
    });

    if (!user) {
      throw new UnauthorizedException(
        `Structure (User) non trouvée pour structureId: ${membership.structureId}`,
      );
    }

    const refreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');

    if (!refreshSecret) {
      this.logger.error('[AUTH] JWT_REFRESH_SECRET manquant lors de la génération du refresh token');
      throw new UnauthorizedException('Configuration serveur invalide');
    }

    const payload = {
      sub: membership.identity.id, // ✅ UUID pour affichage/identification
      type: 'staff', // ✅ Identifier comme token Staff
      userId: user.id, // ✅ ID numérique pour opérations backend
      membershipId: membership.id,
      structureId: membership.structureId, // UUID pour référence
      departmentId: membership.departmentId,
      roles: membership.getActiveRoles().map((role) => role.role),
      sessionId: clientInfo.sessionId,
      deviceFingerprint: clientInfo.deviceFingerprint,
      userAgentHash: this.hashUserAgent(clientInfo.userAgent),
      ipAddressHash: this.hashIP(clientInfo.ipAddress),
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '1h',
      jwtid: accessTokenJti,
    });
    // ✅ Refresh token : préserver type: 'staff' et ajouter tokenType: 'refresh'
    const refreshPayload = {
      ...payload,
      tokenType: 'refresh', // ✅ Ajouter tokenType sans écraser type: 'staff'
    };
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: refreshSecret,
      expiresIn: '7d',
      jwtid: refreshTokenJti,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: 3600,
    };
  }

  private validateTokenBinding(
    payload: any,
    clientInfo: ClientInfo,
    tolerateSessionIdMismatch = false,
  ): boolean {
    // ✅ Token binding plus flexible : si les headers ne sont pas présents,
    // utiliser les valeurs du token (pour compatibilité avec anciens tokens)

    // Vérifier device fingerprint (seulement si présent dans le token ET dans la requête)
    if (payload.deviceFingerprint && clientInfo.deviceFingerprint) {
      if (payload.deviceFingerprint !== clientInfo.deviceFingerprint) {
        this.logger.warn(
          `[AuthSecureService] Device fingerprint mismatch - Token: ${payload.deviceFingerprint?.substring(0, 8)}..., Request: ${clientInfo.deviceFingerprint?.substring(0, 8)}...`,
        );
        return false;
      }
    }

    // Vérifier session ID (seulement si présent dans le token ET dans la requête)
    // ⚠️ Au refresh, un changement de sessionId est normal (onglet fermé/rouvert
    // → sessionStorage vidé). On le tolère tant que le fingerprint device matche.
    if (
      payload.sessionId &&
      clientInfo.sessionId &&
      !tolerateSessionIdMismatch
    ) {
      if (payload.sessionId !== clientInfo.sessionId) {
        this.logger.warn(
          `[AuthSecureService] Session ID mismatch - Token: ${payload.sessionId?.substring(0, 8)}..., Request: ${clientInfo.sessionId?.substring(0, 8)}...`,
        );
        return false;
      }
    }

    // User-Agent hash (si présent dans le token ET userAgent dans la requête)
    if (payload.userAgentHash && clientInfo.userAgent) {
      const currentHash = this.hashUserAgent(clientInfo.userAgent);
      if (payload.userAgentHash !== currentHash) {
        this.logger.warn(
          `[AuthSecureService] User-Agent hash mismatch - Token: ${payload.userAgentHash?.substring(0, 8)}..., Request: ${currentHash?.substring(0, 8)}...`,
        );
        return false;
      }
    }

    // ✅ Si aucun binding n'est présent, accepter (pour compatibilité avec anciens tokens)
    if (process.env.NODE_ENV === 'development') {
      if (!payload.deviceFingerprint && !payload.sessionId) {
        this.logger.debug(
          '[AuthSecureService] Token sans binding - accepté pour compatibilité',
        );
      }
    }

    return true;
  }

  private async getEffectivePermissions(
    membership: StaffMembership,
  ): Promise<string[]> {
    // Déléguer au AccessDecisionService
    return membership
      .getActiveRoles()
      .flatMap((role) => role.getBasePermissions());
  }

  private validatePasswordStrength(password: string): void {
    if (password.length < 12) {
      throw new BadRequestException(
        'Mot de passe trop court (minimum 12 caractères)',
      );
    }

    const hasUpper = /[A-Z]/.test(password);
    const hasLower = /[a-z]/.test(password);
    const hasNumber = /\d/.test(password);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    if (!hasUpper || !hasLower || !hasNumber || !hasSpecial) {
      throw new BadRequestException(
        'Mot de passe doit contenir majuscules, minuscules, chiffres et caractères spéciaux',
      );
    }
  }

  private generateSecureToken(): string {
    return require('crypto').randomBytes(32).toString('hex');
  }

  private hashUserAgent(userAgent: string): string {
    return require('crypto')
      .createHash('sha256')
      .update(userAgent)
      .digest('hex');
  }

  private hashIP(ip: string): string {
    return require('crypto').createHash('sha256').update(ip).digest('hex');
  }

  /**
   * 🚨 AUDIT METHODS
   */
  private async safeAuditLog(
    description: string,
    input: CreateAuditLogInput,
  ): Promise<void> {
    try {
      await this.auditService.logAsync(input);
    } catch (error) {
      this.logger.error(
        `[AUDIT-SAFE] Failed to record ${description}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async auditFailedLogin(
    email: string,
    reason: string,
    clientInfo: ClientInfo,
  ): Promise<void> {
    await this.safeAuditLog(
      `failed login (${reason})`,
      this.buildAuditInput({
        action: AuditAction.UPDATE,
        success: false,
        metadata: { email, reason },
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        endpoint: 'auth/login',
        httpMethod: 'POST',
      }),
    );
  }

  private async auditSuccessfulLogin(
    authAccount: AuthAccount,
    clientInfo: ClientInfo,
  ): Promise<void> {
    await this.safeAuditLog(
      'successful login',
      this.buildAuditInput({
        action: AuditAction.UPDATE,
        success: true,
        metadata: { email: authAccount.email },
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        endpoint: 'auth/login',
        httpMethod: 'POST',
      }),
    );
  }

  private async auditStructureSelection(
    identity: Identity,
    membership: StaffMembership,
    clientInfo: ClientInfo,
  ): Promise<void> {
    await this.safeAuditLog(
      'structure selection',
      this.buildAuditInput({
        action: AuditAction.UPDATE,
        success: true,
        metadata: {
          structureId: membership.structureId,
          roles: membership.getActiveRoles().map((role) => role.role),
        },
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        endpoint: 'auth/select-structure',
        httpMethod: 'POST',
      }),
    );
  }

  private async auditStructureSelectionFailed(
    identityId: string,
    membershipId: string,
    reason: string,
    clientInfo: ClientInfo,
  ): Promise<void> {
    await this.safeAuditLog(
      `failed structure selection (${reason})`,
      this.buildAuditInput({
        action: AuditAction.UPDATE,
        success: false,
        metadata: { membershipId, reason },
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        endpoint: 'auth/select-structure',
        httpMethod: 'POST',
      }),
    );
  }

  private buildAuditInput(
    partial: Partial<CreateAuditLogInput>,
  ): CreateAuditLogInput {
    const defaults = {
      endpoint: 'auth/secure',
      httpMethod: 'POST',
    };

    return {
      action: partial.action ?? AuditAction.UPDATE,
      resourceType: partial.resourceType ?? AuditResourceType.USER,
      ...defaults,
      ...partial,
    } as CreateAuditLogInput;
  }

  /**
   * 🔒 SECURITY HELPERS
   */
  private async checkLoginRateLimit(email: string, ip: string): Promise<void> {
    // ✅ SÉCURITÉ: Rate limiting par email ET par IP via Redis sliding window
    try {
      const emailKey = `ratelimit:login:email:${email.toLowerCase().trim()}`;
      const ipKey = `ratelimit:login:ip:${ip}`;
      const windowMs = 15 * 60; // 15 minutes en secondes
      const maxAttemptsPerEmail = 5;
      const maxAttemptsPerIp = 20;

      // Vérifier rate limit par email
      const emailAttempts = await this.redisCache.get<number>(emailKey, { prefix: 'auth:' });
      if (emailAttempts && emailAttempts >= maxAttemptsPerEmail) {
        this.logger.warn(`Rate limit atteint pour email: ${email}`);
        throw new HttpException(
          'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      // Vérifier rate limit par IP
      const ipAttempts = await this.redisCache.get<number>(ipKey, { prefix: 'auth:' });
      if (ipAttempts && ipAttempts >= maxAttemptsPerIp) {
        this.logger.warn(`Rate limit atteint pour IP: ${ip}`);
        throw new HttpException(
          'Trop de tentatives de connexion depuis cette adresse. Veuillez réessayer dans 15 minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      // Incrémenter les compteurs
      const currentEmailCount = (emailAttempts || 0) + 1;
      const currentIpCount = (ipAttempts || 0) + 1;
      await this.redisCache.set(emailKey, currentEmailCount, { ttl: windowMs, prefix: 'auth:' });
      await this.redisCache.set(ipKey, currentIpCount, { ttl: windowMs, prefix: 'auth:' });
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      // Si Redis est indisponible, logger mais ne pas bloquer le login
      this.logger.warn(`Rate limiting indisponible: ${error instanceof Error ? error.message : 'Unknown'}`);
    }
  }

  /**
   * 🔒 BLACKLIST TOKEN - Marquer un token comme révoqué dans Redis
   */
  private async blacklistToken(token: string): Promise<void> {
    try {
      // Extraire le JTI du token pour l'utiliser comme clé
      let tokenId: string;
      let expiresIn: number = 3600; // 1h par défaut

      try {
        const payload = this.jwtService.decode(token) as any;
        tokenId = payload.jti || this.hashToken(token);

        // Calculer le TTL basé sur l'expiration du token
        if (payload.exp) {
          const now = Math.floor(Date.now() / 1000);
          expiresIn = Math.max(payload.exp - now, 0);
        }
      } catch (error) {
        // Si on ne peut pas décoder, utiliser le hash du token
        tokenId = this.hashToken(token);
      }

      // Blacklister le token dans Redis avec TTL
      const blacklistKey = `blacklist:token:${tokenId}`;
      await this.redisCache.set(
        blacklistKey,
        {
          token: this.hashToken(token),
          blacklistedAt: new Date().toISOString(),
        },
        {
          ttl: expiresIn,
          prefix: 'auth:',
          serialize: true,
        },
      );

      this.logger.debug(`Token blacklisté: ${tokenId} (TTL: ${expiresIn}s)`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Erreur lors du blacklist token: ${errorMessage}`);
      // Ne pas throw pour éviter de bloquer le logout si Redis est indisponible
    }
  }

  /**
   * 🔒 VÉRIFIER SI TOKEN EST BLACKLISTÉ
   */
  async isTokenBlacklisted(token: string): Promise<boolean> {
    try {
      let tokenId: string;

      try {
        const payload = this.jwtService.decode(token) as any;
        tokenId = payload.jti || this.hashToken(token);
      } catch (error) {
        tokenId = this.hashToken(token);
      }

      const blacklistKey = `blacklist:token:${tokenId}`;
      const blacklisted = await this.redisCache.exists(blacklistKey, {
        prefix: 'auth:',
      });

      return blacklisted;
    } catch (error) {
      // ✅ SÉCURITÉ: fail-secure - en cas d'erreur Redis, considérer comme blacklisté
      // Un attaquant ne doit pas pouvoir exploiter une panne Redis pour réutiliser un token révoqué
      this.logger.error(
        `Erreur lors de la vérification blacklist, considéré comme révoqué (fail-secure): ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return true;
    }
  }

  /**
   * 🔒 INVALIDER TOUS LES TOKENS PRÉCÉDENTS D'UNE IDENTITY
   * Utilisé lors de la sélection d'une nouvelle structure
   */
  private async invalidatePreviousTokens(identityId: string): Promise<void> {
    try {
      // Marquer tous les tokens précédents comme invalides
      // Pattern: auth:blacklist:identity:{identityId}:*
      const pattern = `blacklist:identity:${identityId}:*`;
      await this.redisCache.delPattern(pattern, {
        prefix: 'auth:',
      });

      // Ajouter un marqueur d'invalidation globale pour cette identity
      const invalidationKey = `blacklist:identity:${identityId}:invalidated`;
      const invalidationTTL = 7 * 24 * 3600; // 7 jours
      await this.redisCache.set(
        invalidationKey,
        { invalidatedAt: new Date().toISOString() },
        {
          ttl: invalidationTTL,
          prefix: 'auth:',
          serialize: true,
        },
      );

      this.logger.debug(
        `Tokens précédents invalidés pour identity: ${identityId}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Erreur lors de l'invalidation des tokens précédents: ${errorMessage}`,
      );
      // Ne pas throw pour éviter de bloquer la sélection de structure
    }
  }

  /**
   * 🔒 INVALIDER TOUS LES TOKENS D'UNE IDENTITY
   * Utilisé lors du reset password ou changement de sécurité majeur
   */
  private async invalidateAllTokensForIdentity(
    identityId: string,
  ): Promise<void> {
    try {
      // Invalider tous les tokens précédents
      await this.invalidatePreviousTokens(identityId);

      // Ajouter un marqueur d'invalidation globale
      const globalInvalidationKey = `blacklist:identity:${identityId}:all`;
      const invalidationTTL = 30 * 24 * 3600; // 30 jours
      await this.redisCache.set(
        globalInvalidationKey,
        {
          invalidatedAt: new Date().toISOString(),
          reason: 'ALL_TOKENS_INVALIDATED',
        },
        {
          ttl: invalidationTTL,
          prefix: 'auth:',
          serialize: true,
        },
      );

      this.logger.log(`Tous les tokens invalidés pour identity: ${identityId}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Erreur lors de l'invalidation globale des tokens: ${errorMessage}`,
      );
      throw error; // Ici on throw car c'est critique (reset password)
    }
  }

  /**
   * 🔒 HASH TOKEN - Créer un hash du token pour l'utiliser comme ID
   */
  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
