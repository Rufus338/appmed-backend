import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { ClinicalDiagnosis } from './clinical-diagnosis.entity';
import { DiagnosisDictionary } from '../diagnosis/diagnosis-dictionary.entity';
import { DiagnosisInputDto } from './dto/diagnosis-input.dto';
import { DiagnosisNormalizerService } from './diagnosis-normalizer.service';
import { normaliserCleClinique } from '../common/utils/clinical-text.util';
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

export interface ReplaceDiagnosesInput {
  tenantId: number;
  patientId: number;
  encounterType: DiagnosisEncounterType;
  encounterId: number;
  hospitalizationId?: number | null;
  departmentId?: number | null;
  practitionerMembershipId?: string | null;
  diagnosedAt: Date;
  sourceType?: DiagnosisSourceType;
  sourceId?: string | null;
  diagnoses: DiagnosisInputDto[];
  /**
   * EntityManager transactionnel optionnel : permet d'écrire les diagnostics
   * dans la **même transaction** que la rencontre (consultation, séjour...).
   */
  manager?: EntityManager;
}

export interface ReplaceDiagnosesResult {
  created: number;
  superseded: number;
  items: ClinicalDiagnosis[];
}

/**
 * 🩺 Table de faits diagnostique, append-only et versionnée.
 *
 * Aucune suppression : `recordStatus` porte le versioning, `clinicalStatus`
 * l'état clinique, `certainty` le niveau de preuve. Les trois sont indépendants.
 */
@Injectable()
export class ClinicalDiagnosisService {
  constructor(
    @InjectRepository(ClinicalDiagnosis)
    private readonly repo: Repository<ClinicalDiagnosis>,
    @InjectRepository(DiagnosisDictionary)
    private readonly dictionaryRepository: Repository<DiagnosisDictionary>,
    private readonly normalizer: DiagnosisNormalizerService,
  ) {}

  /**
   * Remplace les diagnostics courants d'une rencontre.
   *
   * - Les lignes `CURRENT` existantes passent en `SUPERSEDED` (jamais supprimées).
   * - Les nouvelles lignes héritent du `versionGroupId` si et seulement si
   *   `(dictionaryId ?? normalizedKey)` et `role` sont identiques.
   * - Une complication ou un diagnostic différent démarre un nouveau groupe.
   */
  async replaceForEncounter(
    input: ReplaceDiagnosesInput,
  ): Promise<ReplaceDiagnosesResult> {
    const diagnoses = input.diagnoses ?? [];
    if (diagnoses.length === 0) {
      return { created: 0, superseded: 0, items: [] };
    }

    // Repo transactionnel si un EntityManager est fourni (même transaction
    // que la rencontre), sinon repo par défaut.
    const repo = input.manager
      ? input.manager.getRepository(ClinicalDiagnosis)
      : this.repo;

    // ✅ Batch : précharge tous les dictionnaires référencés par `dictionaryId`
    // en UNE requête (au lieu d'un findOne par diagnostic).
    const dictionaryRepo = input.manager
      ? input.manager.getRepository(DiagnosisDictionary)
      : this.dictionaryRepository;
    const dictionaryIds = [
      ...new Set(
        diagnoses
          .map((d) => d.dictionaryId)
          .filter((id): id is number => id != null),
      ),
    ];
    const dictionaryById = new Map<number, DiagnosisDictionary>();
    if (dictionaryIds.length > 0) {
      const rows = await dictionaryRepo.find({
        where: { id: In(dictionaryIds) },
      });
      for (const row of rows) {
        dictionaryById.set(row.id, row);
      }
    }

    const existing = await repo.find({
      where: {
        tenantId: input.tenantId,
        encounterType: input.encounterType,
        encounterId: input.encounterId,
        recordStatus: DiagnosisRecordStatus.CURRENT,
      },
    });

    const existingByIdentity = new Map<string, ClinicalDiagnosis>();
    for (const row of existing) {
      existingByIdentity.set(this.identityKey(row), row);
    }

    // 1) Versioning : tout le courant devient SUPERSEDED.
    for (const row of existing) {
      row.recordStatus = DiagnosisRecordStatus.SUPERSEDED;
    }
    if (existing.length > 0) {
      await repo.save(existing);
    }

    // 2) Insertion des nouvelles versions (dédupliquées par identité).
    const seen = new Set<string>();
    const toCreate: ClinicalDiagnosis[] = [];

    for (const dto of diagnoses) {
      const resolved = await this.resolveInput(
        input.tenantId,
        dto,
        dictionaryById,
      );
      const role = dto.role ?? DiagnosisRole.PRINCIPAL;
      const identity = this.identityKeyFrom(role, resolved.dictionaryId, resolved.normalizedKey);

      if (seen.has(identity)) {
        continue;
      }
      seen.add(identity);

      const previous = existingByIdentity.get(identity);
      const row = repo.create({
        tenantId: input.tenantId,
        patientId: input.patientId,
        encounterType: input.encounterType,
        encounterId: input.encounterId,
        hospitalizationId: input.hospitalizationId ?? null,
        dictionaryId: resolved.dictionaryId,
        label: resolved.label,
        normalizedKey: resolved.normalizedKey,
        cim10Code: resolved.cim10Code,
        role,
        certainty: dto.certainty ?? DiagnosisCertainty.CONFIRMED,
        clinicalStatus: dto.clinicalStatus ?? DiagnosisClinicalStatus.ACTIVE,
        recordStatus: DiagnosisRecordStatus.CURRENT,
        diagnosedAt: input.diagnosedAt,
        departmentId: input.departmentId ?? null,
        practitionerMembershipId: input.practitionerMembershipId ?? null,
        criticality: dto.criticality ?? ClinicalCriticalityLevel.UNKNOWN,
        sourceType: input.sourceType ?? DiagnosisSourceType.MANUAL,
        sourceId: input.sourceId ?? null,
        mappingStatus: resolved.mappingStatus,
        confidence: resolved.confidence,
        origin: (dto.label ?? '').trim() || null,
        notes: dto.notes ?? null,
        versionGroupId: previous?.versionGroupId ?? randomUUID(),
        supersedesDiagnosisId: previous?.id ?? null,
      });

      toCreate.push(row);
    }

    let saved: ClinicalDiagnosis[] = [];
    try {
      saved = await repo.save(toCreate);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.toLowerCase().includes('duplicate key')) {
        throw new ConflictException(
          'Un diagnostic courant identique existe déjà pour cette rencontre',
        );
      }
      throw error;
    }

