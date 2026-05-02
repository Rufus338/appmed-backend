export enum QuotaModuleType {
  STAFF = 'staff',
  PATIENTS = 'patients',
  CONSULTATIONS = 'consultations',
  HOSPITALIZATIONS = 'hospitalizations',
  FOLLOWUPS = 'followups',
  IA_CONSULTATIONS = 'ia_consultations',
  IA_FOLLOWUPS = 'ia_followups',
}

export const QUOTA_MODULE_METADATA_KEY = 'quota:module';

export const QUOTA_REACHED_MESSAGE =
  '[QUOTA_EXCEEDED] Quota atteint pour ce module. Contactez-nous sur WhatsApp +243981877500';

export const SUBSCRIPTION_EXPIRED_MESSAGE =
  '[SUBSCRIPTION_EXPIRED] Votre abonnement a expiré. Contactez-nous sur WhatsApp +243981877500';

export const SUBSCRIPTION_MODULE_DISABLED_MESSAGE =
  "[MODULE_DISABLED] Ce module n'est pas activé pour votre abonnement. Contactez-nous sur WhatsApp +243981877500";

export interface QuotaCheckResult {
  allowed: boolean;
  userId: number;
  module: QuotaModuleType;
  status: string;
  periodMonth: string;
  used: number;
  remaining: number;
  limit: number;
  isUnlimited: boolean;
  reason?: 'quota_reached' | 'subscription_expired' | 'module_disabled';
}
