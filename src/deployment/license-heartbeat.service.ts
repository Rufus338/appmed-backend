// src/deployment/license-heartbeat.service.ts
// Synchronise le statut de l'installation avec MediQora sans jamais bloquer
// le fonctionnement clinique local.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import axios from 'axios';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { DeploymentService } from './deployment.service';
import { LicenseService } from './license.service';
import { BuildInfoService } from './build-info.service';
import {
  AiServiceContract,
  AiProviderMode,
  AiServiceContractSource,
  AiServiceContractStatus,
} from './entities/ai-service-contract.entity';
import {
  LicenseAuditEvent,
  LicenseAuditLog,
} from './entities/license-audit-log.entity';

export interface HeartbeatResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
}

interface HeartbeatContractPayload {
  status?: string;
  providerMode?: string;
  includedRequests?: number | null;
  monthlyBudgetUsd?: number | string | null;
  overageAllowed?: boolean;
  expiresAt?: string | null;
}

const DEFAULT_TIMEOUT_MS = 15000;
const ANOMALY_WINDOW_MS = 24 * 60 * 60 * 1000;
const ANOMALY_MAX = 20;

// ✅ Événements considérés comme suspects (tentative de fraude / altération).
const SUSPICIOUS_EVENTS = [
  LicenseAuditEvent.SIGNATURE_INVALID,
  LicenseAuditEvent.FINGERPRINT_MISMATCH,
  LicenseAuditEvent.GENERATION_ROLLBACK,
  LicenseAuditEvent.CLOCK_ANOMALY,
  LicenseAuditEvent.VERIFICATION_FAILED,
];

@Injectable()
export class LicenseHeartbeatService {
  private readonly logger = new Logger(LicenseHeartbeatService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly deploymentService: DeploymentService,
    private readonly licenseService: LicenseService,
    private readonly buildInfoService: BuildInfoService,
    @InjectRepository(AiServiceContract)
    private readonly aiContractRepo: Repository<AiServiceContract>,
    @InjectRepository(LicenseAuditLog)
    private readonly auditRepo: Repository<LicenseAuditLog>,
  ) {}

  isConfigured(): boolean {
    return Boolean(
      this.getServerUrl()?.trim() && this.getCredential()?.trim(),
    );
  }

  @Cron('0 17 */6 * * *', { name: 'license-heartbeat' })
  async handleCron(): Promise<void> {
    const result = await this.runHeartbeat();
    if (!result.skipped && !result.ok) {
      this.logger.warn(
        `Heartbeat licence non abouti: ${result.reason ?? 'inconnu'}`,
      );
    }
  }

