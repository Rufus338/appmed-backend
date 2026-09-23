import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Identity } from '../../auth/entities/identity.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { AccessDecisionService, ClientInfo } from '../access-decision.service';
import { BreakGlassService } from '../break-glass.service';
import { IS_PUBLIC_KEY } from '../decorators/allow-public.decorator';

/**
 * Métadonnées pour les actions requises
 */
export const REQUIRED_ACTION = 'required_action';
export const RequiredAction =
  (action: string) =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(REQUIRED_ACTION, action, descriptor.value);
    } else {
      Reflect.defineMetadata(REQUIRED_ACTION, action, target);
    }
  };

/**
 * Métadonnées pour les ressources
 */
export const RESOURCE_TYPE = 'resource_type';
export const ResourceType =
  (type: string) =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(RESOURCE_TYPE, type, descriptor.value);
    } else {
      Reflect.defineMetadata(RESOURCE_TYPE, type, target);
    }
  };

/**
 * Métadonnées pour break-glass
 */
export const ALLOW_BREAK_GLASS = 'allow_break_glass';
export const AllowBreakGlass =
  () =>
  (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (descriptor) {
      Reflect.defineMetadata(ALLOW_BREAK_GLASS, true, descriptor.value);
    } else {
      Reflect.defineMetadata(ALLOW_BREAK_GLASS, true, target);
    }
  };

/**
 * 🛡️ SecureAuthGuard - Guard d'authentification sécurisé unifié
 *
 * OBJECTIFS:
 * - Remplacer tous les guards existants
 * - Utiliser AccessDecisionService centralisé
 * - Support break-glass intégré
 * - Token binding validation
 * - Audit automatique
 * - Performance optimisée
 *
 * FONCTIONNALITÉS:
 * - JWT validation avec token binding
 * - Chargement Identity + Membership
 * - Décision d'accès centralisée
 * - Support break-glass
 * - Extraction automatique des métadonnées
 * - Audit des accès refusés
 *
 * USAGE:
 * @UseGuards(SecureAuthGuard)
 * @RequiredAction('READ_PATIENT')
 * @ResourceType('PATIENT')
 * @AllowBreakGlass()
 * async getPatient(@Param('id') patientId: string) { ... }
 */
