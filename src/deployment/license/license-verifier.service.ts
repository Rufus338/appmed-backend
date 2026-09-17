// src/deployment/license/license-verifier.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { KeyObject } from 'crypto';
import { importPublicKey, verifySignature } from './license-crypto.util';
import {
  LicensePayload,
  LicenseVerificationContext,
  LicenseVerificationInput,
  LicenseVerificationResult,
  LicenseVerificationStatus,
} from './license.types';

interface RawPayloadCandidate {
  license_id?: unknown;
  key_id?: unknown;
  license_type?: unknown;
  installation_id?: unknown;
  deployment_mode?: unknown;
  issued_at?: unknown;
  not_before?: unknown;
  expires_at?: unknown;
  grace_period_days?: unknown;
  license_generation?: unknown;
}

@Injectable()
export class LicenseVerifierService {
  private readonly logger = new Logger(LicenseVerifierService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    return Object.keys(this.loadPublicKeys()).length > 0;
  }

  verify(
    input: LicenseVerificationInput,
    context: LicenseVerificationContext = {},
  ): LicenseVerificationResult {
    const parsed = this.parseRaw(input.payloadRaw);
    if (!parsed) {
      return this.fail(
        LicenseVerificationStatus.MALFORMED_PAYLOAD,
        'Le payload de licence est un JSON invalide.',
      );
    }

    if (
      input.keyId &&
      typeof parsed.key_id === 'string' &&
      input.keyId !== parsed.key_id
    ) {
      return this.fail(
        LicenseVerificationStatus.MALFORMED_PAYLOAD,
        "Le key_id de l'enveloppe ne correspond pas au payload.",
      );
    }

    const keyId =
      (typeof parsed.key_id === 'string' && parsed.key_id) ||
      (input.keyId ?? null);

    if (!keyId) {
      return this.fail(
        LicenseVerificationStatus.MALFORMED_PAYLOAD,
        'key_id manquant dans le payload.',
      );
    }

    const publicKey = this.resolvePublicKey(keyId);
    if (!publicKey) {
      return this.fail(
        LicenseVerificationStatus.UNKNOWN_KEY,
        `Aucune clé publique configurée pour key_id="${keyId}".`,
      );
    }

    if (!verifySignature(input.payloadRaw, input.signature, publicKey)) {
      return this.fail(
        LicenseVerificationStatus.SIGNATURE_INVALID,
        'La signature Ed25519 de la licence est invalide.',
      );
    }

    const payload = this.toLicensePayload(parsed);
    if (!payload) {
      return this.fail(
        LicenseVerificationStatus.MALFORMED_PAYLOAD,
        'Le payload signé ne respecte pas la structure attendue.',
      );
    }

    const issuedAt = this.parseDate(payload.issued_at);
    const notBefore = this.parseDate(payload.not_before);
    const expiresAt = this.parseDate(payload.expires_at);
    if (!issuedAt || !notBefore || !expiresAt) {
      return this.fail(
        LicenseVerificationStatus.MALFORMED_PAYLOAD,
        'Les dates de la licence sont invalides.',
      );
    }

    if (
      context.installationId &&
      payload.installation_id !== context.installationId
    ) {
      return this.fail(
        LicenseVerificationStatus.INSTALLATION_MISMATCH,
        "L'installation_id de la licence ne correspond pas à cette installation.",
        payload,
      );
    }

    if (
      payload.install_fingerprint &&
      context.installFingerprint &&
      payload.install_fingerprint !== context.installFingerprint
    ) {
      return this.fail(
        LicenseVerificationStatus.FINGERPRINT_MISMATCH,
        "L'empreinte serveur de la licence ne correspond pas à cette installation.",
        payload,
      );
    }

    if (
      typeof context.currentGenerationHwm === 'number' &&
      payload.license_generation < context.currentGenerationHwm
    ) {
      return this.fail(
        LicenseVerificationStatus.GENERATION_ROLLBACK,
        `Génération de licence ${payload.license_generation} inférieure au high-water mark ${context.currentGenerationHwm}.`,
        payload,
      );
    }

    const now = context.now ?? new Date();
    if (now.getTime() < notBefore.getTime()) {
      return this.fail(
        LicenseVerificationStatus.NOT_YET_VALID,
        'La licence n’est pas encore valide (not_before dans le futur).',
        payload,
      );
    }

    const graceDays =
      Number.isFinite(payload.grace_period_days) && payload.grace_period_days > 0
        ? payload.grace_period_days
        : 0;
    const graceEnd = new Date(
      expiresAt.getTime() + graceDays * 24 * 60 * 60 * 1000,
    );

    if (now.getTime() > graceEnd.getTime()) {
      return this.fail(
        LicenseVerificationStatus.EXPIRED,
        'La licence et sa période de grâce sont expirées.',
        payload,
      );
    }

    if (now.getTime() > expiresAt.getTime()) {
      return {
        valid: true,
        status: LicenseVerificationStatus.IN_GRACE,
        reason:
          'La licence est expirée mais reste dans sa période de grâce.',
        payload,
      };
    }

    return {
      valid: true,
      status: LicenseVerificationStatus.VALID,
      reason: 'Licence valide.',
      payload,
    };
  }

