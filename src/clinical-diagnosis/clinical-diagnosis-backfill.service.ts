import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { ClinicalDiagnosis } from './clinical-diagnosis.entity';
import {
  DiagnosisCertainty,
  DiagnosisClinicalStatus,
  DiagnosisEncounterType,
  DiagnosisMappingStatus,
  DiagnosisRecordStatus,
  DiagnosisRole,
  DiagnosisSourceType,
} from './enums/clinical-diagnosis.enums';
import { ClinicalCriticalityLevel } from '../clinical-context/enums/clinical-context.enums';
import { decouperTermesCliniques } from '../common/utils/clinical-text.util';
import { DiagnosisNormalizerService } from './diagnosis-normalizer.service';

export type BackfillSource =
  | 'HOSPITALIZATION_FOLLOWUP'
  | 'CONSULTATION'
  | 'EXAMEN'
  | 'DOSSIER_MEDICAL'
  | 'ACTE_CHIRURGICAL'
  | 'HOSPITALIZATION_ADMISSION_REASON';

export interface BackfillOptions {
  source: BackfillSource;
  tenantId?: number;
  batchSize?: number;
  dryRun?: boolean;
}

export interface BackfillReport {
  runId: string;
  source: BackfillSource;
  scanned: number;
  green: number;
  yellow: number;
  red: number;
  skipped: number;
  created: number;
  dryRun: boolean;
}

interface BackfillCandidate {
  tenantId: number;
  patientId: number;
  encounterType: DiagnosisEncounterType;
  encounterId: number;
  hospitalizationId: number | null;
  departmentId: number | null;
  practitionerMembershipId: string | null;
  diagnosedAt: Date;
  role: DiagnosisRole;
  certainty: DiagnosisCertainty;
  origin: string;
  sourceId: string;
}

/**
 * 🔁 Backfill non destructif des diagnostics historiques.
 *
 * Lit le texte clinique existant, tente une normalisation, puis écrit des lignes
 * `clinical_diagnosis`. **Aucune source n'est jamais modifiée ni supprimée** :
 * les colonnes d'origine restent la référence médico-légale.
 *
 * Un `backfillRunId` est généré par exécution, ce qui permet un rollback ciblé :
 * `DELETE FROM clinical_diagnosis WHERE "sourceType" = 'BACKFILL' AND "backfillRunId" = :id`.
 */
@Injectable()
export class ClinicalDiagnosisBackfillService {
  private readonly logger = new Logger(ClinicalDiagnosisBackfillService.name);

  constructor(
    @InjectRepository(ClinicalDiagnosis)
    private readonly repo: Repository<ClinicalDiagnosis>,
    private readonly dataSource: DataSource,
    private readonly normalizer: DiagnosisNormalizerService,
  ) {}

  async run(options: BackfillOptions): Promise<BackfillReport> {
    const batchSize = Math.min(Math.max(options.batchSize ?? 500, 1), 2000);
    const dryRun = options.dryRun ?? false;
    const runId = randomUUID();

    const report: BackfillReport = {
      runId,
      source: options.source,
      scanned: 0,
      green: 0,
      yellow: 0,
      red: 0,
      skipped: 0,
      created: 0,
      dryRun,
    };

    const existingCache = new Map<string, Set<string>>();
    let lastId = 0;

    for (;;) {
      const batch = await this.fetchBatch(
        options.source,
        options.tenantId,
        lastId,
        batchSize,
      );
      if (batch.length === 0) {
        break;
      }
      lastId = batch[batch.length - 1]!.id;

      for (const row of batch) {
        for (const candidate of this.buildCandidates(options.source, row)) {
          report.scanned += 1;
          const origin = candidate.origin.trim();
          if (!origin) {
            report.skipped += 1;
            continue;
          }

          const resolution = await this.normalizer.resolve(
            candidate.tenantId,
            origin,
          );

          // Source 7 : admissionReason n'est un diagnostic que si la
          // correspondance est certaine (sinon c'est un motif, pas un diagnostic).
          if (
            options.source === 'HOSPITALIZATION_ADMISSION_REASON' &&
            resolution.mappingStatus !== DiagnosisMappingStatus.AUTO_EXACT
          ) {
            report.skipped += 1;
            continue;
          }

          switch (resolution.mappingStatus) {
            case DiagnosisMappingStatus.AUTO_EXACT:
            case DiagnosisMappingStatus.MANUAL_SELECTED:
              report.green += 1;
              break;
            case DiagnosisMappingStatus.AUTO_FUZZY:
            case DiagnosisMappingStatus.REVIEWED:
              report.yellow += 1;
              break;
            default:
              report.red += 1;
              break;
          }

          if (dryRun) {
            continue;
          }

          const created = await this.persistCandidate(
            candidate,
            resolution,
            runId,
            existingCache,
          );
          if (created) {
            report.created += 1;
          } else {
            report.skipped += 1;
          }
        }
      }
    }

    this.logger.log(
      `Backfill ${options.source} terminé (run ${runId}) : ` +
        `scannés=${report.scanned} verts=${report.green} ` +
        `jaunes=${report.yellow} rouges=${report.red} créés=${report.created}`,
    );

    return report;
  }