  async runHeartbeat(): Promise<HeartbeatResult> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        skipped: true,
        reason: 'Heartbeat non configuré (MEDIQORA_LICENSE_SERVER_URL).',
      };
    }

    if (!(await this.deploymentService.isOnPremise())) {
      return {
        ok: false,
        skipped: true,
        reason: 'Déploiement CLOUD: heartbeat inutile.',
      };
    }

    const profile = await this.deploymentService.getEffectiveProfile();
    if (!profile.installationId) {
      return {
        ok: false,
        skipped: true,
        reason: 'installation_id absent.',
      };
    }

    const url = `${this.getServerUrl()!.replace(/\/+$/, '')}/v1/heartbeat`;

    try {
      // ✅ Remonter les tentatives suspectes (fraude / altération) au cloud.
      const anomalies = await this.collectAnomalies();
      const buildInfo = this.buildInfoService.getBuildInfo();

      const response = await axios.post(
        url,
        {
          installationId: profile.installationId,
          licenseGeneration: profile.licenseGenerationHwm,
          licenseState: profile.licenseState,
          appVersion: buildInfo.version,
          buildFingerprint: buildInfo.fingerprint,
          anomalies,
        },
        {
          timeout: this.getTimeoutMs(),
          headers: {
            'content-type': 'application/json',
            'x-mediqora-installation-id': profile.installationId,
            'x-mediqora-installation-credential': this.getCredential()!,
          },
        },
      );

      const data = (response.data ?? {}) as Record<string, unknown>;
      const now = new Date();

      await this.deploymentService.touchLastSeen(now);

      if (data.revoked === true) {
        await this.licenseService.revokeActive(
          'Licence révoquée par MediQora (heartbeat).',
        );
      }

      if (data.aiContract && typeof data.aiContract === 'object') {
        await this.syncAiContract(
          profile.installationId,
          data.aiContract as HeartbeatContractPayload,
          now,
        );
      }

      const pushedLicense = this.extractPushedLicense(data.license);
      if (pushedLicense) {
        try {
          await this.licenseService.activate(pushedLicense, {
            actor: 'heartbeat',
          });
        } catch (error) {
          this.logger.warn(
            `Licence poussée par heartbeat refusée: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      }

      await this.audit(LicenseAuditEvent.HEARTBEAT_OK, profile.installationId, {
        licenseState: profile.licenseState,
      });

      return { ok: true };
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : String(error);
      await this.audit(
        LicenseAuditEvent.HEARTBEAT_FAILED,
        profile.installationId,
        { reason },
      );
      // Jamais de blocage clinique : on journalise et on continue.
      return { ok: false, reason };
    }
  }

  private async collectAnomalies(): Promise<
    Array<{ type: string; detail: string | null; occurredAt: string }>
  > {
    try {
      const since = new Date(Date.now() - ANOMALY_WINDOW_MS);
      const rows = await this.auditRepo.find({
        where: {
          event: In(SUSPICIOUS_EVENTS),
          createdAt: MoreThanOrEqual(since),
        },
        order: { createdAt: 'DESC' },
        take: ANOMALY_MAX,
      });

      return rows.map((row) => {
        const metadata = (row.metadata ?? {}) as Record<string, unknown>;
        const reason =
          typeof metadata.reason === 'string' ? metadata.reason : null;
        return {
          type: row.event,
          detail: reason ?? row.licenseId ?? null,
          occurredAt: row.createdAt.toISOString(),
        };
      });
    } catch {
      // Ne jamais bloquer le heartbeat pour une remontée d'anomalie.
      return [];
    }
  }

  private extractPushedLicense(value: unknown): string | null {
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
    if (value && typeof value === 'object') {
      const candidate = value as { payloadRaw?: unknown; signature?: unknown };
      if (typeof candidate.payloadRaw === 'string' && candidate.signature) {
        return JSON.stringify(value);
      }
    }
    return null;
  }

  private async syncAiContract(
    installationId: string,
    contract: HeartbeatContractPayload,
    now: Date,
  ): Promise<void> {
    const existing = await this.aiContractRepo.findOne({
      where: { installationId },
    });

    const entity = existing ?? this.aiContractRepo.create({ installationId });

    if (this.isContractStatus(contract.status)) {
      entity.status = contract.status;
    }
    if (this.isProviderMode(contract.providerMode)) {
      entity.providerMode = contract.providerMode;
    }
    if (contract.includedRequests !== undefined) {
      entity.includedRequests = contract.includedRequests;
    }
    if (contract.monthlyBudgetUsd !== undefined) {
      const budget = Number(contract.monthlyBudgetUsd);
      entity.monthlyBudgetUsd = Number.isFinite(budget) ? budget : null;
    }
    if (contract.overageAllowed !== undefined) {
      entity.overageAllowed = contract.overageAllowed;
    }
    if (contract.expiresAt !== undefined) {
      entity.expiresAt = contract.expiresAt
        ? new Date(contract.expiresAt)
        : null;
    }

    entity.lastSyncedAt = now;
    entity.source = AiServiceContractSource.HEARTBEAT;

    await this.aiContractRepo.save(entity);
  }

  private isContractStatus(
    value: unknown,
  ): value is AiServiceContractStatus {
    return (
      typeof value === 'string' &&
      Object.values(AiServiceContractStatus).includes(
        value as AiServiceContractStatus,
      )
    );
  }

  private isProviderMode(value: unknown): value is AiProviderMode {
    return (
      typeof value === 'string' &&
      Object.values(AiProviderMode).includes(value as AiProviderMode)
    );
  }

  private async audit(
    event: LicenseAuditEvent,
    licenseId: string | null,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          event,
          licenseId,
          metadata,
        }),
      );
    } catch {
      // Le journal ne doit jamais interrompre le heartbeat.
    }
  }

  private getServerUrl(): string | null {
    return this.configService.get<string>('MEDIQORA_LICENSE_SERVER_URL') ?? null;
  }

  private getCredential(): string | null {
    const credential = this.configService.get<string>(
      'MEDIQORA_LICENSE_SERVER_CREDENTIAL',
    );
    return credential && credential.trim() ? credential.trim() : null;
  }

  private getTimeoutMs(): number {
    const configured = Number(
      this.configService.get('MEDIQORA_LICENSE_SERVER_TIMEOUT_MS') ??
        DEFAULT_TIMEOUT_MS,
    );
    return Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_TIMEOUT_MS;
  }
}
