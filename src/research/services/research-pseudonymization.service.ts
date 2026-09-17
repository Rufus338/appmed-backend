import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { FORBIDDEN_SPEC_KEYS } from '../enums/research.enums';

/**
 * 🔐 Pseudonymisation tenant-scopée.
 *
 * Propriétés garanties :
 * - **Sal par hôpital** : dérivé (HMAC-SHA256) du secret maître + `tenantId`.
 *   Deux hôpitaux ne peuvent jamais produire le même pseudonyme pour le même
 *   patient — aucune pseudonymisation globale n'existe.
 * - **Déterminisme** : le même couple (tenant, patient) donne toujours le même
 *   PID pour une version de sel donnée (analyses longitudinales possibles).
 * - **Non réversible** : HMAC-SHA256 à sens unique, sans table de correspondance.
 * - **Décalage de dates** déterministe et borné (± 14 jours) par patient.
 *
 * ⚠️ Le secret maître est lu dans `RESEARCH_PSEUDONYMIZATION_SECRET`. Son absence
 * fait échouer l'opération explicitement (jamais de sel de repli silencieux).
 */
@Injectable()
export class ResearchPseudonymizationService {
  private readonly logger = new Logger(ResearchPseudonymizationService.name);
  private readonly saltCache = new Map<number, Buffer>();

  private static readonly SALT_VERSION = 'v1';
  private static readonly UNLOCKED_SALT_PREFIX = 'unlocked';

  constructor(private readonly configService: ConfigService) {}

  getSaltVersion(): string {
    return ResearchPseudonymizationService.SALT_VERSION;
  }

  /** Sel dérivé pour un hôpital donné (mémoïsé, jamais journalisé). */
  getTenantSalt(tenantId: number): Buffer {
    if (!Number.isInteger(tenantId) || tenantId <= 0) {
      throw new BadRequestException('tenantId invalide pour la pseudonymisation');
    }
    const cached = this.saltCache.get(tenantId);
    if (cached) {
      return cached;
    }

    const master = this.getMasterSecret();
    const salt = createHmac('sha256', master)
      .update(
        `${ResearchPseudonymizationService.UNLOCKED_SALT_PREFIX}:tenant:${tenantId}:${ResearchPseudonymizationService.SALT_VERSION}`,
      )
      .digest();
    this.saltCache.set(tenantId, salt);
    return salt;
  }

  /** Identifiant pseudonyme stable d'un patient À L'INTÉRIEUR d'un hôpital. */
  pseudonymizePatient(tenantId: number, patientId: number | string): string {
    const salt = this.getTenantSalt(tenantId);
    return createHmac('sha256', salt)
      .update(`patient:${String(patientId)}`)
      .digest('hex');
  }

  /**
   * Décalage de date déterministe (jours), borné à ± 14 jours, propre au
   * couple (hôpital, patient). Ne préserve pas la date réelle.
   */
  getDateShiftDays(tenantId: number, patientId: number | string): number {
    const salt = this.getTenantSalt(tenantId);
    const digest = createHmac('sha256', salt)
      .update(`date-shift:${String(patientId)}`)
      .digest();
    const value = digest.readUInt32BE(0) % 29; // 0..28
    return value - 14; // -14..14
  }

  shiftDate(tenantId: number, patientId: number | string, date: Date): Date {
    const shifted = new Date(date.getTime());
    shifted.setUTCDate(
      shifted.getUTCDate() + this.getDateShiftDays(tenantId, patientId),
    );
    return shifted;
  }

  /** Hash tenant-scopé d'une spec (reproductibilité des exécutions). */
  hashSpec(tenantId: number, spec: unknown): string {
    const salt = this.getTenantSalt(tenantId);
    return createHmac('sha256', salt)
      .update(this.stableStringify(spec))
      .digest('hex');
  }

  /**
   * Invariant fort : une spec d'étude ne doit contenir AUCUN identifiant direct
   * ni champ de scope. Lève une exception si un tel champ est présent.
   */
  assertNoDirectIdentifiers(spec: unknown): void {
    const found = this.findForbiddenKeys(spec);
    if (found.length > 0) {
      throw new BadRequestException(
        `La spécification contient des champs interdits : ${found.join(', ')}`,
      );
    }
  }

  containsDirectIdentifiers(spec: unknown): boolean {
    return this.findForbiddenKeys(spec).length > 0;
  }

  private findForbiddenKeys(value: unknown, path = '$'): string[] {
    if (value === null || value === undefined) {
      return [];
    }
    if (Array.isArray(value)) {
      return value.flatMap((item, index) =>
        this.findForbiddenKeys(item, `${path}[${index}]`),
      );
    }
    if (typeof value === 'object') {
      const found: string[] = [];
      for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        const normalised = key.toLowerCase().replace(/[\s_-]/g, '');
        if (
          FORBIDDEN_SPEC_KEYS.some(
            (forbidden) => forbidden.replace(/[\s_-]/g, '') === normalised,
          )
        ) {
          found.push(`${path}.${key}`);
        }
        found.push(...this.findForbiddenKeys(child, `${path}.${key}`));
      }
      return found;
    }
    return [];
  }

  private getMasterSecret(): string {
    const secret =
      this.configService?.get<string>('RESEARCH_PSEUDONYMIZATION_SECRET') ||
      process.env.RESEARCH_PSEUDONYMIZATION_SECRET;
    if (!secret || secret.length < 16) {
      throw new BadRequestException(
        'RESEARCH_PSEUDONYMIZATION_SECRET manquant ou trop court : pseudonymisation impossible',
      );
    }
    return secret;
  }

  private stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value) ?? 'null';
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return `{${entries
      .map(([key, child]) => `${JSON.stringify(key)}:${this.stableStringify(child)}`)
      .join(',')}}`;
  }
}
