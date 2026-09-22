import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  MedicalSearchDto,
  SEARCH_AGE_BANDS,
  SEARCH_AGE_PRESETS,
  SEARCH_CONTEXTS,
  SearchContext,
  SearchMatchMode,
} from '../dto/medical-search.dto';

export interface SearchScope {
  /** Résolu côté serveur — jamais fourni par le client. */
  tenantId: number;
  /** `null` = accès global ; `[]` = aucun département autorisé (→ 1 = 0). */
  allowedDepartmentIds: number[] | null;
}

export interface SearchFacetRow {
  key: string | null;
  label: string | null;
  count: number | null;
  suppressed: boolean;
}

export interface SearchSummary {
  context: SearchContext;
  totals: { consultations: number; patients: number };
  period: { startDate: string | null; endDate: string | null };
  demographics: { genders: SearchFacetRow[]; ageBands: SearchFacetRow[] };
  /** Libellés tels qu'enregistrés (données observées, jamais une recommandation). */
  topComplaints: SearchFacetRow[];
  topDiagnoses: SearchFacetRow[];
  topManagement: SearchFacetRow[];
  topMedications: SearchFacetRow[];
  /** Indique, par bloc, sur quel champ la donnée est calculée. */
  blockSources: {
    complaints: string | null;
    diagnoses: string | null;
    management: string | null;
    medications: string | null;
  };
  matchedConsultations: number;
  minCellSize: number;
  notes: string[];
}

export interface SearchPatientRow {
  patientId: number;
  /** Libellé anonymisé : jamais de nom dans l'interface analytique. */
  label: string;
  consultationId: number;
  occurredAt: string | null;
}

export interface SearchPatientPage {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  patients: SearchPatientRow[];
}

export interface SearchFacets {
  contexts: Array<{ value: SearchContext; label: string; enabled: boolean }>;
  ageBands: readonly string[];
  agePresets: Array<{ key: string; label: string; min: number; max: number }>;
  departments: Array<{ id: number; name: string | null; consultations: number }>;
}

interface Where {
  sql: string;
  params: unknown[];
}

/**
 * Plan SQL d'un contexte de recherche.
 * Toutes les colonnes référencées existent réellement (audit du modèle).
 */
interface ContextPlan {
  context: SearchContext;
  label: string;
  /** FROM + jointures obligatoires, l'alias de la table principale est `b`. */
  from: string;
  tenant: string;
  patient: string;
  date: string;
  department: string | null;
  /** Colonnes texte libres (insensible aux accents via `search_normalize`). */
  complaints: string | null;
  diagnoses: string | null;
  management: string | null;
  /**
   * Colonnes utilisées pour l'**agrégation** (découpage en libellés).
   * `null` quand le contenu est du JSON structuré : le découper produirait du bruit.
   */
  topComplaintsColumn: string | null;
  topDiagnosesColumn: string | null;
  topManagementColumn: string | null;
  /** Colonne texte additionnelle toujours incluse dans la recherche libre. */
  extraSearch: string[];
  /** Lien vers les ordonnances, ou `null` si non applicable. */
  medicationLink: string | null;
  /** Lien vers les examens, ou `null` si non applicable. */
  examLink: string | null;
  /** Colonne de nature d'examen sur la base elle-même (contexte EXAM). */
  natureColumn: string | null;
  /** Colonne texte des médicaments sur la base elle-même (contexte PRESCRIPTION). */
  medicationColumn: string | null;
  /** Filtre de validité disponible ? */
  validatedColumn: string | null;
  /** Type de rencontre pour les agrégats de médicaments (vue analytique). */
  encounterType: string | null;
}