  private loadPublicKeys(): Record<string, string> {
    const json = this.configService.get<string>(
      'MEDIQORA_LICENSE_PUBLIC_KEYS',
    );
    if (json) {
      try {
        const parsed: unknown = JSON.parse(json);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const entries = Object.entries(parsed as Record<string, unknown>);
          const result: Record<string, string> = {};
          for (const [key, value] of entries) {
            if (typeof value === 'string' && value.trim()) {
              result[key] = value;
            }
          }
          if (Object.keys(result).length > 0) {
            return result;
          }
        }
      } catch {
        this.logger.warn(
          'MEDIQORA_LICENSE_PUBLIC_KEYS est défini mais n’est pas un JSON valide.',
        );
      }
    }

    const single = this.configService.get<string>(
      'MEDIQORA_LICENSE_PUBLIC_KEY',
    );
    if (single && single.trim()) {
      const keyId =
        this.configService.get<string>('MEDIQORA_LICENSE_KEY_ID') || 'default';
      return { [keyId]: single };
    }

    return {};
  }

  private resolvePublicKey(keyId: string): KeyObject | null {
    const keys = this.loadPublicKeys();
    const raw = keys[keyId];
    if (!raw) {
      return null;
    }

    try {
      return importPublicKey(raw);
    } catch {
      this.logger.error(
        `Clé publique de licence invalide pour key_id="${keyId}".`,
      );
      return null;
    }
  }

  private parseRaw(payloadRaw: string): RawPayloadCandidate | null {
    if (typeof payloadRaw !== 'string' || !payloadRaw.trim()) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(payloadRaw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      return parsed as RawPayloadCandidate;
    } catch {
      return null;
    }
  }

  private toLicensePayload(
    parsed: RawPayloadCandidate,
  ): LicensePayload | null {
    if (
      typeof parsed.license_id !== 'string' ||
      !parsed.license_id ||
      typeof parsed.key_id !== 'string' ||
      !parsed.key_id ||
      typeof parsed.license_type !== 'string' ||
      !parsed.license_type ||
      typeof parsed.installation_id !== 'string' ||
      !parsed.installation_id ||
      typeof parsed.deployment_mode !== 'string' ||
      !parsed.deployment_mode ||
      typeof parsed.issued_at !== 'string' ||
      typeof parsed.not_before !== 'string' ||
      typeof parsed.expires_at !== 'string' ||
      typeof parsed.grace_period_days !== 'number' ||
      !Number.isFinite(parsed.grace_period_days) ||
      parsed.grace_period_days < 0 ||
      typeof parsed.license_generation !== 'number' ||
      !Number.isInteger(parsed.license_generation) ||
      parsed.license_generation < 1
    ) {
      return null;
    }

    return parsed as unknown as LicensePayload;
  }

  private parseDate(value: string): Date | null {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return date;
  }

  private fail(
    status: LicenseVerificationStatus,
    reason: string,
    payload?: LicensePayload,
  ): LicenseVerificationResult {
    return { valid: false, status, reason, payload };
  }
}
