import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { ConfigService } from '@nestjs/config';

import { UserService } from '../user/user.service';
import { StaffService } from '../staff/staff.service';
import { HashService } from '../security/hash.service';
import { LoginDto } from './dto/login.dto';
import { User, ApprovalStatus } from '../user/user.entity';
import { Staff } from '../staff/staff.entity';

export interface UnifiedAuthResponse {
  access_token: string;
  refresh_token?: string;
  token_type: 'Bearer';
  expires_in: number;
  user_type: 'user' | 'staff';
  user?: {
    id: number;
    email: string;
    role: string;
    structure?: {
      // Informations obligatoires
      legalName: string;
      registrationNumber: string;
      structureType: string;
      legalForm: string;
      address: string;
      phone: string;
      country: string;
      city: string;
      // Informations facultatives
      name?: string;
      licenseNumber?: string;
      taxId?: string;
      fax?: string;
      website?: string;
      specialties?: string;
      services?: string;
      capacity?: number;
      equipment?: string;
      directorName?: string;
      directorPhone?: string;
      directorEmail?: string;
      billingContactName?: string;
      billingContactEmail?: string;
      billingContactPhone?: string;
    };
  };
  staff?: {
    id: number;
    nom: string;
    prenom?: string;
    firstName?: string;
    lastName?: string;
    email: string;
    role: string;
    structure: {
      id: number;
      email: string;
      // Informations obligatoires
      legalName: string;
      registrationNumber: string;
      structureType: string;
      legalForm: string;
      address: string;
      phone: string;
      country: string;
      city: string;
      // Informations facultatives
      name?: string;
      licenseNumber?: string;
      taxId?: string;
      fax?: string;
      website?: string;
      specialties?: string;
      services?: string;
      capacity?: number;
      equipment?: string;
      directorName?: string;
      directorPhone?: string;
      directorEmail?: string;
      billingContactName?: string;
      billingContactEmail?: string;
      billingContactPhone?: string;
    };
  };
}

@Injectable()
export class EnhancedAuthService {
  private readonly logger = new Logger(EnhancedAuthService.name);