  /** Statut agrégé d'un lot de backfill (rollback info). */
  async getRunSummary(runId: string) {
    const total = await this.repo.count({ where: { backfillRunId: runId } });
    return { runId, created: total };
  }

  /**
   * Rollback ciblé : supprime **uniquement** les lignes issues d'un lot de
   * backfill. Les données saisies par des praticiens ne sont jamais touchées.
   */
  async rollback(runId: string): Promise<{ deleted: number }> {
    const result = await this.repo
      .createQueryBuilder()
      .delete()
      .from(ClinicalDiagnosis)
      .where('"sourceType" = :sourceType', {
        sourceType: DiagnosisSourceType.BACKFILL,
      })
      .andWhere('"backfillRunId" = :runId', { runId })
      .execute();
    return { deleted: result.affected ?? 0 };
  }

  private async persistCandidate(
    candidate: BackfillCandidate,
    resolution: Awaited<ReturnType<DiagnosisNormalizerService['resolve']>>,
    runId: string,
    existingCache: Map<string, Set<string>>,
  ): Promise<boolean> {
    const encounterKey = `${candidate.tenantId}|${candidate.encounterType}|${candidate.encounterId}`;

    if (!existingCache.has(encounterKey)) {
      const rows = await this.repo.find({
        where: {
          tenantId: candidate.tenantId,
          encounterType: candidate.encounterType,
          encounterId: candidate.encounterId,
          recordStatus: DiagnosisRecordStatus.CURRENT,
        },
        select: ['dictionaryId', 'normalizedKey', 'role'],
      });
      existingCache.set(
        encounterKey,
        new Set(
          rows.map(
            (row) =>
              `${
                row.dictionaryId != null
                  ? `dict:${row.dictionaryId}`
                  : `key:${row.normalizedKey}`
              }|role:${row.role}`,
          ),
        ),
      );
    }

    const identity = `${
      resolution.dictionaryId != null
        ? `dict:${resolution.dictionaryId}`
        : `key:${resolution.normalizedKey}`
    }|role:${candidate.role}`;

    const known = existingCache.get(encounterKey)!;
    if (known.has(identity)) {
      return false;
    }

    const entity = this.repo.create({
      tenantId: candidate.tenantId,
      patientId: candidate.patientId,
      encounterType: candidate.encounterType,
      encounterId: candidate.encounterId,
      hospitalizationId: candidate.hospitalizationId,
      dictionaryId: resolution.dictionaryId,
      label: resolution.label,
      normalizedKey: resolution.normalizedKey,
      cim10Code: resolution.cim10Code,
      role: candidate.role,
      certainty: candidate.certainty,
      clinicalStatus: DiagnosisClinicalStatus.ACTIVE,
      recordStatus: DiagnosisRecordStatus.CURRENT,
      diagnosedAt: candidate.diagnosedAt,
      departmentId: candidate.departmentId,
      practitionerMembershipId: candidate.practitionerMembershipId,
      criticality: ClinicalCriticalityLevel.UNKNOWN,
      sourceType: DiagnosisSourceType.BACKFILL,
      sourceId: candidate.sourceId,
      mappingStatus: resolution.mappingStatus,
      confidence: resolution.confidence,
      origin: candidate.origin,
      versionGroupId: null,
      backfillRunId: runId,
    });

    try {
      await this.repo.save(entity);
      known.add(identity);
      return true;
    } catch (error) {
      this.logger.warn(
        `Backfill : insertion ignorée (${candidate.encounterType}#${candidate.encounterId}) — ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  private async fetchBatch(
    source: BackfillSource,
    tenantId: number | undefined,
    lastId: number,
    limit: number,
  ): Promise<Array<Record<string, any>>> {
    const tenantFilter = tenantId ? `AND h."userId" = $2` : '';
    const params: any[] = tenantId ? [lastId, tenantId, limit] : [lastId, limit];
    const limitParam = tenantId ? `$3` : `$2`;

    switch (source) {
      case 'HOSPITALIZATION_FOLLOWUP':
        return this.dataSource.query(
          `SELECT f.id, f."dateTime", f.soap,
                  h."userId" AS tenant_id, h."patientId", h."departmentId",
                  f."staffMembershipId", h.id AS hospitalization_id
             FROM "hospitalization_followup" f
             JOIN "hospitalization" h ON h.id = f."hospitalizationId"
            WHERE f.id > $1 AND f.soap IS NOT NULL ${tenantFilter}
            ORDER BY f.id ASC LIMIT ${limitParam}`,
          params,
        );

      case 'CONSULTATION':
        return this.dataSource.query(
          `SELECT c.id, c."createdAt", c."hypotheseDiagnostique" AS origin,
                  c."userId" AS tenant_id, c."patientId", c."departmentId",
                  c."medecinMembershipId"
             FROM "consultation" c
            WHERE c.id > $1
              AND c."hypotheseDiagnostique" IS NOT NULL
              AND btrim(c."hypotheseDiagnostique") <> ''
              ${tenantId ? 'AND c."userId" = $2' : ''}
            ORDER BY c.id ASC LIMIT ${limitParam}`,
          params,
        );

      case 'EXAMEN':
        return this.dataSource.query(
          `SELECT e.id, COALESCE(e."dateReceptionResultats", e."datePrescription") AS occurred_at,
                  e."diagnosticsConfirmes",
                  e."userId" AS tenant_id, e."patientId",
                  e."consultationId", e."hospitalisationId", e."hospitalizationFollowUpId",
                  e."createdByMembershipId"
             FROM "examens" e
            WHERE e.id > $1
              AND e."diagnosticsConfirmes" IS NOT NULL
              ${tenantId ? 'AND e."userId" = $2' : ''}
            ORDER BY e.id ASC LIMIT ${limitParam}`,
          params,
        );

      case 'DOSSIER_MEDICAL':
        return this.dataSource.query(
          `SELECT d.id, d."createdAt", d."diagnosticsConfirmes", d."typeSource",
                  d."userId" AS tenant_id, d."patientId"
             FROM "dossier_medical" d
            WHERE d.id > $1
              AND d."diagnosticsConfirmes" IS NOT NULL
              ${tenantId ? 'AND d."userId" = $2' : ''}
            ORDER BY d.id ASC LIMIT ${limitParam}`,
          params,
        );

      case 'ACTE_CHIRURGICAL':
        return this.dataSource.query(
          `SELECT a.id, a."dateOperation" AS occurred_at,
                  a."diagnosticPreOp", a."diagnosticPostOp",
                  a."userId" AS tenant_id, a."patientId", a."consultationId"
             FROM "acte_chirurgical" a
            WHERE a.id > $1
              AND (
                (a."diagnosticPreOp" IS NOT NULL AND btrim(a."diagnosticPreOp") <> '')
                OR (a."diagnosticPostOp" IS NOT NULL AND btrim(a."diagnosticPostOp") <> '')
              )
              ${tenantId ? 'AND a."userId" = $2' : ''}
            ORDER BY a.id ASC LIMIT ${limitParam}`,
          params,
        );

      case 'HOSPITALIZATION_ADMISSION_REASON':
        return this.dataSource.query(
          `SELECT h.id, h."admissionDate" AS occurred_at, h."admissionReason" AS origin,
                  h."userId" AS tenant_id, h."patientId", h."departmentId",
                  h."responsibleDoctorMembershipId"
             FROM "hospitalization" h
            WHERE h.id > $1
              AND h."admissionReason" IS NOT NULL
              AND btrim(h."admissionReason") <> ''
              ${tenantId ? 'AND h."userId" = $2' : ''}
            ORDER BY h.id ASC LIMIT ${limitParam}`,
          params,
        );

      default:
        return [];
    }
  }

  private buildCandidates(
    source: BackfillSource,
    row: Record<string, any>,
  ): BackfillCandidate[] {
    const tenantId = Number(row.tenant_id);
    const patientId = Number(row.patientId);
    if (!tenantId || !patientId) {
      return [];
    }

    switch (source) {
      case 'HOSPITALIZATION_FOLLOWUP': {
        const soap = this.parseJson(row.soap);
        const diagnostics = soap?.appreciation?.diagnostics ?? [];
        const evolution = soap?.appreciation?.evolution;
        const certainty =
          evolution && evolution !== 'STATIONNAIRE'
            ? DiagnosisCertainty.CONFIRMED
            : DiagnosisCertainty.SUSPECTED;
        const occurredAt = this.toDate(row.dateTime);
        return (Array.isArray(diagnostics) ? diagnostics : [])
          .filter((d: any) => d && typeof d.libelle === 'string' && d.libelle.trim())
          .map((d: any) => ({
            tenantId,
            patientId,
            encounterType: DiagnosisEncounterType.HOSPITALIZATION_FOLLOWUP,
            encounterId: Number(row.id),
            hospitalizationId: Number(row.hospitalization_id),
            departmentId: row.departmentId ? Number(row.departmentId) : null,
            practitionerMembershipId: row.staffMembershipId ?? null,
            diagnosedAt: occurredAt,
            role: this.normalizeRole(d.type),
            certainty,
            origin: String(d.libelle),
            sourceId: `hospitalization_followup:${row.id}`,
          }));
      }

      case 'CONSULTATION':
        return this.splitCandidates(row.origin).map((term) => ({
          tenantId,
          patientId,
          encounterType: DiagnosisEncounterType.CONSULTATION,
          encounterId: Number(row.id),
          hospitalizationId: null,
          departmentId: row.departmentId ? Number(row.departmentId) : null,
          practitionerMembershipId: row.medecinMembershipId ?? null,
          diagnosedAt: this.toDate(row.createdAt),
          role: DiagnosisRole.PRINCIPAL,
          certainty: DiagnosisCertainty.SUSPECTED,
          origin: term,
          sourceId: `consultation:${row.id}`,
        }));

      case 'EXAMEN': {
        const ids = this.parseJson(row.diagnosticsConfirmes);
        const occurredAt = this.toDate(row.occurred_at);
        const hospitalizationId = row.hospitalisationId
          ? Number(row.hospitalisationId)
          : null;
        return this.asList(ids).map((term) => ({
          tenantId,
          patientId,
          encounterType: row.hospitalizationFollowUpId
            ? DiagnosisEncounterType.HOSPITALIZATION_FOLLOWUP
            : DiagnosisEncounterType.EXAMEN,
          encounterId: row.hospitalizationFollowUpId
            ? Number(row.hospitalizationFollowUpId)
            : Number(row.id),
          hospitalizationId,
          departmentId: null,
          practitionerMembershipId: row.createdByMembershipId ?? null,
          diagnosedAt: occurredAt,
          role: DiagnosisRole.PRINCIPAL,
          certainty: DiagnosisCertainty.CONFIRMED,
          origin: term,
          sourceId: `examens:${row.id}`,
        }));
      }

      case 'DOSSIER_MEDICAL': {
        const ids = this.parseJson(row.diagnosticsConfirmes);
        const mapping = this.mapDossierEncounter(row.typeSource, Number(row.id));
        return this.asList(ids).map((term) => ({
          tenantId,
          patientId,
          encounterType: mapping.encounterType,
          encounterId: mapping.encounterId,
          hospitalizationId: null,
          departmentId: null,
          practitionerMembershipId: null,
          diagnosedAt: this.toDate(row.createdAt),
          role: DiagnosisRole.PRINCIPAL,
          certainty: DiagnosisCertainty.CONFIRMED,
          origin: term,
          sourceId: `dossier_medical:${row.id}`,
        }));
      }

      case 'ACTE_CHIRURGICAL': {
        const occurredAt = this.toDate(row.occurred_at);
        const candidates: BackfillCandidate[] = [];
        const base = {
          tenantId,
          patientId,
          encounterType: DiagnosisEncounterType.ACTE_CHIRURGICAL,
          encounterId: Number(row.id),
          hospitalizationId: null,
          departmentId: null,
          practitionerMembershipId: null,
          diagnosedAt: occurredAt,
          role: DiagnosisRole.PRINCIPAL,
          sourceId: `acte_chirurgical:${row.id}`,
        };
        for (const term of this.splitCandidates(row.diagnosticPreOp)) {
          candidates.push({
            ...base,
            certainty: DiagnosisCertainty.SUSPECTED,
            origin: term,
          });
        }
        for (const term of this.splitCandidates(row.diagnosticPostOp)) {
          candidates.push({
            ...base,
            certainty: DiagnosisCertainty.CONFIRMED,
            origin: term,
          });
        }
        return candidates;
      }

      case 'HOSPITALIZATION_ADMISSION_REASON':
        return this.splitCandidates(row.origin).map((term) => ({
          tenantId,
          patientId,
          encounterType: DiagnosisEncounterType.HOSPITALIZATION,
          encounterId: Number(row.id),
          hospitalizationId: Number(row.id),
          departmentId: row.departmentId ? Number(row.departmentId) : null,
          practitionerMembershipId: row.responsibleDoctorMembershipId ?? null,
          diagnosedAt: this.toDate(row.occurred_at),
          role: DiagnosisRole.PRINCIPAL,
          certainty: DiagnosisCertainty.SUSPECTED,
          origin: term,
          sourceId: `hospitalization:${row.id}`,
        }));

      default:
        return [];
    }
  }

  private mapDossierEncounter(
    typeSource: string | null,
    id: number,
  ): { encounterType: DiagnosisEncounterType; encounterId: number } {
    const value = (typeSource ?? '').toLowerCase();
    if (value.includes('consult')) {
      return { encounterType: DiagnosisEncounterType.CONSULTATION, encounterId: id };
    }
    if (value.includes('hospital')) {
      return {
        encounterType: DiagnosisEncounterType.HOSPITALIZATION,
        encounterId: id,
      };
    }
    if (value.includes('examen')) {
      return { encounterType: DiagnosisEncounterType.EXAMEN, encounterId: id };
    }
    return {
      encounterType: DiagnosisEncounterType.MANUAL_REVIEW,
      encounterId: id,
    };
  }

  private splitCandidates(value: unknown): string[] {
    if (!value) {
      return [];
    }
    return decouperTermesCliniques(String(value))
      .map((term) => term.replace(/\((probable|possible|suspect[ée]?e?)\)/gi, '').trim())
      .filter((term) => term.length > 0);
  }

  private asList(value: unknown): string[] {
    if (!value) {
      return [];
    }
    if (Array.isArray(value)) {
      return value
        .map((item) =>
          typeof item === 'string' ? item : String(item?.diagnostic ?? ''),
        )
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return this.splitCandidates(value);
  }

  private parseJson(value: unknown): any {
    if (value == null) {
      return null;
    }
    if (typeof value === 'object') {
      return value;
    }
    try {
      return JSON.parse(String(value));
    } catch {
      return null;
    }
  }

  private toDate(value: unknown): Date {
    if (value instanceof Date) {
      return value;
    }
    if (value) {
      const parsed = new Date(String(value));
      if (!Number.isNaN(parsed.getTime())) {
        return parsed;
      }
    }
    return new Date();
  }

  private normalizeRole(value: unknown): DiagnosisRole {
    const role = String(value ?? '').toUpperCase();
    if (role === 'ASSOCIE' || role === 'ASSOCIÉ') {
      return DiagnosisRole.ASSOCIE;
    }
    if (role === 'COMPLICATION') {
      return DiagnosisRole.COMPLICATION;
    }
    return DiagnosisRole.PRINCIPAL;
  }
}
