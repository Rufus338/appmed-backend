/**
 * 🔐 Interfaces JWT sécurisées avec token binding
 * 
 * SÉCURITÉ:
 * - Token binding strict (device, user-agent)
 * - Contexte médical obligatoire
 * - Session tracking
 * - Audit trail complet
 * - Révocation granulaire
 */

export type UUID = string;

/**
 * Payload JWT contextualisé pour MediQora
 * Contient toutes les informations nécessaires pour l'autorisation et l'audit
 */
export interface ContextualJwtPayload {
  // === IDENTITÉ & CONTEXTE ===
  /** ID de l'Identity globale */
  sub: UUID;
  
  /** ID du StaffMembership actif */
  membershipId: UUID;
  
  /** ID de la Structure (hôpital/clinique) */
  structureId: UUID;
  
  /** ID du département principal (optionnel) */
  departmentId?: number;
  
  /** Rôles actifs dans ce contexte */
  roles: string[];
  
  // === TOKEN BINDING (SÉCURITÉ) ===
  /** ID de session unique pour révocation granulaire */
  sessionId: UUID;
  
  /** Empreinte device pour validation stricte */
  deviceFingerprint: string;
  
  /** Hash User-Agent pour validation stricte */
  userAgentHash: string;
  
  /** Hash IP pour détection heuristique (pas bloquant) */
  ipAddressHash: string;
  
  // === SÉCURITÉ AVANCÉE ===
  /** MFA fourni pour cette session */
  mfaAuthenticated?: boolean;
  
  /** Niveau de clearance sécurité */
  clearanceLevel?: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'TOP_SECRET';
  
  /** Session break-glass active */
  breakGlassActive?: boolean;
  
  /** ID de session break-glass (si applicable) */
  breakGlassSessionId?: string;
  
  // === MÉTADONNÉES JWT STANDARD ===
  /** Issued at (timestamp Unix) */
  iat: number;
  
  /** Expires at (timestamp Unix) */
  exp: number;
  
  /** Issuer (MediQora) */
  iss?: string;
  
  /** Audience (structure ou global) */
  aud?: string;
  
  /** JWT ID pour révocation */
  jti?: string;
}

/**
 * Payload JWT temporaire pour sélection de structure
 */
export interface TempJwtPayload {
  /** ID de l'Identity */
  sub: UUID;
  
  /** Type de token temporaire */
  type: 'STRUCTURE_SELECTION' | 'MFA_CHALLENGE' | 'PASSWORD_RESET';
  
  /** Structures disponibles (pour STRUCTURE_SELECTION) */
  availableStructures?: {
    membershipId: UUID;
    structureId: UUID;
    structureName: string;
    roles: string[];
    departmentId?: UUID;
    departmentName?: string;
  }[];
  
  /** Challenge MFA (pour MFA_CHALLENGE) */
  mfaChallenge?: {
    method: 'TOTP' | 'SMS' | 'EMAIL' | 'HARDWARE';
    challengeId: string;
  };
  
  /** Token binding minimal */
  deviceFingerprint?: string;
  userAgentHash?: string;
  
  /** Timestamps */
  iat: number;
  exp: number;
}

/**
 * Payload Refresh Token
 */
export interface RefreshJwtPayload {
  /** ID de l'Identity */
  sub: UUID;
  
  /** ID du membership lié */
  membershipId: UUID;
  
  /** ID de session pour validation */
  sessionId: UUID;
  
  /** Type de token */
  type: 'REFRESH';
  
  /** Token binding */
  deviceFingerprint: string;
  userAgentHash: string;
  
  /** Timestamps */
  iat: number;
  exp: number;
}

/**
 * Informations client pour token binding
 */
export interface ClientInfo {
  /** Adresse IP du client */
  ipAddress: string;
  
  /** User-Agent complet */
  userAgent: string;
  
  /** Empreinte device (générée côté client) */
  deviceFingerprint: string;
  
  /** ID de session (généré côté serveur ou client) */
  sessionId?: UUID;
  
  /** Géolocalisation approximative (optionnel) */
  geolocation?: {
    country?: string;
    region?: string;
    city?: string;
    timezone?: string;
  };
  
  /** Métadonnées device additionnelles */
  deviceMetadata?: {
    platform?: string;
    browser?: string;
    version?: string;
    mobile?: boolean;
    screenResolution?: string;
  };
}

/**
 * Résultat de validation de token binding
 */