    return {
      created: saved.length,
      superseded: existing.length,
      items: saved,
    };
  }

  /** Diagnostics courants d'une rencontre. */
  async findForEncounter(
    tenantId: number,
    encounterType: DiagnosisEncounterType,
    encounterId: number,
  ): Promise<ClinicalDiagnosis[]> {
    return this.repo.find({
      where: {
        tenantId,
        encounterType,
        encounterId,
        recordStatus: DiagnosisRecordStatus.CURRENT,
      },
      order: { diagnosedAt: 'ASC' },
    });
  }

  /** Chronologie complète (toutes versions) d'une rencontre. */
  async findHistoryForEncounter(
    tenantId: number,
    encounterType: DiagnosisEncounterType,
    encounterId: number,
  ): Promise<ClinicalDiagnosis[]> {
    return this.repo.find({
      where: { tenantId, encounterType, encounterId },
      order: { diagnosedAt: 'ASC' },
    });
  }

  /** Diagnostics courants d'un séjour, quel que soit le point d'entrée. */
  async findForHospitalization(
    tenantId: number,
    hospitalizationId: number,
  ): Promise<ClinicalDiagnosis[]> {
    return this.repo.find({
      where: {
        tenantId,
        hospitalizationId,
        recordStatus: DiagnosisRecordStatus.CURRENT,
      },
      order: { diagnosedAt: 'ASC' },
    });
  }

  /** File de revue humaine des correspondances non exploitables par défaut. */
  async findReviewQueue(
    tenantId: number,
    status: DiagnosisMappingStatus = DiagnosisMappingStatus.UNMAPPED,
    page = 1,
    limit = 50,
  ) {
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const statuses =
      status === DiagnosisMappingStatus.AUTO_FUZZY
        ? [DiagnosisMappingStatus.AUTO_FUZZY]
        : [DiagnosisMappingStatus.UNMAPPED];

    const [items, total] = await this.repo.findAndCount({
      where: {
        tenantId,
        mappingStatus: In(statuses),
        recordStatus: DiagnosisRecordStatus.CURRENT,
      },
      order: { diagnosedAt: 'DESC' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  /** Correction de mapping (revue humaine) — auditée par le contrôleur. */
  async mapToDictionary(
    id: number,
    dictionaryId: number,
    tenantId: number,
  ): Promise<ClinicalDiagnosis> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException('Diagnostic introuvable');
    }
    if (row.tenantId !== tenantId) {
      throw new ForbiddenException(
        'Accès refusé : ce diagnostic appartient à une autre structure',
      );
    }

    const dictionary = await this.dictionaryRepository.findOne({
      where: { id: dictionaryId },
    });
    if (!dictionary) {
      throw new NotFoundException('Diagnostic introuvable dans le référentiel');
    }
    if (dictionary.userId != null && dictionary.userId !== tenantId) {
      throw new ForbiddenException(
        'Accès refusé : cette entrée du référentiel appartient à une autre structure',
      );
    }

    row.dictionaryId = dictionary.id;
    row.cim10Code = dictionary.cim10Code ?? null;
    row.label = dictionary.label;
    row.mappingStatus = DiagnosisMappingStatus.REVIEWED;
    row.confidence = 100;

    return this.repo.save(row);
  }

  /** Mise à jour de l'état clinique (ACTIVE / RESOLVED / UNKNOWN). */
  async updateClinicalStatus(
    id: number,
    tenantId: number,
    clinicalStatus: DiagnosisClinicalStatus,
  ): Promise<ClinicalDiagnosis> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException('Diagnostic introuvable');
    }
    if (row.tenantId !== tenantId) {
      throw new ForbiddenException(
        'Accès refusé : ce diagnostic appartient à une autre structure',
      );
    }

    row.clinicalStatus = clinicalStatus;
    if (clinicalStatus === DiagnosisClinicalStatus.RESOLVED) {
      row.resolvedAt = row.resolvedAt ?? new Date();
    } else if (clinicalStatus === DiagnosisClinicalStatus.ACTIVE) {
      row.resolvedAt = null;
    }

    return this.repo.save(row);
  }

  /** Nombre de diagnostics statistiquement exploitables pour un hôpital. */
  async countStatisticallyUsable(
    tenantId: number,
    from?: Date,
    to?: Date,
  ): Promise<number> {
    const qb = this.repo
      .createQueryBuilder('d')
      .where('d.tenantId = :tenantId', { tenantId })
      .andWhere('d.recordStatus = :current', {
        current: DiagnosisRecordStatus.CURRENT,
      })
      .andWhere('d.mappingStatus IN (:...statuses)', {
        statuses: [
          DiagnosisMappingStatus.MANUAL_SELECTED,
          DiagnosisMappingStatus.AUTO_EXACT,
          DiagnosisMappingStatus.REVIEWED,
        ],
      });

    if (from) {
      qb.andWhere('d.diagnosedAt >= :from', { from });
    }
    if (to) {
      qb.andWhere('d.diagnosedAt <= :to', { to });
    }

    return qb.getCount();
  }

  private async resolveInput(
    tenantId: number,
    dto: DiagnosisInputDto,
    dictionaryById?: Map<number, DiagnosisDictionary>,
  ) {
    if (dto.dictionaryId) {
      const dictionary =
        dictionaryById?.get(dto.dictionaryId) ??
        (await this.dictionaryRepository.findOne({
          where: { id: dto.dictionaryId },
        }));
      if (!dictionary) {
        throw new BadRequestException(
          `Diagnostic ${dto.dictionaryId} introuvable dans le référentiel`,
        );
      }
      if (dictionary.userId != null && dictionary.userId !== tenantId) {
        throw new ForbiddenException(
          'Accès refusé : cette entrée du référentiel appartient à une autre structure',
        );
      }
      return {
        dictionaryId: dictionary.id,
        cim10Code: dictionary.cim10Code ?? dto.cim10Code ?? null,
        label: dictionary.label,
        normalizedKey:
          normaliserCleClinique(dictionary.labelNormalise) ||
          normaliserCleClinique(dto.label),
        mappingStatus: DiagnosisMappingStatus.MANUAL_SELECTED,
        confidence: 100,
      };
    }

    const resolved = await this.normalizer.resolve(tenantId, dto.label);
    return {
      dictionaryId: resolved.dictionaryId,
      cim10Code: resolved.cim10Code ?? dto.cim10Code ?? null,
      label: resolved.label,
      normalizedKey: resolved.normalizedKey,
      mappingStatus: resolved.mappingStatus,
      confidence: resolved.confidence,
    };
  }

  private identityKey(row: ClinicalDiagnosis): string {
    return this.identityKeyFrom(
      row.role,
      row.dictionaryId ?? null,
      row.normalizedKey,
    );
  }

  private identityKeyFrom(
    role: DiagnosisRole,
    dictionaryId: number | null,
    normalizedKey: string,
  ): string {
    const pivot =
      dictionaryId != null ? `dict:${dictionaryId}` : `key:${normalizedKey}`;
    return `${pivot}|role:${role}`;
  }
}
