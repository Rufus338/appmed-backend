import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { PatientResearchConsent } from '../entities/patient-research-consent.entity';
import { ResearchStudy } from '../entities/research-study.entity';
import { Patient } from '../../patient/patient.entity';
import { RecordResearchConsentDto } from '../dto/record-research-consent.dto';
import {
  CONSENT_AUTHORIZING_STATUSES,
  ResearchConsentScope,
  ResearchConsentStatus,
} from '../enums/patient-research-consent.enums';

export interface ConsentRecordView extends PatientResearchConsent {
  /** Statut recalculé : un GRANTED expiré est exposé comme EXPIRED. */
  effectiveStatus: ResearchConsentStatus;
  effective: boolean;
}

export interface ConsentCoverage {
  tenantId: number;
  studyId: string | null;
  granted: number;
  refused: number;
  withdrawn: number;
  expired: number;
}

/**
 * 📝 Consentement patient à la réutilisation (recherche).
 *
 * Règles :
 * - un consentement n'est jamais modifié : il est **remplacé** (la ligne
 *   précédente passe `EXPIRED`, ce qui libère la contrainte d'unicité) ou
 *   **retiré** (`WITHDRAWN`) ;
 * - l'historique complet est conservé (aucune suppression physique) ;
 * - un `GRANTED` expiré est traité comme `EXPIRED` à la lecture ;
 * - tenant immuable ; toute ligne d'un autre hôpital est invisible (404).
 */
@Injectable()
export class PatientResearchConsentService {
  private readonly logger = new Logger(PatientResearchConsentService.name);

  /** Garde-fou : une cohorte consentie reste bornée pour ne pas saturer le SQL. */
  private static readonly MAX_COHORT_PATIENTS = 20000;

  constructor(
    @InjectRepository(PatientResearchConsent)
    private readonly repo: Repository<PatientResearchConsent>,
    @InjectRepository(ResearchStudy)
    private readonly studyRepo: Repository<ResearchStudy>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
  ) {}

  /** Enregistre une décision (consentement ou refus), en remplaçant l'active. */
  async record(
    tenantId: number,
    patientId: number,
    dto: RecordResearchConsentDto,
    membershipId?: string | null,
  ): Promise<PatientResearchConsent> {
    const scope = dto.scope ?? ResearchConsentScope.GENERAL_RESEARCH;

    if (scope === ResearchConsentScope.SPECIFIC_STUDY && !dto.studyId) {
      throw new BadRequestException(
        '`studyId` est obligatoire pour un consentement lié à une étude',
      );
    }
    if (scope === ResearchConsentScope.GENERAL_RESEARCH && dto.studyId) {
      throw new BadRequestException(
        '`studyId` ne doit pas être fourni pour un consentement général',
      );
    }

    const patient = await this.patientRepo.findOne({ where: { id: patientId } });
    if (!patient || (patient as unknown as { userId?: number }).userId !== tenantId) {
      throw new NotFoundException('Patient introuvable dans votre structure');
    }

    if (dto.studyId) {
      const study = await this.studyRepo.findOne({ where: { id: dto.studyId } });
      if (!study || study.tenantId !== tenantId) {
        throw new NotFoundException('Étude introuvable dans votre structure');
      }
    }

    // Remplacement : l'ancienne décision active sort de l'index d'unicité.
    const previous = await this.findActiveConsent(tenantId, patientId, scope, dto.studyId);
    if (previous) {
      previous.status = ResearchConsentStatus.EXPIRED;
      previous.expiresAt = previous.expiresAt ?? new Date();
      await this.repo.save(previous);
    }

    const now = new Date();
    const consent = this.repo.create({
      tenantId,
      patientId,
      status: dto.status,
      scope,
      studyId: dto.studyId ?? null,
      consentVersion: dto.consentVersion,
      consentText: dto.consentText ?? null,
      evidenceReference: dto.evidenceReference ?? null,
      grantedAt: dto.status === ResearchConsentStatus.GRANTED ? now : null,
      refusedAt: dto.status === ResearchConsentStatus.REFUSED ? now : null,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      collectedByMembershipId: membershipId ?? null,
      notes: dto.notes ?? null,
      supersedesConsentId: previous?.id ?? null,
    });

    return this.repo.save(consent);
  }

  /** Retrait : le patient ne doit plus apparaître dans les nouvelles cohortes. */
  async withdraw(
    tenantId: number,
    consentId: string,
    reason: string,
  ): Promise<PatientResearchConsent> {
    const consent = await this.repo.findOne({ where: { id: consentId } });
    if (!consent || consent.tenantId !== tenantId) {
      throw new NotFoundException('Consentement introuvable');
    }
    if (consent.status === ResearchConsentStatus.WITHDRAWN) {
      return consent;
    }

    consent.status = ResearchConsentStatus.WITHDRAWN;
    consent.withdrawnAt = new Date();
    consent.withdrawalReason = reason;
    return this.repo.save(consent);
  }

  async findByPatient(
    tenantId: number,
    patientId: number,
  ): Promise<ConsentRecordView[]> {
    const rows = await this.repo.find({
      where: { tenantId, patientId },
      order: { createdAt: 'DESC' },
    });
    return rows.map((row) => this.toView(row));
  }

