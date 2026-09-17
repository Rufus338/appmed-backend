// src/deployment/deployment.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import {
  DeploymentMode,
  DeploymentProfile,
  LicenseState,
} from './entities/deployment-profile.entity';
import { InstallFingerprintService } from './install-fingerprint.service';

export interface InstallationBinding {
  installationId?: string | null;
  installFingerprint?: string | null;
  structurePublicId?: string | null;
}

const PROFILE_CACHE_TTL_MS = 5000;

@Injectable()
export class DeploymentService {
  private readonly logger = new Logger(DeploymentService.name);
  private cachedProfile: DeploymentProfile | null = null;
  private cachedAt = 0;

  constructor(
    @InjectRepository(DeploymentProfile)
    private readonly profileRepo: Repository<DeploymentProfile>,
    private readonly configService: ConfigService,
    private readonly fingerprintService: InstallFingerprintService,
  ) {}

  private getEnvMode(): DeploymentMode {
    const raw = (
      this.configService.get<string>('MEDIQORA_DEPLOYMENT_MODE') || ''
    )
      .trim()
      .toUpperCase();
    return raw === DeploymentMode.ON_PREMISE
      ? DeploymentMode.ON_PREMISE
      : DeploymentMode.CLOUD;
  }

  async getProfile(): Promise<DeploymentProfile | null> {
    const now = Date.now();
    if (this.cachedProfile && now - this.cachedAt < PROFILE_CACHE_TTL_MS) {
      return this.cachedProfile;
    }

    const profile = await this.profileRepo.findOne({
      where: {},
      order: { id: 'ASC' },
    });
    this.cachedProfile = profile;
    this.cachedAt = now;
    return profile;
  }

  /**
   * Retourne le profil persistant s'il existe, sinon un profil transitoire
   * (non enregistré) dont le mode provient de l'environnement. Garantit la
   * rétrocompatibilité : aucune ligne `deployment_profile` => CLOUD.
   */
  async getEffectiveProfile(): Promise<DeploymentProfile> {
    const profile = await this.getProfile();
    if (profile) {
      return profile;
    }

    const transient = new DeploymentProfile();
    transient.deploymentMode = this.getEnvMode();
    transient.licenseState = LicenseState.UNLICENSED;
    transient.licenseGenerationHwm = 0;
    return transient;
  }

  async getMode(): Promise<DeploymentMode> {
    const profile = await this.getProfile();
    if (profile) {
      return profile.deploymentMode;
    }
    return this.getEnvMode();
  }

  async isOnPremise(): Promise<boolean> {
    return (await this.getMode()) === DeploymentMode.ON_PREMISE;
  }

  async isCloud(): Promise<boolean> {
    return (await this.getMode()) === DeploymentMode.CLOUD;
  }

  async getOrCreateProfile(): Promise<DeploymentProfile> {
    const existing = await this.getProfile();
    if (existing) {
      return existing;
    }

    const created = this.profileRepo.create({
      deploymentMode: this.getEnvMode(),
      deploymentModeLocked: false,
      // ✅ Identité locale générée au premier démarrage : permet à l'hôpital
      // de transmettre installation_id + empreinte à MediQora AVANT l'émission
      // de la licence.
      installationId: randomUUID(),
      installFingerprint: this.fingerprintService.computeFingerprint(),
      licenseState: LicenseState.UNLICENSED,
      licenseGenerationHwm: 0,
      licenseStateSince: new Date(),
    });

    const saved = await this.profileRepo.save(created);
    this.invalidateCache();
    this.logger.log(
      `Profil de déploiement créé (mode=${saved.deploymentMode}).`,
    );
    return saved;
  }

  async setMode(
    mode: DeploymentMode,
    lock = false,
  ): Promise<DeploymentProfile> {
    const profile = await this.getOrCreateProfile();
    profile.deploymentMode = mode;
    if (lock) {
      profile.deploymentModeLocked = true;
    }
    const saved = await this.profileRepo.save(profile);
    this.invalidateCache();
    return saved;
  }

  async lockMode(): Promise<void> {
    const profile = await this.getOrCreateProfile();
    if (!profile.deploymentModeLocked) {
      profile.deploymentModeLocked = true;
      await this.profileRepo.save(profile);
      this.invalidateCache();
    }
  }

  async setInstallationBinding(binding: InstallationBinding): Promise<void> {
    const profile = await this.getOrCreateProfile();
    if (binding.installationId) {
      profile.installationId = binding.installationId;
    }
    if (binding.installFingerprint) {
      profile.installFingerprint = binding.installFingerprint;
    }
    if (binding.structurePublicId) {
      profile.structurePublicId = binding.structurePublicId;
    }
    await this.profileRepo.save(profile);
    this.invalidateCache();
  }

  async bumpGenerationHwm(generation: number): Promise<void> {
    if (!Number.isFinite(generation) || generation <= 0) {
      return;
    }
    const profile = await this.getOrCreateProfile();
    if (generation > profile.licenseGenerationHwm) {
      profile.licenseGenerationHwm = generation;
      await this.profileRepo.save(profile);
      this.invalidateCache();
    }
  }

  async updateLicenseState(
    state: LicenseState,
    at: Date = new Date(),
  ): Promise<void> {
    const profile = await this.getOrCreateProfile();
    if (profile.licenseState !== state) {
      profile.licenseState = state;
      profile.licenseStateSince = at;
      await this.profileRepo.save(profile);
      this.invalidateCache();
    }
  }

  async touchLastSeen(at: Date = new Date()): Promise<void> {
    const profile = await this.getProfile();
    if (!profile) {
      return;
    }
    profile.lastSeenTimestamp = at;
    await this.profileRepo.save(profile);
    this.invalidateCache();
  }

  invalidateCache(): void {
    this.cachedProfile = null;
    this.cachedAt = 0;
  }
}
