// 📁 src/offline/interfaces/jwt-payload-offline.interface.ts
// Payload JWT enrichi pour le mode offline avec Device Binding

import { TrustLevel } from '../enums/trust-level.enum';
import { StaffRole } from '../../staff/staff.entity';
import { SubscriptionStatus, PlanType } from '../../subscription/subscription.entity';

/**
 * 🔐 Payload JWT enrichi pour authentification offline
 * 
 * Contient toutes les informations nécessaires pour valider
 * l'authentification sans accès à la base de données.
 */
export interface JwtPayloadOffline {
  // === Identifiants ===
  /** ID du staff */
  sub: number;
  
  /** Email du staff */
  email: string;
  
  /** Rôle du staff (MEDECIN, INFIRMIER, etc.) */
  role: StaffRole;
  
  /** Type de token ('staff' ou 'user') */
  type: 'staff' | 'user';
  
  /** ID de la structure (tenant) */
  userId: number;
  
  /** Alias pour compatibilité */
  structureId: number;

  // === Device Binding 🔒 ===
  /** Hash du device fingerprint */
  deviceId: string;
  
  /** UUID unique de l'instance de l'app */
  appInstanceId: string;

  // === Abonnement ===
  /** Statut de l'abonnement */
  subscriptionStatus: SubscriptionStatus;
  
  /** Type de plan */
  subscriptionPlan: PlanType;
  
  /** Timestamp d'expiration de l'abonnement */
  subscriptionExpiresAt: number;
  
  /** Limites du plan */
  subscriptionLimits: SubscriptionLimits;

  // === Permissions ===
  /** Permissions du staff */
  permissions: string[];

  // === Sécurité ===
  /** JWT ID unique pour révocation */
  jti: string;
  
  /** Timestamp de création */
  iat: number;
  
  /** Timestamp d'expiration */
  exp: number;
  
  /** Niveau de confiance initial */
  initialTrustLevel?: TrustLevel;

  // === Métadonnées ===
  /** Nom complet pour affichage */
  displayName?: string;
  
  /** Spécialité (pour médecins) */
  speciality?: string;
  
  /** Numéro d'ordre professionnel */
  numeroOrdre?: string;
}

/**
 * Limites de l'abonnement incluses dans le token
 */
export interface SubscriptionLimits {
  maxStaff: number;
  maxPatients: number;
  maxMonthlyConsultations: number;
  maxActiveHospitalizations: number;
  maxMonthlySurgeries: number;
  hasIAFeatures: boolean;
  hasAdvancedReports: boolean;
  hasMultiDepartment: boolean;
  hasApiAccess: boolean;
}

/**
 * Payload du Refresh Token (minimal pour sécurité)
 */
export interface RefreshTokenPayload {
  /** ID du staff */
  sub: number;
  
  /** ID de la structure */
  userId: number;
  
  /** Type de token */
  type: 'refresh';
  
  /** JWT ID unique */
  jti: string;
  
  /** Device ID pour validation */
  deviceId: string;
  
  /** Expiration */
  exp: number;
}

/**
 * Informations extraites de la requête pour Device Binding
 */
export interface DeviceInfo {
  /** User-Agent du navigateur/app */
  userAgent: string;
  
  /** IP Address (hash) */
  ipHash: string;
  
  /** Langue du système */
  language?: string;
  
  /** Timezone */
  timezone?: string;
  
  /** Screen resolution (optionnel) */
  screenResolution?: string;
  
  /** UUID de l'instance app (généré au premier lancement) */
  appInstanceId: string;
}

/**
 * Contexte d'authentification enrichi
 */
export interface AuthContextOffline {
  /** Payload du token */
  payload: JwtPayloadOffline;
  
  /** Niveau de confiance actuel */
  trustLevel: TrustLevel;
  
  /** Est-ce qu'on est online ? */
  isOnline: boolean;
  
  /** Durée offline en ms */
  offlineDurationMs: number;
  
  /** Device info validé */
  deviceInfo: DeviceInfo;
  
  /** Timestamp de la dernière vérification online */
  lastOnlineVerification: number;
  
  /** Mode urgence activé ? */
  isEmergencyMode: boolean;
}