  /**
   * Consentement effectif pour une étude donnée.
   * Le consentement **spécifique à l'étude** prime sur le consentement général ;
   * à défaut, la décision la plus récente (toutes portées confondues) fait foi.
   */
  async getEffectiveConsent(
    tenantId: number,
    patientId: number,
    studyId?: string | null,
  ): Promise<PatientResearchConsent | null> {
    const rows = await this.repo.find({
      where: { tenantId, patientId },
      order: { createdAt: 'DESC' },
    });
    if (rows.length === 0) {
      return null;
    }

    if (studyId) {
      const specific = rows.find(
        (row) =>
          row.scope === ResearchConsentScope.SPECIFIC_STUDY && row.studyId === studyId,
      );
      if (specific) {
        return specific;
      }
    }

    return (
      rows.find((row) => row.scope === ResearchConsentScope.GENERAL_RESEARCH) ?? null
    );
  }

  /** Le patient peut-il être inclus dans une cohorte pour cette étude ? */
  async isReuseAuthorized(
    tenantId: number,
    patientId: number,
    studyId?: string | null,
  ): Promise<boolean> {
    const consent = await this.getEffectiveConsent(tenantId, patientId, studyId);
    return consent?.isEffective() ?? false;
  }

  /**
   * Identifiants des patients consentis pour une étude :
   * consentement général effectif OU consentement spécifique à l'étude effectif.
   * Utilisé pour restreindre la cohorte (aucune donnée nominative retournée).
   */
  async listConsentedPatientIds(
    tenantId: number,
    studyId: string,
  ): Promise<number[]> {
    const rows = await this.repo.find({
      where: [
        {
          tenantId,
          status: ResearchConsentStatus.GRANTED,
          scope: ResearchConsentScope.GENERAL_RESEARCH,
          deletedAt: IsNull(),
        },
        {
          tenantId,
          status: ResearchConsentStatus.GRANTED,
          scope: ResearchConsentScope.SPECIFIC_STUDY,
          studyId,
          deletedAt: IsNull(),
        },
      ],
      select: ['id', 'patientId', 'status', 'expiresAt'],
      order: { createdAt: 'DESC' },
    });

    const now = new Date();
    const patientIds = new Set<number>();
    for (const row of rows) {
      if (
        CONSENT_AUTHORIZING_STATUSES.includes(row.status) &&
        (!row.expiresAt || row.expiresAt.getTime() > now.getTime())
      ) {
        patientIds.add(row.patientId);
      }
    }

    if (patientIds.size > PatientResearchConsentService.MAX_COHORT_PATIENTS) {
      throw new BadRequestException(
        `Cohorte consentie trop large (${patientIds.size}) : affinez la période ou l'étude avant d'exécuter.`,
      );
    }

    return Array.from(patientIds);
  }

  /** Tableau de bord de consentement d'une étude (comptages, sans identité). */
  async getCoverage(tenantId: number, studyId: string | null): Promise<ConsentCoverage> {
    const rows = await this.repo.find({
      where: studyId
        ? [
            {
              tenantId,
              scope: ResearchConsentScope.SPECIFIC_STUDY,
              studyId,
              deletedAt: IsNull(),
            },
            {
              tenantId,
              scope: ResearchConsentScope.GENERAL_RESEARCH,
              deletedAt: IsNull(),
            },
          ]
        : [
            {
              tenantId,
              scope: ResearchConsentScope.GENERAL_RESEARCH,
              deletedAt: IsNull(),
            },
          ],
      select: ['id', 'status', 'expiresAt'],
    });

    const now = new Date();
    const coverage: ConsentCoverage = {
      tenantId,
      studyId,
      granted: 0,
      refused: 0,
      withdrawn: 0,
      expired: 0,
    };

    for (const row of rows) {
      if (row.status === ResearchConsentStatus.EXPIRED) {
        coverage.expired += 1;
        continue;
      }
      if (
        row.status === ResearchConsentStatus.GRANTED &&
        row.expiresAt &&
        row.expiresAt.getTime() <= now.getTime()
      ) {
        coverage.expired += 1;
        continue;
      }
      if (row.status === ResearchConsentStatus.GRANTED) {
        coverage.granted += 1;
      } else if (row.status === ResearchConsentStatus.REFUSED) {
        coverage.refused += 1;
      } else {
        coverage.withdrawn += 1;
      }
    }

    return coverage;
  }

  private async findActiveConsent(
    tenantId: number,
    patientId: number,
    scope: ResearchConsentScope,
    studyId?: string | null,
  ): Promise<PatientResearchConsent | null> {
    return this.repo.findOne({
      where: {
        tenantId,
        patientId,
        scope,
        studyId: studyId ?? IsNull(),
        deletedAt: IsNull(),
      },
      order: { createdAt: 'DESC' },
    });
  }

  private toView(row: PatientResearchConsent): ConsentRecordView {
    const effective = row.isEffective();
    const effectiveStatus = effective
      ? row.status
      : row.status === ResearchConsentStatus.GRANTED
        ? ResearchConsentStatus.EXPIRED
        : row.status;
    return Object.assign(row, { effectiveStatus, effective });
  }

  /** Garde-fou d'usage interne : lever une erreur explicite si non consenti. */
  assertReuseAuthorized(isAuthorized: boolean): void {
    if (!isAuthorized) {
      throw new ForbiddenException(
        "Aucun consentement patient effectif : réutilisation à des fins de recherche non autorisée",
      );
    }
  }

  logCoverage(coverage: ConsentCoverage): void {
    this.logger.log(
      `Consentements (hôpital ${coverage.tenantId}${
        coverage.studyId ? `, étude ${coverage.studyId}` : ''
      }) : accordés=${coverage.granted} refusés=${coverage.refused} retirés=${coverage.withdrawn} expirés=${coverage.expired}`,
    );
  }
}
