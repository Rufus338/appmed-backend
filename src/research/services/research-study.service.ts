import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { ResearchStudy } from '../entities/research-study.entity';
import { ResearchStudyRun } from '../entities/research-study-run.entity';
import { ResearchStudyExport } from '../entities/research-study-export.entity';
import { ResearchAccessLog } from '../entities/research-access-log.entity';
import { CreateResearchStudyDto } from '../dto/create-research-study.dto';
import { UpdateResearchStudyDto } from '../dto/update-research-study.dto';
import { CreateResearchExportDto } from '../dto/create-research-export.dto';
import {
  RESEARCH_ALLOWED_TRANSITIONS,
  ResearchAccessAction,
  ResearchExportFormat,
  ResearchExportLevel,
  ResearchExportStatus,
  ResearchRunStatus,
  ResearchStudyStatus,
} from '../enums/research.enums';
import { ResearchPseudonymizationService } from './research-pseudonymization.service';
import {
  AnalyticsQueryService,
  AnalyticsScope,
} from '../../analytics/services/analytics-query.service';
import { AnalyticsExportService } from '../../analytics/services/analytics-export.service';
import { AnalyticsExportKind } from '../../analytics/dto/analytics-export.dto';
import { AnalyticsQueryDto } from '../../analytics/dto/analytics-query.dto';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { PatientResearchConsentService } from './patient-research-consent.service';
import { FeatureFlagService } from '../../common/services/feature-flag.service';

export interface ResearchScope extends AnalyticsScope {
  membershipId: string;
}

/**
 * 🔬 Cycle de vie des études : DRAFT → SUBMITTED → APPROVED → ACTIVE → CLOSED,
 * avec REJECTED et REVOKED. Toute transition est validée et journalisée.
 *
 * Séparation des tâches : l'approbateur ne peut jamais être le créateur.
 * Aucune étude n'est jamais accessible depuis un autre hôpital (404, pas 403).
 */
@Injectable()
export class ResearchStudyService {
  private readonly logger = new Logger(ResearchStudyService.name);

  constructor(
    @InjectRepository(ResearchStudy)
    private readonly studyRepo: Repository<ResearchStudy>,
    @InjectRepository(ResearchStudyRun)
    private readonly runRepo: Repository<ResearchStudyRun>,
    @InjectRepository(ResearchStudyExport)
    private readonly exportRepo: Repository<ResearchStudyExport>,
    @InjectRepository(ResearchAccessLog)
    private readonly accessRepo: Repository<ResearchAccessLog>,
    private readonly pseudonymization: ResearchPseudonymizationService,
    private readonly analyticsQueryService: AnalyticsQueryService,
    private readonly analyticsExportService: AnalyticsExportService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly consentService?: PatientResearchConsentService,
    @Optional()
    private readonly featureFlags?: FeatureFlagService,
  ) {}

  /**
   * 🔒 Cohorte consentie (politique `RESEARCH_REQUIRE_PATIENT_CONSENT`).
   * - flag off → comportement historique (tous les patients de l'hôpital) ;
   * - flag on → seuls les patients avec consentement effectif, liste bornée ;
   * - aucun patient consenti → cohorte **vide explicite** (`patient_id = -1`),
   *   jamais un repli silencieux sur « tous les patients ».
   */
  private async applyConsentCohort(
    study: ResearchStudy,
    scope: ResearchScope,
    query: AnalyticsQueryDto,
  ): Promise<{
    query: AnalyticsQueryDto;
    consent: { required: boolean; consentedPatients: number };
  }> {
    if (!this.featureFlags?.isEnabled('RESEARCH_REQUIRE_PATIENT_CONSENT')) {
      return { query, consent: { required: false, consentedPatients: 0 } };
    }
    if (!this.consentService) {
      throw new BadRequestException(
        'Consentement patient requis mais service de consentement indisponible',
      );
    }

    const patientIds = await this.consentService.listConsentedPatientIds(
      scope.tenantId,
      study.id,
    );

    if (patientIds.length === 0) {
      return {
        query: { ...query, patientIds: [-1] },
        consent: { required: true, consentedPatients: 0 },
      };
    }

    return {
      query: { ...query, patientIds },
      consent: { required: true, consentedPatients: patientIds.length },
    };
  }