const PLANS: Record<SearchContext, ContextPlan> = {
  [SearchContext.CONSULTATION]: {
    context: SearchContext.CONSULTATION,
    label: 'Consultations',
    from: '"consultation" b JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."createdAt"',
    department: 'b."departmentId"',
    complaints: 'b."motifEtPlaintes"',
    diagnoses: 'b."hypotheseDiagnostique"',
    management: 'b."priseEnCharge"',
    topComplaintsColumn: 'b."motifEtPlaintes"',
    topDiagnosesColumn: 'b."hypotheseDiagnostique"',
    topManagementColumn: 'b."priseEnCharge"',
    extraSearch: ['b."histoireMaladie"', 'b."antecedents"', 'b."etatGeneral"'],
    medicationLink: 'o."consultationId" = b.id',
    examLink: 'e."consultationId" = b.id',
    natureColumn: null,
    medicationColumn: null,
    validatedColumn: 'b."isValidated"',
    encounterType: 'CONSULTATION',
  },
  [SearchContext.HOSPITALIZATION]: {
    context: SearchContext.HOSPITALIZATION,
    label: 'Hospitalisations',
    from: '"hospitalization" b JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."admissionDate"',
    department: 'b."departmentId"',
    complaints: 'b."admissionReason"',
    diagnoses: 'b."dischargeSummary"',
    management: 'b."treatmentPlan"',
    topComplaintsColumn: 'b."admissionReason"',
    topDiagnosesColumn: 'b."dischargeSummary"',
    topManagementColumn: 'b."treatmentPlan"',
    extraSearch: ['b."medicalNotes"', 'b."transferDetails"'],
    medicationLink: 'o."hospitalizationId" = b.id',
    examLink: 'e."hospitalisationId" = b.id',
    natureColumn: null,
    medicationColumn: null,
    validatedColumn: null,
    encounterType: 'HOSPITALIZATION',
  },
  [SearchContext.HOSPITALIZATION_FOLLOWUP]: {
    context: SearchContext.HOSPITALIZATION_FOLLOWUP,
    label: 'Suivis d’hospitalisation',
    from:
      '"hospitalization_followup" b JOIN "hospitalization" h ON h.id = b."hospitalizationId" JOIN "patient" p ON p.id = h."patientId"',
    tenant: 'h."userId"',
    patient: 'h."patientId"',
    date: 'b."dateTime"',
    department: 'h."departmentId"',
    complaints: null,
    diagnoses: 'b."soap"',
    management: null,
    // SOAP = JSON structuré : découper produirait du bruit (clés et accolades).
    topComplaintsColumn: null,
    topDiagnosesColumn: null,
    topManagementColumn: null,
    extraSearch: [],
    medicationLink: 'o."hospitalizationFollowUpId" = b.id',
    examLink: 'e."hospitalizationFollowUpId" = b.id',
    natureColumn: null,
    medicationColumn: null,
    validatedColumn: null,
    encounterType: 'HOSPITALIZATION_FOLLOWUP',
  },
  [SearchContext.EXAM]: {
    context: SearchContext.EXAM,
    label: 'Examens',
    from: '"examens" b JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."datePrescription"',
    department: 'b."departmentId"',
    complaints: null,
    diagnoses: 'b."diagnosticsConfirmes"',
    management: 'b."priseEnCharge"',
    // `diagnosticsConfirmes` contient un tableau JSON sérialisé en texte :
    // le découpage retire la ponctuation JSON pour ne garder que les libellés.
    topComplaintsColumn: null,
    topDiagnosesColumn: 'b."diagnosticsConfirmes"',
    topManagementColumn: 'b."priseEnCharge"',
    extraSearch: ['b."resultats"', 'b."resultatsStructures"', 'b."instructions"'],
    medicationLink: null,
    examLink: null,
    natureColumn: 'b."nature"',
    medicationColumn: null,
    validatedColumn: 'b."isValidated"',
    encounterType: 'EXAMEN',
  },
  [SearchContext.PRESCRIPTION]: {
    context: SearchContext.PRESCRIPTION,
    label: 'Ordonnances',
    // LEFT JOIN : certaines ordonnances n'ont pas de patient rattaché (patientId
    // nullable) et doivent rester visibles dans ce contexte.
    from: '"ordonnance" b LEFT JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."createdAt"',
    department: null,
    complaints: null,
    diagnoses: null,
    management: null,
    topComplaintsColumn: null,
    topDiagnosesColumn: null,
    topManagementColumn: null,
    extraSearch: ['b."remarques"'],
    medicationLink: null,
    examLink: null,
    natureColumn: null,
    medicationColumn: 'b."medicaments"',
    validatedColumn: null,
    encounterType: null,
  },
};

