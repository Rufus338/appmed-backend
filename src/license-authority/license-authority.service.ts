// src/license-authority/license-authority.service.ts
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  createPublicKey,
  randomBytes,
  randomUUID,
} from 'crypto';
import { Repository } from 'typeorm';
import {
  LicenseAiEntitlement,
  LicenseFeatures,
  LicenseLimits,
} from '../deployment/entities/deployment-license.entity';
import {
  importPrivateKey,
  signPayload,
} from '../deployment/license/license-crypto.util';
import {
  InstallationAiStatus,
  InstallationBuildStatus,
  InstallationRegistry,
  InstallationStatus,
} from './entities/installation-registry.entity';
import { InstallationAnomaly } from './entities/installation-anomaly.entity';
import {
  credentialMatches,
  hashCredential,
} from './credential.util';

const ARMOR_BEGIN = '-----BEGIN MEDIQORA LICENSE-----';
const ARMOR_END = '-----END MEDIQORA LICENSE-----';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface RegisterInstallationInput {
  installationId?: string | null;
  structurePublicId?: string | null;
  installFingerprint?: string | null;
  instanceName?: string | null;
  contactEmail?: string | null;
  notes?: string | null;
}

export interface RegisterInstallationResult {
  installation: InstallationRegistry;
  credential: string;
}

export interface IssueLicenseInput {
  installationId: string;
  structurePublicId?: string | null;
  installFingerprint?: string | null;
  licenseType?: string;
  edition?: string | null;
  durationDays?: number;
  notBefore?: string | null;
  gracePeriodDays?: number;
  features?: LicenseFeatures | null;
  limits?: LicenseLimits | null;
  aiEntitlement?: LicenseAiEntitlement | null;
  deliverByHeartbeat?: boolean;
}

export interface IssueLicenseResult {
  licenseId: string;
  keyId: string;
  generation: number;
  issuedAt: string;
  notBefore: string;
  expiresAt: string;
  licenseFile: string;
  deliveredByHeartbeat: boolean;
}

export interface UpdateAiContractInput {
  status?: InstallationAiStatus;
  providerMode?: string;
  includedRequests?: number | null;
  monthlyBudgetUsd?: number | null;
  overageAllowed?: boolean;
  expiresAt?: string | null;
}

export interface HeartbeatInput {
  installationId: string;
  credential: string;
  licenseGeneration?: number;
  licenseState?: string;
  appVersion?: string | null;
  buildFingerprint?: string | null;
  anomalies?: Array<{
    type: string;
    detail?: string | null;
    occurredAt?: string | null;
  }>;
}

export interface HeartbeatOutput {
  revoked: boolean;
  status: InstallationStatus;
  aiContract: {
    status: InstallationAiStatus;
    providerMode: string;
    includedRequests: number | null;
    monthlyBudgetUsd: number | null;
    overageAllowed: boolean;
    expiresAt: Date | null;
  };
  license?: string;
}