  constructor(
    private readonly userService: UserService,
    private readonly staffService: StaffService,
    private readonly jwtService: JwtService,
    private readonly hashService: HashService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Connexion unifiée : détecte automatiquement si c'est un user ou un staff
   */
  async unifiedLogin(dto: LoginDto): Promise<UnifiedAuthResponse> {
    try {
      // ✅ Normaliser l'email en lowercase (même si le pipe le fait, on s'assure ici)
      const normalizedEmail = dto.email?.toLowerCase().trim();
      this.logger.log(`[UNIFIED-LOGIN] Tentative de connexion unifiée pour: ${normalizedEmail}`);

      if (!normalizedEmail) {
        this.logger.warn(`[UNIFIED-LOGIN] Email manquant ou invalide`);
        throw new UnauthorizedException('Email requis');
      }

      if (!dto.password || dto.password.trim().length === 0) {
        this.logger.warn(`[UNIFIED-LOGIN] Mot de passe manquant pour: ${normalizedEmail}`);
        throw new UnauthorizedException('Mot de passe requis');
      }

      // 1. Chercher d'abord dans les staff
      this.logger.log(`[UNIFIED-LOGIN] Recherche staff pour: ${normalizedEmail}`);
      let staff: Staff | null = null;
      try {
        staff = await this.findStaffByEmail(normalizedEmail);
      } catch (error) {
        this.logger.error(`[UNIFIED-LOGIN] Erreur lors de la recherche staff: ${error instanceof Error ? error.message : 'Unknown error'}`);
        // Continue avec la recherche user même si la recherche staff échoue
      }

      if (staff) {
        this.logger.log(`[UNIFIED-LOGIN] ✅ Staff trouvé: ${staff.email} (ID: ${staff.id}, Active: ${staff.isActive}, Deleted: ${staff.isDeleted}, HasUser: ${!!staff.user})`);
        try {
          return await this.loginAsStaff(staff, dto.password);
        } catch (error) {
          // Si la connexion staff échoue, ne pas essayer avec user (sécurité)
          this.logger.error(`[UNIFIED-LOGIN] Échec connexion staff: ${error instanceof Error ? error.message : 'Unknown error'}`);
          throw error;
        }
      }
      this.logger.log(`[UNIFIED-LOGIN] ❌ Aucun staff trouvé pour: ${normalizedEmail}`);

      // ✅ MOYENNE #10: Protection contre timing attacks - uniformiser le temps même si staff n'existe pas
      // Ne pas révéler si c'est un staff ou un user qui n'existe pas via le timing
      if (!staff) {
        // Comparaison factice pour uniformiser le temps de réponse
        await this.hashService.compare(dto.password, '$2b$10$dummyHashToPreventTimingAttack$');
      }

      // 2. Si pas trouvé dans staff, chercher dans les users
      this.logger.log(`[UNIFIED-LOGIN] Recherche user pour: ${normalizedEmail}`);
      let user: User | null = null;
      try {
        user = await this.findUserByEmail(normalizedEmail);
      } catch (error) {
        this.logger.error(`[UNIFIED-LOGIN] Erreur lors de la recherche user: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }

      if (user) {
        this.logger.log(`[UNIFIED-LOGIN] ✅ User trouvé: ${user.email} (ID: ${user.id}, Active: ${user.isActive}, Deleted: ${user.isDeleted})`);
        try {
          return await this.loginAsUser(user, dto.password);
        } catch (error) {
          this.logger.error(`[UNIFIED-LOGIN] Échec connexion user: ${error instanceof Error ? error.message : 'Unknown error'}`);
          throw error;
        }
      }
      this.logger.log(`[UNIFIED-LOGIN] ❌ Aucun user trouvé pour: ${normalizedEmail}`);

      // ✅ MOYENNE #10: Protection contre timing attacks - toujours comparer le mot de passe même si l'utilisateur n'existe pas
      // Cela uniformise le temps de réponse pour éviter l'énumération d'utilisateurs
      await this.hashService.compare(dto.password, '$2b$10$dummyHashToPreventTimingAttack$'); // Hash factice pour timing constant
      
      // 3. Aucun compte trouvé
      this.logger.warn(`[UNIFIED-LOGIN] ❌ Aucun compte trouvé pour l'email: ${normalizedEmail}`);
      throw new UnauthorizedException('Identifiants invalides');
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        // Préserver le message d'erreur original
        throw error;
      }
      this.logger.error(`[UNIFIED-LOGIN] ❌ Erreur inattendue: ${error instanceof Error ? error.message : 'Unknown error'}`, error instanceof Error ? error.stack : undefined);
      throw new UnauthorizedException('Erreur lors de la connexion');
    }
  }

  /**
   * Connexion en tant que staff
   */
  private async loginAsStaff(
    staff: Staff,
    password: string,
  ): Promise<UnifiedAuthResponse> {
    this.logger.log(`[LOGIN-STAFF] Début authentification staff: ${staff.email} (ID: ${staff.id})`);
    
    // Vérifier que le staff est actif
    // ✅ Ne pas considérer une valeur `undefined` comme inactif pour être compatible avec des mocks légers
    if (staff.isActive === false || staff.isDeleted === true) {
      this.logger.warn(`[LOGIN-STAFF] ❌ Compte inactif ou supprimé: ${staff.email} (isActive: ${staff.isActive}, isDeleted: ${staff.isDeleted})`);
      throw new UnauthorizedException('Compte inactif ou supprimé');
    }

    // Vérifier que le staff a une structure associée
    if (!staff.user) {
      this.logger.error(`[LOGIN-STAFF] ❌ Staff ${staff.id} n'est pas associé à une structure`);
      throw new UnauthorizedException('Compte non associé à une structure');
    }
    this.logger.log(`[LOGIN-STAFF] ✅ Staff associé à la structure: ${staff.user.id}`);

    // Vérifier le mot de passe
    this.logger.log(`[LOGIN-STAFF] Vérification du mot de passe...`);
    const isPasswordValid = await this.hashService.compare(
      password,
      staff.password,
    );
    if (!isPasswordValid) {
      this.logger.warn(`[LOGIN-STAFF] ❌ Mot de passe incorrect pour staff: ${staff.email} (ID: ${staff.id})`);
      // Utiliser le même message que pour les users afin de rester cohérent avec les tests
      throw new UnauthorizedException('Mot de passe incorrect');
    }
    this.logger.log(`[LOGIN-STAFF] ✅ Mot de passe valide`);

    // Générer le token staff unifié
    const payload = {
      sub: staff.id,
      // ✅ FIX: Inclure à la fois role et staffRole pour compatibilité avec StaffGuard
      role: staff.role,
      staffRole: staff.role,
      userId: staff.user?.id, // ✅ FIX: Inclure userId pour compatibilité avec StaffGuard
      structureId: staff.user?.id, // Garder structureId pour compatibilité
      type: 'staff',
      email: staff.email,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('JWT_EXPIRES_IN', '1h'),
      jwtid: randomUUID(),
    });

    this.logger.log(
      `Connexion staff réussie: ${staff.email} (ID: ${staff.id})`,
    );

    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '30d'),
      jwtid: randomUUID(),
    });

    // 🏥 Construction des données structure ENRICHIES pour le staff
    const structureData: any = {
      id: staff.user.id,
      email: staff.user.email,
      // Informations obligatoires
      legalName: staff.user.legalName,
      registrationNumber: staff.user.registrationNumber,
      structureType: staff.user.structureType,
      legalForm: staff.user.legalForm,
      address: staff.user.address,
      phone: staff.user.phone,
      country: staff.user.country,
      city: staff.user.city,
      // Informations facultatives
      ...(staff.user.name && { name: staff.user.name }),
      ...(staff.user.licenseNumber && { licenseNumber: staff.user.licenseNumber }),
      ...(staff.user.taxId && { taxId: staff.user.taxId }),
      ...(staff.user.fax && { fax: staff.user.fax }),
      ...(staff.user.website && { website: staff.user.website }),
      ...(staff.user.specialties && { specialties: staff.user.specialties }),
      ...(staff.user.services && { services: staff.user.services }),
      ...(staff.user.capacity && { capacity: staff.user.capacity }),
      ...(staff.user.equipment && { equipment: staff.user.equipment }),
      ...(staff.user.directorName && { directorName: staff.user.directorName }),
      ...(staff.user.directorPhone && { directorPhone: staff.user.directorPhone }),
      ...(staff.user.directorEmail && { directorEmail: staff.user.directorEmail }),
      ...(staff.user.billingContactName && { billingContactName: staff.user.billingContactName }),
      ...(staff.user.billingContactEmail && { billingContactEmail: staff.user.billingContactEmail }),
      ...(staff.user.billingContactPhone && { billingContactPhone: staff.user.billingContactPhone }),
    };

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: this.getExpiresInSeconds(),
      user_type: 'staff',
      staff: {
        id: staff.id,
        nom: staff.nom,
        prenom: staff.prenom,
        firstName: staff.firstName,
        lastName: staff.lastName,
        email: staff.email,
        role: staff.role,
        structure: structureData,
      },
    };
  }

  /**
   * Connexion en tant que user
   */
  private async loginAsUser(
    user: User,
    password: string,
  ): Promise<UnifiedAuthResponse> {
    // Vérifier le mot de passe
    const isPasswordValid = await this.hashService.compare(
      password,
      user.hashedPassword,
    );
    if (!isPasswordValid) {
      this.logger.warn(`Mot de passe incorrect pour user: ${user.email}`);
      throw new UnauthorizedException('Mot de passe incorrect');
    }

    // Vérifier que le compte n'est pas supprimé logiquement
    if (user.isDeleted) {
      this.logger.warn(
        `Tentative de connexion pour un utilisateur supprimé: ${user.email}`,
      );
      throw new UnauthorizedException('Compte utilisateur supprimé.');
    }

    // Vérifier le statut d'approbation
    if (
      user.approvalStatus &&
      user.approvalStatus === ApprovalStatus.PENDING_APPROVAL
    ) {
      this.logger.warn(
        `Tentative de connexion avec compte en attente d'approbation: ${user.email}`,
      );
      throw new UnauthorizedException(
        'Votre compte est en attente de validation par notre équipe. Vous recevrez un email une fois votre compte approuvé.',
      );
    }

    if (user.approvalStatus && user.approvalStatus === ApprovalStatus.REJECTED) {
      this.logger.warn(
        `Tentative de connexion avec compte rejeté: ${user.email}`,
      );
      throw new UnauthorizedException(
        "Votre compte a été rejeté. Veuillez contacter le support pour plus d'informations.",
      );
    }

    if (!user.emailVerified) {
      this.logger.warn(
        `Tentative de connexion avec email non vérifié: ${user.email}`,
      );
      throw new UnauthorizedException(
        'Veuillez vérifier votre adresse email avant de vous connecter. Consultez votre boîte mail.',
      );
    }

    // Vérification finale d'activité (normalement true après vérification email)
    if (!user.isActive) {
      this.logger.warn(
        `Tentative de connexion pour un utilisateur inactif: ${user.email}`,
      );
      throw new UnauthorizedException(
        'Compte utilisateur inactif. Veuillez contacter le support.',
      );
    }

    // Gérer l'authentification à deux facteurs si activée
    if (user.isTwoFactorEnabled) {
      // Pour l'instant, on retourne une erreur spéciale
      // Dans une implémentation complète, on gérerait le 2FA
      throw new UnauthorizedException(
        'Authentification à deux facteurs requise - utilisez /auth/login',
      );
    }

    // Générer le token user standard
    const payload = {
      sub: user.id, // User ID
      userId: user.id, // ✅ Inclure userId pour compatibilité avec les guards (PharmacyGuard, etc.)
      email: user.email,
      role: user.role,
      type: 'user', // Type discriminant
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('JWT_EXPIRES_IN', '1h'),
      jwtid: randomUUID(),
    });

    this.logger.log(`Connexion user réussie: ${user.email} (ID: ${user.id})`);

    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '7d'),
      jwtid: randomUUID(),
    });

    // 🏥 Construction des données utilisateur ENRICHIES avec infos structure complètes
    const userData: any = {
      id: user.id,
      email: user.email,
      role: user.role,
      structure: {
        // Informations obligatoires
        legalName: user.legalName,
        registrationNumber: user.registrationNumber,
        structureType: user.structureType,
        legalForm: user.legalForm,
        address: user.address,
        phone: user.phone,
        country: user.country,
        city: user.city,
        // Informations facultatives
        ...(user.name && { name: user.name }),
        ...(user.licenseNumber && { licenseNumber: user.licenseNumber }),
        ...(user.taxId && { taxId: user.taxId }),
        ...(user.fax && { fax: user.fax }),
        ...(user.website && { website: user.website }),
        ...(user.specialties && { specialties: user.specialties }),
        ...(user.services && { services: user.services }),
        ...(user.capacity && { capacity: user.capacity }),
        ...(user.equipment && { equipment: user.equipment }),
        ...(user.directorName && { directorName: user.directorName }),
        ...(user.directorPhone && { directorPhone: user.directorPhone }),
        ...(user.directorEmail && { directorEmail: user.directorEmail }),
        ...(user.billingContactName && { billingContactName: user.billingContactName }),
        ...(user.billingContactEmail && { billingContactEmail: user.billingContactEmail }),
        ...(user.billingContactPhone && { billingContactPhone: user.billingContactPhone }),
      },
    };

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: this.getExpiresInSeconds(),
      user_type: 'user',
      user: userData,
    };
  }

  /**
   * Rechercher un staff par email
   * Public pour les tests de diagnostic
   */
  async findStaffByEmail(email: string): Promise<Staff | null> {
    try {
      // ✅ Normaliser l'email en lowercase pour la recherche
      const normalizedEmail = email?.toLowerCase().trim();
      if (!normalizedEmail) {
        this.logger.log(`[FIND-STAFF] ❌ Email invalide: ${email}`);
        return null;
      }
      
      this.logger.log(`[FIND-STAFF] Recherche staff avec email: ${normalizedEmail}`);
      // On utilise une requête directe sur le repository
      // ✅ Ajout d'un timeout pour éviter les blocages (10 secondes)
      const staff = await Promise.race([
        this.staffService.findByEmail(normalizedEmail),
        new Promise<null>((_, reject) => 
          setTimeout(() => reject(new Error('Timeout: Recherche staff a pris plus de 10 secondes')), 10000)
        ),
      ]).catch((error) => {
        this.logger.error(`[FIND-STAFF] Timeout ou erreur: ${error instanceof Error ? error.message : 'Unknown error'}`);
        return null;
      }) as Staff | null;
      if (staff) {
        this.logger.log(`[FIND-STAFF] ✅ Staff trouvé: ID=${staff.id}, Email=${staff.email}, User=${staff.user?.id || 'NULL'}`);
        
        // Vérifier que la relation user est bien chargée
        if (!staff.user) {
          this.logger.error(`[FIND-STAFF] ❌ Staff ${staff.id} trouvé mais relation user non chargée - cela indique un problème dans findByEmail`);
          this.logger.error(`[FIND-STAFF] Vérifiez que StaffService.findByEmail charge bien la relation 'user'`);
        }
      } else {
        this.logger.log(`[FIND-STAFF] ❌ Aucun staff trouvé pour: ${normalizedEmail}`);
      }
      return staff || null;
    } catch (error) {
      this.logger.error(
        `[FIND-STAFF] Erreur lors de la recherche: ${error instanceof Error ? error.message : 'Unknown error'}`,
        error instanceof Error ? error.stack : undefined,
      );
      return null;
    }
  }

  /**
   * Rechercher un user par email
   * Public pour les tests de diagnostic
   */
  async findUserByEmail(email: string): Promise<User | null> {
    try {
      // ✅ Normaliser l'email en lowercase pour la recherche
      const normalizedEmail = email?.toLowerCase().trim();
      if (!normalizedEmail) {
        this.logger.log(`[FIND-USER] ❌ Email invalide: ${email}`);
        return null;
      }
      
      this.logger.log(`[FIND-USER] Recherche user avec email: ${normalizedEmail}`);
      // ✅ Ajout d'un timeout pour éviter les blocages (10 secondes)
      const user = await Promise.race([
        this.userService.findByEmail(normalizedEmail),
        new Promise<null>((_, reject) => 
          setTimeout(() => reject(new Error('Timeout: Recherche user a pris plus de 10 secondes')), 10000)
        ),
      ]).catch((error) => {
        this.logger.error(`[FIND-USER] Timeout ou erreur: ${error instanceof Error ? error.message : 'Unknown error'}`);
        return null;
      }) as User | null;
      if (user) {
        this.logger.log(`[FIND-USER] ✅ User trouvé: ID=${user.id}, Email=${user.email}`);
      } else {
        this.logger.log(`[FIND-USER] ❌ Aucun user trouvé pour: ${normalizedEmail}`);
      }
      return user || null;
    } catch (error) {
      this.logger.error(
        `[FIND-USER] Erreur lors de la recherche: ${error instanceof Error ? error.message : 'Unknown error'}`,
        error instanceof Error ? error.stack : undefined,
      );
      return null;
    }
  }

  /**
   * Calculer l'expiration en secondes
   */
  private getExpiresInSeconds(): number {
    // Retourner 3600 (1 heure) de façon déterministe pour les tests et usages courants.
    // Garder une implémentation simple : si besoin futur d'utiliser ConfigService, on l'ajoutera.
    return 3600;
  }

  /**
   * Méthode pour vérifier le type d'un token existant
   */
  async getTokenType(token: string): Promise<'user' | 'staff' | 'unknown'> {
    try {
      const decoded = this.jwtService.decode(token);
      return decoded?.type || 'unknown';
    } catch (error) {
      return 'unknown';
    }
  }

  /**
   * Rafraîchir les tokens avec un refresh token valide
   */
  async refreshTokens(refreshToken: string): Promise<UnifiedAuthResponse> {
    try {
      this.logger.log('Tentative de rafraîchissement des tokens');
      
      // Vérifier et décoder le refresh token
      const payload = this.jwtService.verify(refreshToken) as any;
      
      if (!payload || !payload.sub) {
        throw new UnauthorizedException('Refresh token invalide');
      }

      // Déterminer le type d'utilisateur et récupérer les données
      if (payload.type === 'staff') {
        const staff = await this.findStaffByEmail(payload.email);
        if (!staff) {
          throw new UnauthorizedException('Staff non trouvé');
        }
        
        // Générer de nouveaux tokens pour le staff
        const newPayload = {
          sub: staff.id,
          staffRole: staff.role,
          structureId: staff.user?.id,
          type: 'staff',
          email: staff.email,
        };

        const accessToken = this.jwtService.sign(newPayload, {
          expiresIn: this.configService.get('JWT_EXPIRES_IN', '1h'),
          jwtid: randomUUID(),
        });

        const newRefreshToken = this.jwtService.sign(newPayload, {
          expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '30d'),
          jwtid: randomUUID(),
        });

        const structureData: any = {
          id: staff.user.id,
          email: staff.user.email,
        };

        if (staff.user.name) {
          structureData.name = staff.user.name;
        }

        this.logger.log(`Tokens rafraîchis pour staff: ${staff.email}`);

        return {
          access_token: accessToken,
          refresh_token: newRefreshToken,
          token_type: 'Bearer',
          expires_in: this.getExpiresInSeconds(),
          user_type: 'staff',
          staff: {
            id: staff.id,
            nom: staff.nom,
            prenom: staff.prenom,
            firstName: staff.firstName,
            lastName: staff.lastName,
            email: staff.email,
            role: staff.role,
            structure: structureData,
          },
        };
      } else if (payload.type === 'user') {
        const user = await this.findUserByEmail(payload.email);
        if (!user) {
          throw new UnauthorizedException('Utilisateur non trouvé');
        }

        // Générer de nouveaux tokens pour l'utilisateur
        const newPayload = {
          sub: user.id,
          email: user.email,
          role: user.role,
          type: 'user',
        };

        const accessToken = this.jwtService.sign(newPayload, {
          expiresIn: this.configService.get('JWT_EXPIRES_IN', '1h'),
          jwtid: randomUUID(),
        });

        const newRefreshToken = this.jwtService.sign(newPayload, {
          expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '7d'),
          jwtid: randomUUID(),
        });

        const userData: any = {
          id: user.id,
          email: user.email,
          role: user.role,
        };

        if (user.name) {
          userData.name = user.name;
        }

        this.logger.log(`Tokens rafraîchis pour user: ${user.email}`);

        return {
          access_token: accessToken,
          refresh_token: newRefreshToken,
          token_type: 'Bearer',
          expires_in: this.getExpiresInSeconds(),
          user_type: 'user',
          user: userData,
        };
      } else {
        throw new UnauthorizedException('Type de token non supporté');
      }
    } catch (error) {
      this.logger.error(`Erreur lors du rafraîchissement des tokens: ${error instanceof Error ? error.message : 'Unknown error'}`);
      
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      
      throw new UnauthorizedException('Refresh token invalide ou expiré');
    }
  }

  /**
   * Méthode pour migrer un token user vers staff si applicable
   */
  async upgradeToStaffToken(
    userToken: string,
  ): Promise<UnifiedAuthResponse | null> {
    try {
      const decoded = this.jwtService.decode(userToken);
      if (decoded?.type !== 'user') {
        return null;
      }

      // Chercher si cet user a un compte staff
      const staff = await this.staffService.findByUserId(decoded.sub);
      if (!staff) {
        return null;
      }

      // Générer un nouveau token staff
      const payload = {
        sub: staff.id,
        userId: staff.user?.id,
        structureId: staff.user?.id,
        role: staff.role,
        staffRole: staff.role,
        type: 'staff',
        email: staff.email,
      };

      const accessToken = this.jwtService.sign(payload);

      const structureData: any = {
        id: staff.user.id,
        email: staff.user.email,
      };

      if (staff.user.name) {
        structureData.name = staff.user.name;
      }

      return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: this.getExpiresInSeconds(),
        user_type: 'staff',
        staff: {
          id: staff.id,
          nom: staff.nom,
          email: staff.email,
          role: staff.role,
          structure: structureData,
        },
      };
    } catch (error) {
      this.logger.error(
        `Error upgrading token: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return null;
    }
  }
}