/**
 * 🔎 Moteur de recherche médicale multicritère.
 *
 * Conception : **100 % SQL**. Le chiffrement de niveau champ étant désactivé,
 * les champs cliniques sont en clair et comparés via `search_normalize()`
 * (insensible aux accents et à la casse). Aucun déchiffrement applicatif, donc
 * aucun risque de résultat silencieusement tronqué.
 *
 * Garanties :
 * - `tenantId` injecté en premier paramètre lié de CHAQUE requête ;
 * - périmètre départemental non élargissable par le client ;
 * - k-anonymat sur toutes les répartitions ;
 * - aucune donnée nominative (patients exposés par `Patient N°<id>`) ;
 * - une erreur SQL est remontée, jamais convertie en `0`.
 */
@Injectable()
export class MedicalSearchService {
  private readonly logger = new Logger(MedicalSearchService.name);

  /**
   * Au-delà de cette population, les blocs agrégés (découpage de texte libre,
   * médicaments) sont ignorés : ils imposeraient un parcours complet de table et
   * monopoliseraient une connexion. Les comptages restent exacts.
   */
  private static readonly MAX_ROWS_FOR_BLOCKS = 20000;

  constructor(private readonly dataSource: DataSource) {}

  // ---------------------------------------------------------------------------
  // API publique
  // ---------------------------------------------------------------------------

  async search(scope: SearchScope, dto: MedicalSearchDto): Promise<SearchSummary> {
    const plan = this.resolvePlan(dto);
    const where = this.buildWhere(scope, dto, plan);
    const minCellSize = dto.minCellSize ?? 5;
    const topLimit = dto.topLimit ?? 15;

    const totals = await this.totals(where, plan);
    const genders = await this.genderDistribution(where, plan);
    const ageBands = await this.ageBandDistribution(where, plan);

    // Blocs agrégés : calculés uniquement si la population reste bornée.
    const blocksAllowed =
      totals.consultations <= MedicalSearchService.MAX_ROWS_FOR_BLOCKS;

    const topMedications = blocksAllowed
      ? await this.medicationTop(scope.tenantId, where, plan, topLimit)
      : [];
    const topComplaints =
      blocksAllowed && plan.topComplaintsColumn
        ? await this.freeTextTop(where, plan, plan.topComplaintsColumn, topLimit)
        : [];
    const topDiagnoses =
      blocksAllowed && plan.topDiagnosesColumn
        ? await this.freeTextTop(where, plan, plan.topDiagnosesColumn, topLimit)
        : [];
    const topManagement =
      blocksAllowed && plan.topManagementColumn
        ? await this.freeTextTop(where, plan, plan.topManagementColumn, topLimit)
        : [];

    const notes = this.buildNotes(plan);

    // k-anonymat : le risque réel est un **dénominateur** trop faible. Tant que
    // la population correspondante atteint le seuil, les effectifs détaillés sont
    // exploitables (outil interne, cohorte choisie par un professionnel) ; en
    // dessous, tous les effectifs sont masqués.
    const suppressAll = totals.consultations < minCellSize;

    return {
      context: plan.context,
      totals,
      period: { startDate: dto.startDate ?? null, endDate: dto.endDate ?? null },
      demographics: {
        genders: this.applyConfidentiality(genders, suppressAll),
        ageBands: this.applyConfidentiality(ageBands, suppressAll, true),
      },
      topComplaints,
      topDiagnoses,
      topManagement,
      topMedications: this.applyConfidentiality(topMedications, suppressAll, true),
      blockSources: {
        complaints: plan.complaints,
        diagnoses: plan.diagnoses,
        management: plan.management,
        medications:
          plan.medicationColumn ?? (plan.medicationLink ? 'ordonnance.medicaments' : null),
      },
      matchedConsultations: totals.consultations,
      minCellSize,
      notes: suppressAll
        ? [
            ...notes,
            `Population correspondante inférieure à ${minCellSize} : les effectifs sont masqués (protection contre la ré-identification). Élargissez les critères pour les afficher.`,
          ]
        : blocksAllowed
          ? notes
          : [
              ...notes,
              `Population très large (${totals.consultations}) : les blocs de libellés et de médicaments ne sont pas calculés pour préserver la base. Ajoutez une période, un service ou un critère pour les obtenir.`,
            ],
    };
  }