@Injectable()
export class LicenseAuthorityService {
  private readonly logger = new Logger(LicenseAuthorityService.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(InstallationRegistry)
    private readonly registryRepo: Repository<InstallationRegistry>,
    @InjectRepository(InstallationAnomaly)
    private readonly anomalyRepo: Repository<InstallationAnomaly>,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.getPrivateKeyRaw());
  }

  getConfig() {
    const configured = this.isConfigured();
    return {
      configured,
      keyId: this.getKeyId(),
      publicKey: configured ? this.getPublicKeyBase64() : null,
    };
  }

  async registerInstallation(
    input: RegisterInstallationInput,
  ): Promise<RegisterInstallationResult> {
    const installationId = input.installationId?.trim() || randomUUID();
    const credential = randomBytes(32).toString('hex');

    let installation = await this.registryRepo.findOne({
      where: { installationId },
    });

    if (installation) {
      installation.credentialHash = hashCredential(credential);
      installation.structurePublicId =
        input.structurePublicId ?? installation.structurePublicId ?? null;
      installation.installFingerprint =
        input.installFingerprint ?? installation.installFingerprint ?? null;
      installation.instanceName =
        input.instanceName ?? installation.instanceName ?? null;
      installation.contactEmail =
        input.contactEmail ?? installation.contactEmail ?? null;
      installation.notes = input.notes ?? installation.notes ?? null;
    } else {
      installation = this.registryRepo.create({
        installationId,
        structurePublicId: input.structurePublicId ?? null,
        installFingerprint: input.installFingerprint ?? null,
        instanceName: input.instanceName ?? null,
        contactEmail: input.contactEmail ?? null,
        notes: input.notes ?? null,
        credentialHash: hashCredential(credential),
        status: InstallationStatus.ACTIVE,
      });
    }

    const saved = await this.registryRepo.save(installation);
    this.logger.log(`Installation enregistrée: ${saved.installationId}`);

    return { installation: saved, credential };
  }

  async listInstallations(query: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 25));

    const qb = this.registryRepo.createQueryBuilder('reg');

    if (query.status && query.status !== 'all') {
      qb.andWhere('reg.status = :status', { status: query.status });
    }
    if (query.search && query.search.trim()) {
      qb.andWhere(
        '(reg.instanceName ILIKE :s OR reg.contactEmail ILIKE :s OR reg.installationId::text ILIKE :s OR reg.structurePublicId::text ILIKE :s)',
        { s: `%${query.search.trim()}%` },
      );
    }

    const [items, total] = await qb
      .orderBy('reg.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit };
  }

  async getInstallation(installationId: string): Promise<InstallationRegistry> {
    const installation = await this.registryRepo.findOne({
      where: { installationId },
    });
    if (!installation) {
      throw new NotFoundException(`Installation inconnue: ${installationId}`);
    }
    return installation;
  }

  async setStatus(
    installationId: string,
    status: InstallationStatus,
  ): Promise<InstallationRegistry> {
    const installation = await this.getInstallation(installationId);
    installation.status = status;
    return this.registryRepo.save(installation);
  }

  async updateAiContract(
    installationId: string,
    input: UpdateAiContractInput,
  ): Promise<InstallationRegistry> {
    const installation = await this.getInstallation(installationId);

    if (input.status) {
      installation.aiStatus = input.status;
    }
    if (input.providerMode) {
      installation.aiProviderMode = input.providerMode;
    }
    if (input.includedRequests !== undefined) {
      installation.aiIncludedRequests = input.includedRequests;
    }
    if (input.monthlyBudgetUsd !== undefined) {
      installation.aiMonthlyBudgetUsd = input.monthlyBudgetUsd;
    }
    if (input.overageAllowed !== undefined) {
      installation.aiOverageAllowed = input.overageAllowed;
    }
    if (input.expiresAt !== undefined) {
      installation.aiExpiresAt = input.expiresAt
        ? new Date(input.expiresAt)
        : null;
    }

    return this.registryRepo.save(installation);
  }

  async issueLicense(input: IssueLicenseInput): Promise<IssueLicenseResult> {
    if (!this.isConfigured()) {
      throw new ForbiddenException(
        'License Authority non configurée : MEDIQORA_LICENSE_AUTHORITY_PRIVATE_KEY manquante.',
      );
    }
    if (!input.installationId?.trim()) {
      throw new BadRequestException('installationId requis.');
    }

    const privateKey = importPrivateKey(this.getPrivateKeyRaw()!);
    const keyId = this.getKeyId();
    const installation = await this.getInstallation(
      input.installationId.trim(),
    );

    const now = new Date();
    const notBefore = input.notBefore ? new Date(input.notBefore) : now;
    if (Number.isNaN(notBefore.getTime())) {
      throw new BadRequestException('notBefore invalide.');
    }

    const durationDays =
      Number.isFinite(Number(input.durationDays)) &&
      Number(input.durationDays) > 0
        ? Number(input.durationDays)
        : 365;
    const expiresAt = new Date(notBefore.getTime() + durationDays * DAY_MS);

    const generation = (installation.licenseGeneration ?? 0) + 1;
    const licenseId = `LIC-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const gracePeriodDays =
      Number.isFinite(Number(input.gracePeriodDays)) &&
      Number(input.gracePeriodDays) >= 0
        ? Number(input.gracePeriodDays)
        : 30;

    const payload = {
      license_id: licenseId,
      key_id: keyId,
      license_type: input.licenseType || 'ENTERPRISE_ON_PREMISE',
      edition: input.edition ?? null,
      structure_public_id:
        input.structurePublicId ?? installation.structurePublicId ?? null,
      installation_id: installation.installationId,
      install_fingerprint:
        input.installFingerprint ?? installation.installFingerprint ?? null,
      deployment_mode: 'ON_PREMISE',
      issued_at: now.toISOString(),
      not_before: notBefore.toISOString(),
      expires_at: expiresAt.toISOString(),
      grace_period_days: gracePeriodDays,
      license_generation: generation,
      features: input.features ?? null,
      limits: input.limits ?? null,
      ai_entitlement: input.aiEntitlement ?? null,
    };

    const payloadRaw = JSON.stringify(payload);
    const signature = signPayload(payloadRaw, privateKey);
    const envelope = { keyId, payloadRaw, signature };
    const licenseFile = [
      ARMOR_BEGIN,
      Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64'),
      ARMOR_END,
    ].join('\n');

    installation.licenseGeneration = generation;
    installation.lastLicenseId = licenseId;
    installation.pendingLicenseFile = input.deliverByHeartbeat
      ? licenseFile
      : null;
    await this.registryRepo.save(installation);

    this.logger.log(
      `Licence émise ${licenseId} (installation=${installation.installationId}, génération=${generation}).`,
    );

    return {
      licenseId,
      keyId,
      generation,
      issuedAt: now.toISOString(),
      notBefore: notBefore.toISOString(),
      expiresAt: expiresAt.toISOString(),
      licenseFile,
      deliveredByHeartbeat: Boolean(input.deliverByHeartbeat),
    };
  }

  async handleHeartbeat(input: HeartbeatInput): Promise<HeartbeatOutput> {
    if (!input.installationId || !input.credential) {
      throw new BadRequestException(
        'installationId et credential requis.',
      );
    }

    const installation = await this.registryRepo.findOne({
      where: { installationId: input.installationId },
    });

    if (!installation) {
      throw new ForbiddenException('Installation inconnue.');
    }

    if (!credentialMatches(input.credential, installation.credentialHash)) {
      throw new ForbiddenException('Credential d’installation invalide.');
    }

    const now = new Date();
    installation.lastSeenAt = now;
    if (
      typeof input.licenseGeneration === 'number' &&
      Number.isFinite(input.licenseGeneration) &&
      input.licenseGeneration > installation.licenseGeneration
    ) {
      installation.licenseGeneration = input.licenseGeneration;
    }

    // ✅ Intégrité du binaire : version + empreinte de build.
    const buildAnomalies: Array<{
      type: string;
      detail: string | null;
      occurredAt: string;
    }> = [];

    if (input.appVersion !== undefined || input.buildFingerprint !== undefined) {
      if (input.appVersion !== undefined) {
        installation.appVersion = input.appVersion ?? null;
      }
      if (input.buildFingerprint !== undefined) {
        installation.buildFingerprint = input.buildFingerprint ?? null;
      }
      installation.buildReportedAt = now;
      installation.buildStatus = this.computeBuildStatus(
        installation.buildFingerprint ?? null,
      );

      if (installation.buildStatus === InstallationBuildStatus.MODIFIED) {
        buildAnomalies.push({
          type: 'BUILD_MODIFIED',
          detail: installation.buildFingerprint ?? null,
          occurredAt: now.toISOString(),
        });
      }

      const expectedVersion = this.configService.get<string>(
        'MEDIQORA_EXPECTED_APP_VERSION',
      );
      if (
        expectedVersion &&
        input.appVersion &&
        input.appVersion !== expectedVersion
      ) {
        buildAnomalies.push({
          type: 'APP_VERSION_MISMATCH',
          detail: `attendu=${expectedVersion} recu=${input.appVersion}`,
          occurredAt: now.toISOString(),
        });
      }
    }

    const pushedLicense = installation.pendingLicenseFile ?? undefined;
    if (pushedLicense) {
      installation.pendingLicenseFile = null;
    }

    await this.registryRepo.save(installation);
    await this.recordAnomalies(installation.installationId, [
      ...(input.anomalies ?? []),
      ...buildAnomalies,
    ]);

    return {
      revoked: installation.status === InstallationStatus.REVOKED,
      status: installation.status,
      aiContract: {
        status: installation.aiStatus,
        providerMode: installation.aiProviderMode,
        includedRequests: installation.aiIncludedRequests ?? null,
        monthlyBudgetUsd: this.toNumber(installation.aiMonthlyBudgetUsd),
        overageAllowed: installation.aiOverageAllowed,
        expiresAt: installation.aiExpiresAt ?? null,
      },
      license: pushedLicense,
    };
  }

  async listAnomalies(query: {
    installationId?: string;
    limit?: number;
  }): Promise<InstallationAnomaly[]> {
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 100));
    return this.anomalyRepo.find({
      where: query.installationId
        ? { installationId: query.installationId }
        : {},
      order: { occurredAt: 'DESC' },
      take: limit,
    });
  }

  private computeBuildStatus(
    fingerprint: string | null,
  ): InstallationBuildStatus {
    const approved = this.getApprovedFingerprints();
    if (approved.length === 0 || !fingerprint) {
      return InstallationBuildStatus.UNKNOWN;
    }
    return approved.includes(fingerprint)
      ? InstallationBuildStatus.TRUSTED
      : InstallationBuildStatus.MODIFIED;
  }

  private getApprovedFingerprints(): string[] {
    const multi =
      this.configService.get<string>(
        'MEDIQORA_APPROVED_BUILD_FINGERPRINTS',
      ) || '';
    const single =
      this.configService.get<string>('MEDIQORA_APPROVED_BUILD_FINGERPRINT') ||
      '';

    return [...multi.split(','), single]
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
  }

  private async recordAnomalies(
    installationId: string,
    anomalies?: HeartbeatInput['anomalies'],
  ): Promise<void> {
    if (!anomalies || anomalies.length === 0) {
      return;
    }

    for (const anomaly of anomalies.slice(0, 50)) {
      const type = typeof anomaly?.type === 'string' ? anomaly.type.trim() : '';
      if (!type) {
        continue;
      }

      const occurredAt = anomaly.occurredAt
        ? new Date(anomaly.occurredAt)
        : new Date();
      if (Number.isNaN(occurredAt.getTime())) {
        continue;
      }

      try {
        const existing = await this.anomalyRepo.findOne({
          where: { installationId, type, occurredAt },
        });
        if (existing) {
          continue;
        }

        await this.anomalyRepo.save(
          this.anomalyRepo.create({
            installationId,
            type,
            detail: anomaly.detail ?? null,
            occurredAt,
          }),
        );

        this.logger.warn(
          `Anomalie de licence signalée (installation=${installationId}, type=${type}).`,
        );
      } catch (error) {
        this.logger.warn(
          `Échec d'enregistrement d'anomalie: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  private getKeyId(): string {
    return (
      this.configService.get<string>('MEDIQORA_LICENSE_KEY_ID') ||
      'mediqora-authority'
    );
  }

  private getPrivateKeyRaw(): string | null {
    const raw = this.configService.get<string>(
      'MEDIQORA_LICENSE_AUTHORITY_PRIVATE_KEY',
    );
    return raw && raw.trim() ? raw.trim() : null;
  }

  private getPublicKeyBase64(): string | null {
    try {
      const privateKey = importPrivateKey(this.getPrivateKeyRaw()!);
      const publicKey = createPublicKey(privateKey);
      return publicKey
        .export({ format: 'der', type: 'spki' })
        .toString('base64');
    } catch (error) {
      this.logger.error(
        `Clé privée de licence invalide: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private toNumber(value: unknown): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