  async create(
    dto: CreateResearchStudyDto,
    scope: ResearchScope,
  ): Promise<ResearchStudy> {
    this.pseudonymization.assertNoDirectIdentifiers(dto.spec);

    const study = this.studyRepo.create({
      tenantId: scope.tenantId,
      title: dto.title.trim(),
      objective: dto.objective.trim(),
      protocolReference: dto.protocolReference ?? null,
      spec: dto.spec,
      status: ResearchStudyStatus.DRAFT,
      containsDirectIdentifiers: false,
      createdByMembershipId: scope.membershipId,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
    });

    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.CREATE_STUDY, {
      title: saved.title,
    });
    return saved;
  }

  async list(
    scope: ResearchScope,
    options: { page?: number; limit?: number; status?: ResearchStudyStatus } = {},
  ) {
    const page = Math.max(options.page ?? 1, 1);
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
    const where: Record<string, unknown> = { tenantId: scope.tenantId };
    if (options.status) {
      where.status = options.status;
    }

    const [items, total] = await this.studyRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, scope: ResearchScope): Promise<ResearchStudy> {
    const study = await this.studyRepo.findOne({ where: { id } });
    // Un autre hôpital obtient 404 : aucune fuite d'existence.
    if (!study || study.tenantId !== scope.tenantId) {
      throw new NotFoundException('Étude introuvable');
    }
    return study;
  }

  async findOneDetailed(id: string, scope: ResearchScope) {
    const study = await this.findOne(id, scope);
    await this.recordAccess(scope, study.id, ResearchAccessAction.VIEW_STUDY);
    const [runs, exports] = await Promise.all([
      this.runRepo.find({
        where: { studyId: study.id, tenantId: scope.tenantId },
        order: { createdAt: 'DESC' },
        take: 20,
      }),
      this.exportRepo.find({
        where: { studyId: study.id, tenantId: scope.tenantId },
        order: { createdAt: 'DESC' },
        take: 20,
      }),
    ]);
    return { study, runs, exports };
  }

  async update(
    id: string,
    dto: UpdateResearchStudyDto,
    scope: ResearchScope,
  ): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    if (study.status !== ResearchStudyStatus.DRAFT) {
      throw new BadRequestException(
        'Seule une étude en brouillon peut être modifiée',
      );
    }
    if (dto.spec) {
      this.pseudonymization.assertNoDirectIdentifiers(dto.spec);
      study.spec = dto.spec;
    }
    if (dto.title !== undefined) {
      study.title = dto.title.trim();
    }
    if (dto.objective !== undefined) {
      study.objective = dto.objective.trim();
    }
    if (dto.protocolReference !== undefined) {
      study.protocolReference = dto.protocolReference ?? null;
    }
    if (dto.expiresAt !== undefined) {
      study.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    }

    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.UPDATE_STUDY);
    return saved;
  }

  async submit(id: string, scope: ResearchScope): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    this.assertTransition(study, ResearchStudyStatus.SUBMITTED);
    study.status = ResearchStudyStatus.SUBMITTED;
    study.submittedAt = new Date();
    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.SUBMIT_STUDY);
    return saved;
  }

  async approve(id: string, scope: ResearchScope): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    this.assertTransition(study, ResearchStudyStatus.APPROVED);
    if (study.createdByMembershipId === scope.membershipId) {
      throw new ForbiddenException(
        "Séparation des tâches : le créateur ne peut pas approuver sa propre étude",
      );
    }
    study.status = ResearchStudyStatus.APPROVED;
    study.approvedAt = new Date();
    study.approvedByMembershipId = scope.membershipId;
    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.APPROVE_STUDY);
    return saved;
  }

  async reject(
    id: string,
    scope: ResearchScope,
    reason: string,
  ): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    this.assertTransition(study, ResearchStudyStatus.REJECTED);
    study.status = ResearchStudyStatus.REJECTED;
    study.rejectedAt = new Date();
    study.rejectionReason = reason;
    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.REJECT_STUDY, {
      reason,
    });
    return saved;
  }

  async activate(id: string, scope: ResearchScope): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    this.assertTransition(study, ResearchStudyStatus.ACTIVE);
    study.status = ResearchStudyStatus.ACTIVE;
    study.activatedAt = new Date();
    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.ACTIVATE_STUDY);
    return saved;
  }

  async close(id: string, scope: ResearchScope): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    this.assertTransition(study, ResearchStudyStatus.CLOSED);
    study.status = ResearchStudyStatus.CLOSED;
    study.closedAt = new Date();
    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.CLOSE_STUDY);
    return saved;
  }

  async revoke(id: string, scope: ResearchScope): Promise<ResearchStudy> {
    const study = await this.findOne(id, scope);
    this.assertTransition(study, ResearchStudyStatus.REVOKED);
    study.status = ResearchStudyStatus.REVOKED;
    study.revokedAt = new Date();
    const saved = await this.studyRepo.save(study);
    await this.recordAccess(scope, saved.id, ResearchAccessAction.REVOKE_STUDY);
    return saved;
  }

  /**
   * ▶️ Exécute la spec figée de l'étude et stocke les agrégats.
   * Une erreur SQL laisse le run en `FAILED` avec le message, jamais un résultat vide.
   */
  async run(id: string, scope: ResearchScope): Promise<ResearchStudyRun> {
    const study = await this.findOne(id, scope);
    if (
      study.status !== ResearchStudyStatus.ACTIVE &&
      study.status !== ResearchStudyStatus.APPROVED
    ) {
      throw new BadRequestException(
        "L'étude doit être approuvée ou active pour être exécutée",
      );
    }
    if (study.expiresAt && study.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Étude expirée');
    }

    // 🔒 Politique de consentement résolue AVANT de créer un run : une violation
    // de politique échoue explicitement (400), elle ne devient pas un run FAILED.
    const { query, consent } = await this.applyConsentCohort(
      study,
      scope,
      study.spec as unknown as AnalyticsQueryDto,
    );

    const specHash = this.pseudonymization.hashSpec(scope.tenantId, study.spec);
    const startedAt = new Date();
    const run = await this.runRepo.save(
      this.runRepo.create({
        studyId: study.id,
        tenantId: scope.tenantId,
        status: ResearchRunStatus.RUNNING,
        specHash,
        startedAt,
        executedByMembershipId: scope.membershipId,
      }),
    );

    try {
      const kpi = await this.analyticsQueryService.getKpi(scope, query);
      const cohortSize =
        kpi.metrics.find((metric) => metric.metric === 'PATIENTS')?.value ?? 0;

      let distribution: unknown = null;
      if (query.dimension) {
        distribution = await this.analyticsQueryService.getDistribution(
          scope,
          query,
        );
      }

      run.status = ResearchRunStatus.COMPLETED;
      run.cohortSize = cohortSize;
      run.includedCount = cohortSize;
      run.excludedCount = 0;
      run.result = {
        metrics: kpi.metrics,
        period: kpi.period,
        distribution,
        specHash,
        consent,
        pseudonymizationSaltVersion: this.pseudonymization.getSaltVersion(),
        generatedAt: new Date().toISOString(),
      };
      run.completedAt = new Date();

      const saved = await this.runRepo.save(run);
      await this.recordAccess(scope, study.id, ResearchAccessAction.RUN_STUDY, {
        runId: saved.id,
        cohortSize: saved.cohortSize,
      });
      return saved;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      run.status = ResearchRunStatus.FAILED;
      run.error = message;
      run.completedAt = new Date();
      const saved = await this.runRepo.save(run);
      this.logger.error(`Étude ${study.id} : run échoué — ${message}`);
      return saved;
    }
  }

  async listRuns(id: string, scope: ResearchScope) {
    await this.findOne(id, scope);
    return this.runRepo.find({
      where: { studyId: id, tenantId: scope.tenantId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  /**
   * 📤 Export : au MVP, seul `AGGREGATED_ONLY` est disponible. Le niveau
   * pseudonymisé (lignes patient) requiert le moteur de cohorte (palier 2) et
   * est refusé explicitement plutôt que simulé.
   */
  async createExport(
    id: string,
    dto: CreateResearchExportDto,
    scope: ResearchScope,
  ): Promise<ResearchStudyExport> {
    const study = await this.findOne(id, scope);
    const level = dto.level ?? ResearchExportLevel.AGGREGATED_ONLY;

    if (level === ResearchExportLevel.PSEUDONYMIZED) {
      throw new BadRequestException(
        "L'export pseudonymisé au niveau patient n'est pas disponible au MVP : utilisez AGGREGATED_ONLY (le moteur de cohorte patient reste à valider).",
      );
    }

    const { query, consent } = await this.applyConsentCohort(
      study,
      scope,
      study.spec as unknown as AnalyticsQueryDto,
    );

    const job = await this.analyticsExportService.createExport(scope, {
      ...query,
      kind: AnalyticsExportKind.CROSSTAB,
      minCellSize: dto.minCellSize ?? 5,
    });

    const exportRow = await this.exportRepo.save(
      this.exportRepo.create({
        studyId: study.id,
        runId: dto.runId ?? null,
        tenantId: scope.tenantId,
        level,
        format: dto.format ?? ResearchExportFormat.CSV,
        status:
          job.status === 'COMPLETED'
            ? ResearchExportStatus.COMPLETED
            : ResearchExportStatus.FAILED,
        rowCount: job.rowCount,
        contentHash: job.status === 'COMPLETED' ? this.sha256(job.id) : null,
        content:
          job.status === 'COMPLETED'
            ? this.analyticsExportService.download(scope, job.id).content
            : null,
        pseudonymizationSaltVersion: this.pseudonymization.getSaltVersion(),
        exportedByMembershipId: scope.membershipId,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        error: job.error ?? null,
      }),
    );

    await this.recordAccess(scope, study.id, ResearchAccessAction.EXPORT_STUDY, {
      exportId: exportRow.id,
      level,
      rowCount: exportRow.rowCount,
      suppressedCellCount: job.suppressedCellCount,
      consentRequired: consent.required,
      consentedPatients: consent.consentedPatients,
    });

    return Object.assign(exportRow, { consent });
  }

  async listExports(id: string, scope: ResearchScope) {
    await this.findOne(id, scope);
    return this.exportRepo.find({
      where: { studyId: id, tenantId: scope.tenantId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async downloadExport(
    exportId: string,
    scope: ResearchScope,
  ): Promise<{ filename: string; content: string }> {
    const row = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!row || row.tenantId !== scope.tenantId) {
      throw new NotFoundException('Export introuvable');
    }
    if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
      throw new NotFoundException('Export expiré');
    }
    if (row.status !== ResearchExportStatus.COMPLETED || !row.content) {
      throw new NotFoundException('Export non disponible');
    }

    await this.recordAccess(scope, row.studyId, ResearchAccessAction.DOWNLOAD_EXPORT, {
      exportId: row.id,
    });

    return {
      filename: `research-export-${row.id.slice(0, 8)}.csv`,
      content: row.content,
    };
  }

  /** Vérifie l'intégrité de la chaîne d'accès (aucune ligne altérée/supprimée). */
  async verifyAccessChain(tenantId: number): Promise<{ valid: boolean; brokenAt?: string }> {
    const rows = await this.accessRepo.find({
      where: { tenantId },
      order: { createdAt: 'ASC' },
    });
    let previous: string | null = null;
    for (const row of rows) {
      if ((row.previousHash ?? null) !== previous) {
        return { valid: false, brokenAt: row.id };
      }
      const expected = this.computeChainHash(row, previous);
      if (expected !== row.chainHash) {
        return { valid: false, brokenAt: row.id };
      }
      previous = row.chainHash;
    }
    return { valid: true };
  }

  private async recordAccess(
    scope: ResearchScope,
    studyId: string | null,
    action: ResearchAccessAction,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      const last = await this.accessRepo.findOne({
        where: { tenantId: scope.tenantId },
        order: { createdAt: 'DESC' },
      });
      const previousHash = last?.chainHash ?? null;
      const row = this.accessRepo.create({
        tenantId: scope.tenantId,
        studyId,
        membershipId: scope.membershipId,
        action,
        metadata: metadata ?? null,
        previousHash,
      });
      row.chainHash = this.computeChainHash(row, previousHash);
      await this.accessRepo.save(row);
    } catch (error) {
      // Le journal d'accès ne doit jamais faire échouer l'action métier,
      // mais l'incident est tracé dans l'audit technique.
      this.logger.error(
        `Échec du journal d'accès recherche : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      await this.auditService.logAsync({
        userId: scope.tenantId,
        membershipId: scope.membershipId,
        action: AuditAction.READ,
        resourceType: AuditResourceType.SECURITY,
        resourceId: studyId ?? undefined,
        endpoint: '/research/access-log',
        httpMethod: 'INTERNAL',
        metadata: { action, error: 'ACCESS_LOG_WRITE_FAILED' },
        success: false,
      });
    }
  }

  private computeChainHash(
    row: Pick<
      ResearchAccessLog,
      'tenantId' | 'studyId' | 'membershipId' | 'action' | 'metadata'
    >,
    previousHash: string | null,
  ): string {
    const payload = JSON.stringify({
      tenantId: row.tenantId,
      studyId: row.studyId ?? null,
      membershipId: row.membershipId ?? null,
      action: row.action,
      metadata: row.metadata ?? null,
    });
    return createHash('sha256')
      .update(`${previousHash ?? ''}|${payload}`)
      .digest('hex');
  }

  private sha256(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private assertTransition(
    study: ResearchStudy,
    target: ResearchStudyStatus,
  ): void {
    const allowed = RESEARCH_ALLOWED_TRANSITIONS[study.status] ?? [];
    if (!allowed.includes(target)) {
      throw new BadRequestException(
        `Transition ${study.status} → ${target} interdite`,
      );
    }
  }
}