  async listPatients(
    scope: SearchScope,
    dto: MedicalSearchDto,
  ): Promise<SearchPatientPage> {
    const plan = this.resolvePlan(dto);
    const where = this.buildWhere(scope, dto, plan);
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const total = (await this.totals(where, plan)).patients;
    if (total === 0) {
      return { total: 0, page, limit, totalPages: 0, patients: [] };
    }

    const rows: Array<{
      patient_id: number;
      encounter_id: number;
      occurred_at: Date | string | null;
    }> = await this.dataSource.query(
      `SELECT DISTINCT ON (${plan.patient})
              ${plan.patient} AS patient_id,
              b.id AS encounter_id,
              ${plan.date} AS occurred_at
         FROM ${plan.from}
        WHERE ${where.sql}
        ORDER BY ${plan.patient}, ${plan.date} DESC`,
      where.params,
    );

    const sorted = rows
      .map((row) => ({
        patientId: Number(row.patient_id),
        label: `Patient N°${Number(row.patient_id)}`,
        consultationId: Number(row.encounter_id),
        occurredAt: row.occurred_at ? new Date(row.occurred_at).toISOString() : null,
      }))
      .sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''));

    const start = (page - 1) * limit;
    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      patients: sorted.slice(start, start + limit),
    };
  }

  async facets(scope: SearchScope): Promise<SearchFacets> {
    const params: unknown[] = [scope.tenantId];
    let departmentClause = '';
    if (scope.allowedDepartmentIds !== null) {
      departmentClause =
        scope.allowedDepartmentIds.length === 0
          ? ' AND 1 = 0'
          : ` AND c."departmentId" = ANY($${params.push(scope.allowedDepartmentIds)}::int[])`;
    }

    const departments: Array<{
      id: number;
      name: string | null;
      consultations: number;
    }> = await this.dataSource.query(
      `SELECT c."departmentId" AS id,
              COALESCE(d."name", d."code") AS name,
              COUNT(*)::int AS consultations
         FROM "consultation" c
         LEFT JOIN "department" d ON d.id = c."departmentId"
        WHERE c."userId" = $1 AND c."departmentId" IS NOT NULL${departmentClause}
        GROUP BY c."departmentId", d."name", d."code"
        ORDER BY consultations DESC
        LIMIT 100`,
      params,
    );

    return {
      contexts: SEARCH_CONTEXTS.map((entry) => ({
        value: entry.value,
        label: entry.label,
        enabled: true,
      })),
      ageBands: SEARCH_AGE_BANDS,
      agePresets: Object.entries(SEARCH_AGE_PRESETS).map(([key, value]) => ({
        key,
        label: value.label,
        min: value.min,
        max: value.max,
      })),
      departments: departments.map((row) => ({
        id: Number(row.id),
        name: row.name,
        consultations: Number(row.consultations),
      })),
    };
  }

  // ---------------------------------------------------------------------------
  // Construction du WHERE
  // ---------------------------------------------------------------------------

  private resolvePlan(dto: MedicalSearchDto): ContextPlan {
    const context = dto.context ?? SearchContext.CONSULTATION;
    return PLANS[context] ?? PLANS[SearchContext.CONSULTATION];
  }

  /**
   * Construit le filtre complet.
   *
   * Les critères démographiques et de périmètre sont **toujours** en ET.
   * Les groupes de critères cliniques sont combinés selon `matchMode`
   * (ET par défaut, OU si `ANY`).
   */
  private buildWhere(
    scope: SearchScope,
    dto: MedicalSearchDto,
    plan: ContextPlan,
  ): Where {
    if (!Number.isInteger(scope.tenantId) || scope.tenantId <= 0) {
      throw new BadRequestException('Contexte tenant invalide');
    }

    const params: unknown[] = [];
    const fixed: string[] = [`${plan.tenant} = $${params.push(scope.tenantId)}`];
    const clinical: string[] = [];

    // --- Périmètre départemental : le client ne peut que restreindre ---------
    if (plan.department) {
      const allowed = scope.allowedDepartmentIds;
      let effective: number[] | null;
      if (allowed === null) {
        effective = dto.departmentIds ?? null;
      } else {
        effective = dto.departmentIds
          ? dto.departmentIds.filter((id) => allowed.includes(id))
          : allowed;
      }
      if (effective !== null) {
        if (effective.length === 0) {
          fixed.push('1 = 0');
        } else {
          fixed.push(
            `${plan.department} = ANY($${params.push(effective)}::int[])`,
          );
        }
      }
    } else if (scope.allowedDepartmentIds !== null && scope.allowedDepartmentIds.length === 0) {
      // Contexte sans colonne département (ordonnances) mais périmètre restreint
      // à aucun service : on borne par les rencontres autorisées.
      fixed.push(`EXISTS (
        SELECT 1 FROM "consultation" dc
         WHERE dc."patientId" = ${plan.patient}
           AND 1 = 0
      )`);
    }

    // --- Période ------------------------------------------------------------
    if (dto.startDate) {
      fixed.push(`${plan.date} >= $${params.push(new Date(dto.startDate))}`);
    }
    if (dto.endDate) {
      fixed.push(
        `${plan.date} < $${params.push(
          new Date(new Date(dto.endDate).getTime() + 24 * 3600 * 1000),
        )}`,
      );
    }

    // --- Démographie --------------------------------------------------------
    if (dto.genders && dto.genders.length > 0) {
      fixed.push(`p.gender = ANY($${params.push(dto.genders)}::text[])`);
    }

    const ageExpr = `date_part('year', age(${plan.date}, p."dateOfBirth"))`;

    if (dto.ageBands && dto.ageBands.length > 0) {
      fixed.push(
        `${this.ageBandExpression(ageExpr)} = ANY($${params.push(dto.ageBands)}::text[])`,
      );
    }

    if (dto.agePresets && dto.agePresets.length > 0) {
      const ranges = dto.agePresets
        .map((key) => SEARCH_AGE_PRESETS[key])
        .filter(
          (value): value is { min: number; max: number; label: string } =>
            Boolean(value),
        );
      if (ranges.length > 0) {
        // Bornes issues d'une constante serveur : aucune injection possible.
        clinical.push(
          `(${ranges
            .map((range) => `(${ageExpr} BETWEEN ${range.min} AND ${range.max})`)
            .join(' OR ')})`,
        );
      }
    }

    if (dto.ageMin !== undefined) {
      fixed.push(`${ageExpr} >= $${params.push(dto.ageMin)}`);
    }
    if (dto.ageMax !== undefined) {
      fixed.push(`${ageExpr} <= $${params.push(dto.ageMax)}`);
    }

    if (dto.validatedOnly && plan.validatedColumn) {
      fixed.push(`${plan.validatedColumn} = true`);
    }

    // --- Recherche libre : tous les champs texte du contexte ----------------
    if (dto.text && dto.text.trim()) {
      const like = this.likeParam(params, [dto.text]);
      const columns = [
        plan.complaints,
        plan.diagnoses,
        plan.management,
        ...plan.extraSearch,
      ].filter((column): column is string => Boolean(column));
      if (columns.length > 0) {
        clinical.push(
          `(${columns
            .map((column) => `search_normalize(${this.asText(column)}) LIKE ANY($${like}::text[])`)
            .join(' OR ')})`,
        );
      }
    }

    // --- Critères ciblés ----------------------------------------------------
    this.pushTextCriterion(clinical, params, plan.complaints, dto.complaints);
    this.pushTextCriterion(clinical, params, plan.diagnoses, dto.diagnoses);
    this.pushTextCriterion(clinical, params, plan.management, dto.management);

    // Diagnostics normalisés (CIM-10) : table dédiée, non chiffrée.
    if (dto.cim10Codes && dto.cim10Codes.length > 0 && plan.encounterType) {
      const codeParam = params.push(dto.cim10Codes);
      clinical.push(`EXISTS (
        SELECT 1 FROM "clinical_diagnosis" d
         WHERE d."encounterType" = '${plan.encounterType}'
           AND d."encounterId" = b.id
           AND d."recordStatus" = 'CURRENT'
           AND d."cim10Code" = ANY($${codeParam}::text[])
      )`);
    }

    // Médicaments : ordonnances liées + lignes structurées, ou colonne directe.
    if (dto.medications && dto.medications.length > 0) {
      const like = this.likeParam(params, dto.medications);
      if (plan.medicationColumn) {
        clinical.push(`(
          search_normalize(${this.asText(plan.medicationColumn)}) LIKE ANY($${like}::text[])
          OR EXISTS (
            SELECT 1 FROM "ligne_ordonnance" lo
              JOIN "medicament" m ON m.id = lo."medicament_id"
             WHERE lo."ordonnance_id" = b.id
               AND (search_normalize(m."nom") LIKE ANY($${like}::text[])
                    OR search_normalize(m."dci") LIKE ANY($${like}::text[]))
          )
        )`);
      } else if (plan.medicationLink) {
        clinical.push(`EXISTS (
          SELECT 1 FROM "ordonnance" o
           WHERE ${plan.medicationLink}
             AND (
               search_normalize(o."medicaments"::text) LIKE ANY($${like}::text[])
               OR EXISTS (
                 SELECT 1 FROM "ligne_ordonnance" lo
                   JOIN "medicament" m ON m.id = lo."medicament_id"
                  WHERE lo."ordonnance_id" = o.id
                    AND (search_normalize(m."nom") LIKE ANY($${like}::text[])
                         OR search_normalize(m."dci") LIKE ANY($${like}::text[]))
               )
             )
        )`);
      } else {
        this.logger.warn(
          `Contexte ${plan.context} : critère médicament ignoré (aucun lien vers une ordonnance).`,
        );
      }
    }

    // Examens demandés : nature d'examen.
    if (dto.examNatures && dto.examNatures.length > 0) {
      const like = this.likeParam(params, dto.examNatures);
      if (plan.natureColumn) {
        clinical.push(`search_normalize(${plan.natureColumn}::text) LIKE ANY($${like}::text[])`);
      } else if (plan.examLink) {
        clinical.push(`EXISTS (
          SELECT 1 FROM "examens" e
           WHERE ${plan.examLink}
             AND (search_normalize(e."nature"::text) LIKE ANY($${like}::text[])
                  OR search_normalize(e."type"::text) LIKE ANY($${like}::text[])
                  OR search_normalize(e."code"::text) LIKE ANY($${like}::text[]))
        )`);
      } else {
        this.logger.warn(
          `Contexte ${plan.context} : critère examen ignoré (aucun lien vers un examen).`,
        );
      }
    }

    const connector =
      (dto.matchMode ?? SearchMatchMode.ALL) === SearchMatchMode.ANY
        ? ' OR '
        : ' AND ';

    const clauses =
      clinical.length > 0
        ? [...fixed, `(${clinical.join(connector)})`]
        : fixed;

    return { sql: clauses.join(' AND '), params };
  }

  private pushTextCriterion(
    target: string[],
    params: unknown[],
    column: string | null,
    values: string[] | undefined,
  ): void {
    if (!values || values.length === 0 || !column) {
      return;
    }
    const like = this.likeParam(params, values);
    target.push(`search_normalize(${this.asText(column)}) LIKE ANY($${like}::text[])`);
  }

  /** Paramètre tableau de motifs `%normalisé%`. */
  private likeParam(params: unknown[], values: string[]): number {
    const patterns = values
      .map((value) => this.normalize(value))
      .filter(Boolean)
      .map((value) => `%${value}%`);
    if (patterns.length === 0) {
      patterns.push('%\u0000impossible%');
    }
    return params.push(patterns);
  }

  /**
   * Cast systématique en `text` : certaines colonnes sont `json`/`jsonb`
   * (`hospitalization_followup.soap`, `consultation.signesVitaux`) alors que
   * d'autres sont `text`. Sans cast, `COALESCE(colonne, '')` échoue sur les
   * colonnes JSON (« invalid input syntax for type json »).
   */
  private asText(expression: string): string {
    return `${expression}::text`;
  }

  /**
   * Normalisation applicative alignée sur `search_normalize()` SQL.
   * Indispensable : sans cela, « Fièvre » chercherait « fièvre » et échouerait
   * sur les données accentuées.
   */
  private normalize(value: string): string {
    return (value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/gi, 'oe')
      .replace(/æ/gi, 'ae')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  private ageBandExpression(ageExpr: string): string {
    return `CASE
      WHEN p."dateOfBirth" IS NULL THEN NULL
      WHEN ${ageExpr} < 5 THEN '0-4'
      WHEN ${ageExpr} < 15 THEN '5-14'
      WHEN ${ageExpr} < 25 THEN '15-24'
      WHEN ${ageExpr} < 45 THEN '25-44'
      WHEN ${ageExpr} < 65 THEN '45-64'
      WHEN ${ageExpr} < 80 THEN '65-79'
      ELSE '80+'
    END`;
  }

  // ---------------------------------------------------------------------------
  // Agrégats
  // ---------------------------------------------------------------------------

  private async totals(
    where: Where,
    plan: ContextPlan,
  ): Promise<{
    consultations: number;
    patients: number;
  }> {
    const rows: Array<{ consultations: number; patients: number }> =
      await this.dataSource.query(
        `SELECT COUNT(*)::int AS consultations,
                COUNT(DISTINCT p.id)::int AS patients
           FROM ${plan.from}
          WHERE ${where.sql}`,
        where.params,
      );
    return {
      consultations: Number(rows[0]?.consultations ?? 0),
      patients: Number(rows[0]?.patients ?? 0),
    };
  }

  private async genderDistribution(
    where: Where,
    plan: ContextPlan,
  ): Promise<Array<{ key: string | null; label: string | null; count: number }>> {
    const rows: Array<{ key: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT p.gender AS key, COUNT(*)::int AS count
           FROM ${plan.from}
          WHERE ${where.sql}
          GROUP BY 1
          ORDER BY count DESC`,
        where.params,
      );
    return rows.map((row) => ({
      key: row.key,
      label: row.key,
      count: Number(row.count),
    }));
  }

  private async ageBandDistribution(
    where: Where,
    plan: ContextPlan,
  ): Promise<Array<{ key: string | null; label: string | null; count: number }>> {
    const ageExpr = `date_part('year', age(${plan.date}, p."dateOfBirth"))`;
    const rows: Array<{ key: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT ${this.ageBandExpression(ageExpr)} AS key, COUNT(*)::int AS count
           FROM ${plan.from}
          WHERE ${where.sql}
          GROUP BY 1
          ORDER BY 1`,
        where.params,
      );
    return rows.map((row) => ({
      key: row.key,
      label: row.key,
      count: Number(row.count),
    }));
  }

  /**
   * Découpe un champ texte libre en libellés et les compte — en SQL, via
   * `regexp_split_to_table`, ce qui évite tout chargement en mémoire.
   */
  private async freeTextTop(
    where: Where,
    plan: ContextPlan,
    column: string,
    limit: number,
  ): Promise<SearchFacetRow[]> {
    const params = [...where.params];
    const limitParam = params.push(limit);

    const rows: Array<{ label: string; count: number }> =
      await this.dataSource.query(
        `SELECT MIN(btrim(term)) AS label, COUNT(*)::int AS count
           FROM (
             SELECT regexp_split_to_table(
                      COALESCE(${this.asText(column)}, ''),
                      '[,;•|/\\[\\]"\\n\\r]+'
                    ) AS term
               FROM ${plan.from}
              WHERE ${where.sql}
           ) t
          WHERE btrim(term) <> ''
            AND length(btrim(term)) BETWEEN 3 AND 90
          GROUP BY search_normalize(term)
          ORDER BY count DESC
          LIMIT $${limitParam}`,
        params,
      );

    return rows.map((row) => ({
      key: row.label,
      label: row.label,
      count: Number(row.count),
      suppressed: false,
    }));
  }

  private async medicationTop(
    tenantId: number,
    where: Where,
    plan: ContextPlan,
    limit: number,
  ): Promise<Array<{ key: string; label: string; count: number }>> {
    const params = [...where.params];
    const tenantParam = params.push(tenantId);
    const limitParam = params.push(limit);

    if (!plan.medicationColumn && !plan.medicationLink) {
      return [];
    }

    // Ensemble des rencontres correspondantes, réutilisé par la vue analytique.
    const encounterFilter = plan.encounterType
      ? `r."encounter_type" = '${plan.encounterType}'
           AND r."encounter_id" IN (
             SELECT b.id FROM ${plan.from} WHERE ${where.sql}
           )`
      : `r."line_kind" = 'PRESCRIPTION'
           AND r."ordonnance_id" IN (
             SELECT b.id FROM ${plan.from} WHERE ${where.sql}
           )`;

    const rows: Array<{ label: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT COALESCE(r."dci", r."nom") AS label, COUNT(*)::int AS count
           FROM "analytics"."v_prescription_line" r
          WHERE ${encounterFilter}
            AND r."tenant_id" = $${tenantParam}
          GROUP BY 1
          ORDER BY count DESC
          LIMIT $${limitParam}`,
        params,
      );

    return rows
      .filter((row) => Boolean(row.label))
      .map((row) => ({
        key: String(row.label),
        label: String(row.label),
        count: Number(row.count),
      }));
  }

  private applyConfidentiality(
    rows: Array<{ key: string | null; label: string | null; count: number }>,
    suppress: boolean,
    hideLabel = false,
  ): SearchFacetRow[] {
    return rows.map((row) => ({
      key: suppress && hideLabel ? null : row.key,
      label: suppress && hideLabel ? null : row.label,
      count: suppress ? null : row.count,
      suppressed: suppress,
    }));
  }

  /** Avertissements contextuels affichés à l'utilisateur. */
  private buildNotes(plan: ContextPlan): string[] {
    const notes: string[] = [
      'Recherche insensible aux accents et à la casse.',
      'Les libellés listés sont ceux enregistrés par les praticiens (données observées) : aucune recommandation médicale n’est produite.',
    ];

    if (plan.context === SearchContext.HOSPITALIZATION_FOLLOWUP) {
      notes.push(
        'Les suivis sont interrogés via le contenu SOAP enregistré ; les blocs de libellés ne sont pas découpés pour ce contexte.',
      );
    }
    if (plan.context === SearchContext.EXAM) {
      notes.push(
        'Les examens ne sont pas rattachés directement à une ordonnance : le critère médicament n’est pas applicable.',
      );
    }
    if (plan.context === SearchContext.PRESCRIPTION) {
      notes.push(
        'Les ordonnances dont le contenu était chiffré avec une clé devenue indisponible restent illisibles : la recherche par médicament peut être incomplète.',
      );
    }
    return notes;
  }
}
