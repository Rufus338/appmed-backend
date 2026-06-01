// src/subscription/dto/subscription-plan.dto.ts
// DTOs pour les plans d'abonnement
import { IsNumber, IsString, IsBoolean } from 'class-validator';

export class SubscriptionPlanDto {
  id!: number;
  name!: string;
  displayName!: string;
  priceUsd!: number;
  quotaStaff!: number | null;
  quotaPatients!: number | null;
  quotaConsultations!: number | null;
  quotaIaConsultation!: number | null;
  quotaHospitalizations!: number | null;
  quotaIaHospitalisation!: number | null;
  featurePharmacy!: boolean;
  featureSchedule!: boolean;
  featureMessaging!: boolean;
  isEnterprise!: boolean;
}

export class PricingPageResponseDto {
  plans!: SubscriptionPlanDto[];
  addonPrice!: number; // 5$ pour 100 requêtes IA
  addonRequests!: number; // 100 requêtes
  currency!: string; // USD
}

export class QuotaStatusDto {
  type!: string;
  displayName!: string;
  limit!: number; // -1 pour illimité
  used!: number;
  remaining!: number;
  percentage!: number;
  status!: 'ok' | 'warning' | 'exceeded'; // Couleur: vert, orange, rouge
}

export class PurchaseIaQuotaDto {
  @IsNumber()
  quantity!: number; // Nombre d'add-ons à acheter (1 = 100 requêtes pour 5$)
}

export class IaQuotaExtensionDto {
  id!: number;
  requestsTotal!: number;
  requestsUsed!: number;
  requestsRemaining!: number;
  usagePercent!: number;
  expiresAt!: string; // ISO date
  isApproachingLimit!: boolean;
}

export class QuotaExtensionStatusDto {
  totalRequests!: number;
  usedRequests!: number;
  remainingRequests!: number;
  extensions!: IaQuotaExtensionDto[];
}
