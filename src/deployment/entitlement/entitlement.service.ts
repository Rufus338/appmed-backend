// src/deployment/entitlement/entitlement.service.ts
import { Inject, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeploymentService } from '../deployment.service';
import {
  DeploymentMode,
} from '../entities/deployment-profile.entity';
import {
  AiServiceContract,
  AiServiceContractStatus,
} from '../entities/ai-service-contract.entity';
import { LicenseService } from '../license.service';
import type { LicenseFeatures } from '../entities/deployment-license.entity';
import {
  CLOUD_ENTITLEMENT_PROVIDER,
  CloudEntitlementProvider,
} from './cloud-entitlement.provider';
import {
  AiAllowance,
  buildLimits,
  defaultEntitlementFeatures,
  EntitlementFeatures,
  EntitlementModule,
  EntitlementSnapshot,
  UNLIMITED,
} from './entitlement.types';

@Injectable()
export class EntitlementService {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly licenseService: LicenseService,
    @Inject(CLOUD_ENTITLEMENT_PROVIDER)
    private readonly cloudProvider: CloudEntitlementProvider,
    @InjectRepository(AiServiceContract)
    private readonly aiContractRepo: Repository<AiServiceContract>,
  ) {}

  async getSnapshot(userId: number, now: Date = new Date()): Promise<EntitlementSnapshot> {
    const mode = await this.deploymentService.getMode();
    if (mode === DeploymentMode.ON_PREMISE) {
      return this.buildOnPremiseSnapshot(now);
    }
    return this.buildCloudSnapshot(userId, mode);
  }

  async can(
    userId: number,
    feature: keyof EntitlementFeatures,
  ): Promise<boolean> {
    const snapshot = await this.getSnapshot(userId);
    return snapshot.features[feature];
  }

  async getLimit(
    userId: number,
    module: EntitlementModule,
  ): Promise<number> {
    const snapshot = await this.getSnapshot(userId);
    return snapshot.limits[module];
  }

  async getAiAllowance(
    userId: number,
    now: Date = new Date(),
  ): Promise<AiAllowance> {
    const snapshot = await this.getSnapshot(userId, now);
    return snapshot.ai;
  }

  async isWriteAllowed(userId: number): Promise<boolean> {
    const snapshot = await this.getSnapshot(userId);
    return snapshot.writeAllowed;
  }

  private async buildCloudSnapshot(
    userId: number,
    mode: DeploymentMode,
  ): Promise<EntitlementSnapshot> {
    const [features, limits, ai, writeAllowed, profile] = await Promise.all([
      this.cloudProvider.getFeatures(userId),
      this.cloudProvider.getLimits(userId),
      this.cloudProvider.getAiAllowance(userId),
      this.cloudProvider.isWriteAllowed(userId),
      this.deploymentService.getEffectiveProfile(),
    ]);

    return {
      source: 'CLOUD',
      deploymentMode: mode,
      licenseState: profile.licenseState,
      installationId: profile.installationId ?? null,
      licenseId: null,
      licenseExpiresAt: null,
      licenseGeneration: null,
      features,
      limits,
      ai,
      writeAllowed,
    };
  }

  private async buildOnPremiseSnapshot(
    now: Date,
  ): Promise<EntitlementSnapshot> {
    const [entitlements, profile] = await Promise.all([
      this.licenseService.getEffectiveEntitlements(now),
      this.deploymentService.getEffectiveProfile(),
    ]);

    const features = this.resolveOnPremiseFeatures(entitlements.features);
    features.ai = entitlements.ai?.enabled === true;

    const limits = buildLimits(
      {
        [EntitlementModule.STAFF]: entitlements.limits.staff,
        [EntitlementModule.PATIENTS]: entitlements.limits.patients,
        [EntitlementModule.CONSULTATIONS]: entitlements.limits.consultations,
        [EntitlementModule.HOSPITALIZATIONS]:
          entitlements.limits.hospitalizations,
        [EntitlementModule.SURGERIES]: entitlements.limits.surgeries,
        [EntitlementModule.FOLLOWUPS]: entitlements.limits.followups,
      },
      UNLIMITED,
    );

    const ai = await this.resolveOnPremiseAiAllowance(
      entitlements.ai,
      profile.installationId ?? null,
      now,
    );

    return {
      source: 'ON_PREMISE',
      deploymentMode: DeploymentMode.ON_PREMISE,
      licenseState: entitlements.licenseState,
      installationId: profile.installationId ?? null,
      licenseId: entitlements.licenseId,
      licenseExpiresAt: entitlements.expiresAt,
      licenseGeneration: entitlements.generation,
      features,
      limits,
      ai,
      writeAllowed: entitlements.writeAllowed,
    };
  }

  /**
   * Une cartographie `features` renseignée est autoritaire (clé absente =
   * non accordée). Une cartographie absente/vide accorde l'ensemble : la
   * licence est une licence d'entreprise sans limites SaaS.
   */
  private resolveOnPremiseFeatures(
    raw: LicenseFeatures | null | undefined,
  ): EntitlementFeatures {
    const explicit =
      raw && Object.keys(raw).length > 0 ? raw : null;
    const features = defaultEntitlementFeatures();

    if (!explicit) {
      return {
        patients: true,
        consultations: true,
        hospitalizations: true,
        pharmacy: true,
        messaging: true,
        schedule: true,
        reports: true,
        ai: false,
      };
    }

    if (explicit.patients !== undefined) features.patients = explicit.patients;
    if (explicit.consultations !== undefined) {
      features.consultations = explicit.consultations;
    }
    if (explicit.hospitalizations !== undefined) {
      features.hospitalizations = explicit.hospitalizations;
    }
    if (explicit.pharmacy !== undefined) features.pharmacy = explicit.pharmacy;
    if (explicit.messaging !== undefined) {
      features.messaging = explicit.messaging;
    }
    if (explicit.schedule !== undefined) features.schedule = explicit.schedule;
    if (explicit.reports !== undefined) features.reports = explicit.reports;

    return features;
  }

  private async resolveOnPremiseAiAllowance(
    licenseAi: {
      enabled?: boolean;
      includedRequests?: number | null;
      monthlyBudgetUsd?: number | null;
      overageAllowed?: boolean;
      modules?: string[];
    } | null,
    installationId: string | null,
    now: Date,
  ): Promise<AiAllowance> {
    const base: AiAllowance = {
      enabled: licenseAi?.enabled === true,
      includedRequests: licenseAi?.includedRequests ?? null,
      monthlyBudgetUsd: licenseAi?.monthlyBudgetUsd ?? null,
      overageAllowed: licenseAi?.overageAllowed ?? false,
      modules: licenseAi?.modules ?? ['IA_CONSULTATIONS', 'IA_FOLLOWUPS'],
      source: licenseAi ? 'LICENSE' : 'NONE',
    };

    if (!licenseAi) {
      base.enabled = false;
      return base;
    }

    if (!installationId) {
      return base;
    }

    const contract = await this.aiContractRepo.findOne({
      where: { installationId },
    });
    if (!contract) {
      return base;
    }

    const contractExpired =
      contract.expiresAt != null && contract.expiresAt.getTime() <= now.getTime();
    const contractActive =
      contract.status === AiServiceContractStatus.ACTIVE && !contractExpired;

    return {
      enabled: base.enabled && contractActive,
      includedRequests:
        contract.includedRequests ?? base.includedRequests,
      monthlyBudgetUsd: this.toNumber(contract.monthlyBudgetUsd) ?? base.monthlyBudgetUsd,
      overageAllowed: contract.overageAllowed ?? base.overageAllowed,
      modules: base.modules,
      source: 'AI_CONTRACT',
      reason: contractActive
        ? undefined
        : `Contrat IA ${contractExpired ? 'expiré' : contract.status}`,
    };
  }

  private toNumber(value: unknown): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