export interface TokenBindingValidation {
  /** Validation réussie */
  valid: boolean;
  
  /** Niveau de confiance (0-100) */
  confidenceLevel: number;
  
  /** Anomalies détectées */
  anomalies: TokenBindingAnomaly[];
  
  /** Action recommandée */
  recommendedAction: 'ALLOW' | 'CHALLENGE_MFA' | 'DENY' | 'AUDIT_ALERT';
  
  /** Détails de validation */
  validationDetails: {
    deviceMatch: boolean;
    userAgentMatch: boolean;
    ipMatch: boolean;
    sessionValid: boolean;
    geolocationConsistent?: boolean;
  };
}

/**
 * Types d'anomalies de token binding
 */
export interface TokenBindingAnomaly {
  /** Type d'anomalie */
  type: 'DEVICE_MISMATCH' | 'USER_AGENT_CHANGE' | 'IP_CHANGE' | 'IMPOSSIBLE_TRAVEL' | 'SESSION_HIJACK' | 'SUSPICIOUS_PATTERN';
  
  /** Sévérité */
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  
  /** Description */
  description: string;
  
  /** Valeur attendue */
  expected?: string;
  
  /** Valeur reçue */
  received?: string;
  
  /** Score de risque (0-100) */
  riskScore: number;
}

/**
 * Configuration de sécurité pour JWT
 */
export interface JwtSecurityConfig {
  /** Durée de vie access token (secondes) */
  accessTokenTtl: number;
  
  /** Durée de vie refresh token (secondes) */
  refreshTokenTtl: number;
  
  /** Durée de vie token temporaire (secondes) */
  tempTokenTtl: number;
  
  /** Token binding strict activé */
  strictTokenBinding: boolean;
  
  /** Validation IP stricte (peut causer des problèmes en hôpital) */
  strictIpValidation: boolean;
  
  /** Détection géolocalisation activée */
  geolocationTracking: boolean;
  
  /** Révocation automatique sur anomalie */
  autoRevokeOnAnomaly: boolean;
  
  /** Seuil de confiance minimum (0-100) */
  minConfidenceThreshold: number;
  
  /** Rotation automatique des tokens */
  autoTokenRotation: boolean;
  
  /** Durée max session sans activité (secondes) */
  maxInactivityDuration: number;
}

/**
 * Contexte de sécurité injecté dans les requêtes
 */
export interface SecurityContext {
  /** Identity complète */
  identity: {
    id: UUID;
    fullName: string;
    email: string;
    verified: boolean;
  };
  
  /** Membership actif */
  membership: {
    id: UUID;
    structureId: UUID;
    structureName: string;
    departmentId?: UUID;
    departmentName?: string;
    status: string;
    isActive: boolean;
  };
  
  /** Rôles actifs avec détails */
  roles: {
    role: string;
    scope: string;
    departmentId?: UUID;
    validFrom: Date;
    validTo?: Date;
    isActive: boolean;
  }[];
  
  /** Permissions effectives calculées */
  permissions: string[];
  
  /** Niveau de clearance */
  clearanceLevel: string;
  
  /** Informations de session */
  session: {
    id: UUID;
    startTime: Date;
    lastActivity: Date;
    mfaAuthenticated: boolean;
    breakGlassActive: boolean;
    breakGlassSessionId?: string;
  };
  
  /** Informations client */
  client: ClientInfo;
  
  /** Validation token binding */
  tokenBinding: TokenBindingValidation;
}

/**
 * Événement de sécurité JWT
 */
export interface JwtSecurityEvent {
  /** Type d'événement */
  type: 'TOKEN_ISSUED' | 'TOKEN_VALIDATED' | 'TOKEN_EXPIRED' | 'TOKEN_REVOKED' | 'BINDING_VIOLATION' | 'ANOMALY_DETECTED';
  
  /** ID de l'identity concernée */
  identityId: UUID;
  
  /** ID du membership concerné */
  membershipId?: UUID;
  
  /** ID de la structure */
  structureId?: UUID;
  
  /** ID de session */
  sessionId?: UUID;
  
  /** JTI du token */
  tokenId?: string;
  
  /** Informations client */
  clientInfo: ClientInfo;
  
  /** Détails de l'événement */
  details: {
    success: boolean;
    reason?: string;
    anomalies?: TokenBindingAnomaly[];
    metadata?: Record<string, any>;
  };
  
  /** Timestamp */
  timestamp: Date;
  
  /** Niveau de sévérité */
  severity: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
}