@Injectable()
export class SecureAuthGuard implements CanActivate {
  private readonly logger = new Logger(SecureAuthGuard.name);
  private static readonly SUSPENDED_STRUCTURE_MESSAGE =
    'Vous ne pouvez pas accéder aux données de la structure car vous êtes suspendu.';

  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    private readonly accessDecisionService: AccessDecisionService,
    private readonly breakGlassService: BreakGlassService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    // ✅ CHECK si endpoint est marqué comme public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      handler,
      controllerClass,
    ]);

    if (isPublic) {
      this.logger.log(
        `[SecureAuthGuard] ✅ PUBLIC ENDPOINT BYPASS - URL: ${request.url}`,
      );
      return true;
    }

    try {
      // 1. Extraire et valider JWT
      const token = this.extractToken(request);
      if (!token) {
        this.logger.warn(
          `[SecureAuthGuard] Token manquant - URL: ${request.url}, Method: ${request.method}`,
        );
        throw new UnauthorizedException('Token manquant');
      }

      // 2. Décoder et valider JWT
      let payload: any;
      try {
        payload = await this.validateJWT(token);
        if (process.env.NODE_ENV === 'development') {
          this.logger.debug(
            `[SecureAuthGuard] Token validé - userId: ${payload.userId}, membershipId: ${payload.membershipId}, type: ${payload.type}`,
          );
        }
      } catch (jwtError) {
        this.logger.warn(
          `[SecureAuthGuard] Erreur validation JWT - URL: ${request.url}, Error: ${jwtError instanceof Error ? jwtError.message : 'Unknown'}`,
        );
        throw jwtError;
      }

      // 3. Extraire informations client
      const clientInfo = this.extractClientInfo(request);
      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(
          `[SecureAuthGuard] ClientInfo - deviceFingerprint: ${clientInfo.deviceFingerprint || 'none'}, sessionId: ${clientInfo.sessionId || 'none'}`,
        );
        this.logger.debug(
          `[SecureAuthGuard] Token payload - deviceFingerprint: ${payload.deviceFingerprint || 'none'}, sessionId: ${payload.sessionId || 'none'}`,
        );
      }

      // 4. Valider token binding
      try {
        this.validateTokenBinding(payload, clientInfo);
      } catch (bindingError) {
        this.logger.warn(
          `[SecureAuthGuard] Token binding échoué - URL: ${request.url}, Error: ${bindingError instanceof Error ? bindingError.message : 'Unknown'}`,
        );
        throw bindingError;
      }

      // ✅ BYPASS pour comptes propriétaires d'hôpital (type 'user')
      // Ces tokens n'ont pas de membershipId ni d'Identity UUID.
      // Le compte "structure"/"user" est le propriétaire de l'hôpital → accès complet.
      if (
        payload.type === 'user' ||
        (!payload.membershipId && typeof payload.sub !== 'string')
      ) {
        // ✅ S'assurer que userId est toujours défini (fallback sur sub si nécessaire)
        const resolvedUserId = payload.userId ?? (typeof payload.sub === 'number' ? payload.sub : undefined);
        const resolvedStructureId = payload.structureId ?? resolvedUserId;

        this.logger.log(
          `[SecureAuthGuard] ✅ OWNER BYPASS - userId: ${resolvedUserId}, structureId: ${resolvedStructureId}, type: ${payload.type}`,
        );
        request.user = {
          sub: String(payload.sub),
          userId: resolvedUserId,
          email: payload.email,
          role: payload.role,
          type: payload.type || 'user',
          structureId: resolvedStructureId, // UUID publicId pour getUserIdFromStructureId
          isOwner: true, // flag spécial : propriétaire de la structure
          identity: null,
          membership: {
            // Objet synthétique pour compatibilité avec les controllers
            structureId: resolvedStructureId,
            status: 'ACTIVE',
            isOwner: true, // ✅ Flag pour détection facile dans les services
            isCurrentlyActive: () => true,
            getActiveRoles: () => [],
            getMaxAuthorizationLevel: () => 100,
          },
          permissions: [],
          accessDecision: { allowed: true, reason: 'hospital_owner' },
          isBreakGlass: false,
        };
        return true;
      }

      // 5. Charger Identity et Membership
      let identity: Identity;
      let membership: StaffMembership;
      try {
        const loaded = await this.loadUserContext(payload, request);
        identity = loaded.identity;
        membership = loaded.membership;
        if (process.env.NODE_ENV === 'development') {
          this.logger.debug(
            `[SecureAuthGuard] Identity et Membership chargés - identityId: ${identity.id}, membershipId: ${membership.id}, status: ${membership.status}`,
          );
        }
      } catch (loadError) {
        this.logger.warn(
          `[SecureAuthGuard] Erreur chargement contexte - URL: ${request.url}, Error: ${loadError instanceof Error ? loadError.message : 'Unknown'}`,
        );
        throw loadError;
      }

      // 6. Vérifier si break-glass actif
      const isBreakGlass = this.breakGlassService.isBreakGlassActive(
        membership.id,
      );

      // 7. Extraire métadonnées de l'endpoint
      const requiredAction = this.getRequiredAction(handler, controllerClass);
      const resourceType = this.getResourceType(handler, controllerClass);
      const allowBreakGlass = this.getAllowBreakGlass(handler, controllerClass);

      // 8. Construire contexte d'accès
      const accessContext = {
        identity,
        membership,
        action: requiredAction,
        resource: this.extractResourceInfo(request, resourceType),
        clientInfo,
        emergencyContext: isBreakGlass && allowBreakGlass,
      };

      // 9. Décision d'accès centralisée
      const decision = await this.accessDecisionService.decide(accessContext);

      if (!decision.allowed) {
        this.logger.warn(
          `[SecureAuthGuard] Accès refusé - URL: ${request.url}, Action: ${requiredAction}, Resource: ${resourceType}, Reason: ${decision.reason}, UserId: ${payload.userId}, MembershipId: ${payload.membershipId}, Roles: ${payload.roles?.join(',') || 'none'}`,
        );
        // Si break-glass autorisé et pas encore actif, donner info
        if (allowBreakGlass && !isBreakGlass) {
          throw new UnauthorizedException(
            `${decision.reason}. Break-glass disponible pour accès d'urgence.`,
          );
        }

        throw new UnauthorizedException(decision.reason);
      }

      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(
          `[SecureAuthGuard] Accès autorisé - URL: ${request.url}, Action: ${requiredAction}, UserId: ${payload.userId}`,
        );
      }

      // 10. Enrichir request avec contexte utilisateur
      // ✅ Préserver les champs du payload JWT pour les interceptors (userId, sub, type, etc.)
      request.user = {
        // ✅ Champs du payload JWT (nécessaires pour interceptors et opérations backend)
        sub: payload.sub, // UUID de l'Identity (pour affichage)
        userId: payload.userId, // ✅ ID numérique du User/structure (pour opérations backend)
        type: payload.type || 'staff', // Type de token
        membershipId: payload.membershipId,
        structureId: payload.structureId, // UUID de la structure
        departmentId: payload.departmentId,
        roles: payload.roles || [],
        jti: payload.jti,
        // ✅ Contexte enrichi (Identity, Membership, Permissions)
        identity,
        membership,
        permissions: await this.getEffectivePermissions(membership),
        accessDecision: decision,
        isBreakGlass,
      };

      // 11. Enregistrer action si break-glass
      if (isBreakGlass) {
        await this.recordBreakGlassAction(
          membership.id,
          requiredAction,
          request,
        );
      }

      return true;
    } catch (error) {
      this.logger.warn(
        `Access denied: ${error instanceof Error ? error.message : 'Unknown error'}`,
        {
          url: request.url,
          method: request.method,
          ip: request.ip,
          userAgent: request.get('User-Agent'),
        },
      );

      throw error;
    }
  }

  /**
   * 🔑 EXTRACTION ET VALIDATION JWT
   */
  private extractToken(request: any): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7);
  }

  private async validateJWT(token: string): Promise<any> {
    try {
      return await this.jwtService.verify(token);
    } catch (error) {
      const err = error as any;

      // ✅ Diagnostic (hors production) : nom de l'erreur + header décodé.
      // Jamais la signature, jamais le payload complet.
      if (process.env.NODE_ENV !== 'production') {
        try {
          const header = JSON.parse(
            Buffer.from(token.split('.')[0] ?? '', 'base64url').toString(
              'utf8',
            ),
          );
          this.logger.debug(
            `[SecureAuthGuard] Échec vérification JWT (${err?.name ?? 'inconnu'}) - header=${JSON.stringify(header)}`,
          );
        } catch {
          this.logger.debug(
            `[SecureAuthGuard] Échec vérification JWT (${err?.name ?? 'inconnu'}) - token non décodable`,
          );
        }
      }

      if (err?.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Token expiré');
      } else if (err?.name === 'JsonWebTokenError') {
        throw new UnauthorizedException('Token invalide');
      }
      throw new UnauthorizedException('Erreur validation token');
    }
  }

  private extractClientInfo(request: any): ClientInfo {
    return {
      ipAddress: request.ip || request.connection.remoteAddress,
      userAgent: request.get('User-Agent') || '',
      deviceFingerprint: request.get('X-Device-Fingerprint') || '',
      sessionId: request.get('X-Session-ID') || '',
      timestamp: new Date(),
    };
  }

  private validateTokenBinding(payload: any, clientInfo: ClientInfo): void {
    // ✅ Token binding plus flexible : si les headers ne sont pas présents,
    // utiliser les valeurs du token (pour compatibilité avec anciens tokens)
    const effectiveDeviceFingerprint =
      clientInfo.deviceFingerprint || payload.deviceFingerprint;
    const effectiveSessionId = clientInfo.sessionId || payload.sessionId;

    // Vérifier device fingerprint (le facteur de sécurité PRINCIPAL du poste)
    // ⚠️ Strict : un poste/navigateur différent = rejet.
    let deviceMatch = true;
    if (payload.deviceFingerprint && clientInfo.deviceFingerprint) {
      deviceMatch = payload.deviceFingerprint === clientInfo.deviceFingerprint;
      if (!deviceMatch) {
        this.logger.warn(
          `[SecureAuthGuard] Device fingerprint mismatch - Token: ${payload.deviceFingerprint?.substring(0, 8)}..., Request: ${clientInfo.deviceFingerprint?.substring(0, 8)}...`,
        );
        throw new UnauthorizedException(
          'Token binding invalide: device fingerprint',
        );
      }
    }

    // Vérifier session ID — ⚠️ TOLÉRANCE ONGLET ROUVERT :
    // Le sessionId vit dans sessionStorage (par onglet). Quand l'utilisateur
    // ferme/rouvre l'onglet, sessionStorage est vidé → nouveau sessionId.
    // Si le deviceFingerprint correspond (même navigateur), ce changement est
    // NORMAL et ne doit pas casser la session : on le signale à l'audit mais
    // on accepte. On ne rejette que si le fingerprint device ne correspond pas.
    if (payload.sessionId && clientInfo.sessionId && deviceMatch) {
      if (payload.sessionId !== clientInfo.sessionId) {
        this.logger.warn(
          `[SecureAuthGuard] Session ID changé (onglet rouvert) - Token: ${payload.sessionId?.substring(0, 8)}..., Request: ${clientInfo.sessionId?.substring(0, 8)}... — accepté (device fingerprint OK)`,
        );
      }
    }

    // User-Agent hash (si présent dans le token ET userAgent dans la requête)
    if (payload.userAgentHash && clientInfo.userAgent) {
      const currentHash = this.hashUserAgent(clientInfo.userAgent);
      if (payload.userAgentHash !== currentHash) {
        this.logger.warn(
          `[SecureAuthGuard] User-Agent hash mismatch - Token: ${payload.userAgentHash?.substring(0, 8)}..., Request: ${currentHash?.substring(0, 8)}...`,
        );
        throw new UnauthorizedException('Token binding invalide: user agent');
      }
    }

    // ✅ Si aucun binding n'est présent, accepter (pour compatibilité avec anciens tokens)
    if (process.env.NODE_ENV === 'development') {
      if (!payload.deviceFingerprint && !payload.sessionId) {
        this.logger.debug(
          '[SecureAuthGuard] Token sans binding - accepté pour compatibilité',
        );
      }
    }
  }

  /**
   * 👤 CHARGEMENT CONTEXTE UTILISATEUR
   */
  private async loadUserContext(
    payload: any,
    request?: any,
  ): Promise<{
    identity: Identity;
    membership: StaffMembership;
  }> {
    // ✅ Validation: payload.sub doit être un UUID (string)
    if (!payload.sub || typeof payload.sub !== 'string') {
      this.logger.error(
        `[SecureAuthGuard] payload.sub invalide - type: ${typeof payload.sub}, value: ${payload.sub}`,
      );
      throw new UnauthorizedException(
        'Token invalide: Identity ID manquant ou invalide',
      );
    }

    // Charger Identity
    const identity = await this.identityRepository.findOne({
      where: { id: payload.sub },
      relations: ['authAccount', 'credentials'], // ✅ Charger credentials pour éviter undefined
    });

    if (!identity) {
      throw new UnauthorizedException('Identity non trouvée');
    }

    // Charger Membership AVANT la vérification pour pouvoir vérifier les rôles
    const membership = await this.membershipRepository.findOne({
      where: {
        id: payload.membershipId,
        identityId: identity.id,
      },
      relations: ['identity', 'roles'],
    });

    if (!membership || !membership.isCurrentlyActive()) {
      if (membership?.status === 'SUSPENDED') {
        throw new UnauthorizedException(
          SecureAuthGuard.SUSPENDED_STRUCTURE_MESSAGE,
        );
      }
      throw new UnauthorizedException('Membership invalide ou inactif');
    }

    // ✅ SÉCURITÉ: logs via le logger applicatif (jamais console.log),
    // et sans exposer le détail des rôles/périmètres.
    this.logger.debug(
      `[SecureAuthGuard] Membership chargé: ${membership.id.substring(0, 8)}… (status=${membership.status}, roles=${membership.roles?.length ?? 0})`,
    );

    // ✅ Vérifier l'accès aux données sensibles avec contexte du membership
    const canAccess = this.canAccessSensitiveDataWithContext(
      identity,
      membership,
      request,
    );
    if (!canAccess) {
      const activeCredentials = identity.getActiveCredentials();
      const roles = membership
        .getActiveRoles()
        .map((r) => r.role)
        .join(', ');
      this.logger.warn(
        `[SecureAuthGuard] Identity non autorisée pour données sensibles - IdentityId: ${identity.id}, Verified: ${identity.verified}, DataProcessingConsent: ${identity.dataProcessingConsent}, DeletionRequested: ${identity.deletionRequested}, ActiveCredentialsCount: ${activeCredentials.length}, TotalCredentialsCount: ${identity.credentials?.length || 0}, Roles: ${roles}`,
      );
      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(
          `[SecureAuthGuard] Détails credentials - ${JSON.stringify(identity.credentials?.map((c) => ({ id: c.id, status: c.status, verified: c.verified, validTo: c.validTo })) || [])}`,
        );
      }
      throw new UnauthorizedException(
        'Identity non autorisée pour données sensibles',
      );
    }

    return { identity, membership };
  }

  /**
   * Vérifier si l'Identity peut accéder aux données sensibles, avec contexte du membership
   * Permet l'accès pour les rôles élevés même sans credentials actifs
   */
  private canAccessSensitiveDataWithContext(
    identity: Identity,
    membership: StaffMembership,
    request?: any,
  ): boolean {
    // Allow the identity owner to access/modify their own identity endpoints
    // (e.g., GET/PATCH /staff/me, POST /staff/me/photo) even if they don't
    // yet have verified credentials — this is required for the RGPD workflow
    // where users must complete their identity after accepting an invitation.
    try {
      const url = (request?.url || '').toLowerCase();
      // Allow self-profile endpoints
      if (url.includes('/staff/me')) {
        if (process.env.NODE_ENV === 'development') {
          this.logger.debug(
            '[SecureAuthGuard] Self endpoint detected - allowing access to sensitive data for identity owner',
          );
        }
        return true;
      }
      // Allow audit personal actions endpoint (returns the current user's audit actions)
      if (
        url.includes('/audit/actions-personnelles') ||
        url.includes('/audit/actions-personal') ||
        url.includes('actions-personnelles')
      ) {
        if (process.env.NODE_ENV === 'development') {
          this.logger.debug(
            '[SecureAuthGuard] Personal audit endpoint detected - allowing access to sensitive data for identity owner',
          );
        }
        return true;
      }
    } catch (e) {
      // ignore and continue with normal checks
    }
    // ✅ Blocage absolu : suppression des données demandée
    if (identity.deletionRequested) {
      return false;
    }

    // ✅ Un membership ACTIF signifie que l'admin a explicitement approuvé cet utilisateur.
    // C'est la porte d'accès principale : si le membership est ACTIVE, l'utilisateur peut
    // utiliser le système. Les vérifications RGPD (verified, dataProcessingConsent, credentials)
    // sont gérées lors de l'activation du membership, pas à chaque requête.
    if (membership.isCurrentlyActive()) {
      if (process.env.NODE_ENV === 'development') {
        const roleNames = membership.getActiveRoles().map((r) => r.role);
        this.logger.debug(
          `[SecureAuthGuard] Membership actif - accès autorisé - Roles: ${roleNames.join(', ')}`,
        );
      }
      return true;
    }

    return false;
  }

  /**
   * 📋 EXTRACTION MÉTADONNÉES
   */
  private getRequiredAction(
    handler: Function,
    controllerClass: Function,
  ): string {
    // Chercher sur la méthode d'abord, puis sur la classe
    return (
      this.reflector.get<string>(REQUIRED_ACTION, handler) ||
      this.reflector.get<string>(REQUIRED_ACTION, controllerClass) ||
      'BASIC_ACCESS'
    );
  }

  private getResourceType(
    handler: Function,
    controllerClass: Function,
  ): string {
    return (
      this.reflector.get<string>(RESOURCE_TYPE, handler) ||
      this.reflector.get<string>(RESOURCE_TYPE, controllerClass) ||
      'GENERIC'
    );
  }

  private getAllowBreakGlass(
    handler: Function,
    controllerClass: Function,
  ): boolean {
    return (
      this.reflector.get<boolean>(ALLOW_BREAK_GLASS, handler) ||
      this.reflector.get<boolean>(ALLOW_BREAK_GLASS, controllerClass) ||
      false
    );
  }

  private extractResourceInfo(request: any, resourceType: string): any {
    const params = request.params || {};
    const query = request.query || {};
    const body = request.body || {};

    // Extraction intelligente basée sur le type de ressource
    const resourceInfo: any = {
      type: resourceType,
      url: request.url,
      method: request.method,
    };

    // Patterns communs d'extraction
    if (params.id) resourceInfo.id = params.id;
    if (params.patientId) resourceInfo.patientId = params.patientId;
    if (params.membershipId) resourceInfo.membershipId = params.membershipId;
    if (params.structureId) resourceInfo.structureId = params.structureId;
    // departmentId=0 is the "all departments" sentinel — don't treat it as a specific department constraint
    if (params.departmentId && params.departmentId !== '0')
      resourceInfo.departmentId = params.departmentId;

    // Query parameters
    if (query.patientId) resourceInfo.patientId = query.patientId;
    if (query.departmentId && query.departmentId !== '0')
      resourceInfo.departmentId = query.departmentId;

    // Body data
    if (body.patientId) resourceInfo.patientId = body.patientId;
    if (
      body.departmentId &&
      body.departmentId !== 0 &&
      body.departmentId !== '0'
    )
      resourceInfo.departmentId = body.departmentId;

    return resourceInfo;
  }

  /**
   * 🔐 MÉTHODES UTILITAIRES
   */
  private async getEffectivePermissions(
    membership: StaffMembership,
  ): Promise<string[]> {
    return membership
      .getActiveRoles()
      .flatMap((role) => role.getBasePermissions());
  }

  private async recordBreakGlassAction(
    membershipId: string,
    action: string,
    request: any,
  ): Promise<void> {
    // Trouver session break-glass active
    const activeSessions = this.breakGlassService.getActiveSessions();
    const session = activeSessions.find((s) => s.membershipId === membershipId);

    if (session) {
      const resourceId = request.params?.id || request.query?.id || 'unknown';
      await this.breakGlassService.recordBreakGlassAction(
        session.id,
        `${request.method} ${request.url}`,
        resourceId,
      );
    }
  }

  private hashUserAgent(userAgent: string): string {
    return require('crypto')
      .createHash('sha256')
      .update(userAgent)
      .digest('hex');
  }
}
