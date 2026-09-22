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
  /** Sources réellement utilisées par bloc, pour l'affichage. */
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
 * Critères d'un contexte.
 * - `complaints|diagnoses|management` : **expressions texte** comparées à
 *   `search_normalize(...) LIKE ANY(...)` (OR entre elles) ;
 * - `diagnosesJson` : chemins JSON d'un tableau `[{libelle}]` (SOAP) ;
 * - `medications|exams` : **prédicats SQL complets** contenant le jeton
 *   `{{like}}`, remplacé par le paramètre de motifs (permet EXISTS, JSON, etc.).
 */
interface ContextCriteria {
  complaints: string[];
  diagnoses: string[];
  diagnosesJson: string[];
  management: string[];
  medications: string[];
  exams: string[];
}

/**
 * Source d'agrégation pour un bloc de libellés.
 * - `SPLIT` : découpe un texte libre (virgules, points-virgules, JSON…) ;
 * - `JSON_LIBELLES` : parcourt un tableau `[{libelle}]` (SOAP).
 * Chaque source porte son propre `from`, ce qui permet de rattacher les suivis
 * d'hospitalisation sans dupliquer la logique.
 */
interface BlockSource {
  kind: 'SPLIT' | 'JSON_LIBELLES';
  expression: string;
  from: string;
}

/** Source du top médicaments (vue analytique des lignes de prescription). */
interface MedicationSource {
  /** Type de rencontre dans la vue (null → filtre sur `line_kind`). */
  encounterType: string | null;
  /** FROM fournissant les identifiants de rencontre. */
  from: string;
  /** Expression de l'identifiant de rencontre (`v_prescription_line.encounter_id`). */
  idExpression: string;
}

interface ContextPlan {
  context: SearchContext;
  label: string;
  /** FROM + jointures, alias principal `b`, patient `p`. */
  from: string;
  tenant: string;
  patient: string;
  date: string;
  department: string | null;
  validatedColumn: string | null;
  /** Type de rencontre utilisé pour le contrôle CIM-10. */
  encounterType: string | null;
  criteria: ContextCriteria;
  blocks: {
    complaints: BlockSource[];
    diagnoses: BlockSource[];
    management: BlockSource[];
  };
  medicationSources: MedicationSource[];
  /** Libellé affiché pour le bloc médicaments (null = non applicable). */
  medicationSource: string | null;
}

// --- Fragments SOAP réutilisables -------------------------------------------

/** Texte « subjectif » d'un suivi : plainte, motif, symptômes, résumé. */
const SOAP_SUBJECTIF = (alias: string) => `
  concat_ws(' ',
    ${alias}."soap"->'subjectif'->>'plaintePrincipale',
    ${alias}."soap"->'subjectif'->>'motifActuel',
    ${alias}."soap"->'subjectif'->>'symptomesRapportes',
    ${alias}."soap"->'subjectif'->>'resumeCas'
  )`;

/** Texte du « programme » d'un suivi : libellés de toutes les actions. */
const SOAP_PROGRAMME = (alias: string) => `
  (SELECT string_agg(a->>'libelle', ' ')
     FROM jsonb_array_elements(
       COALESCE(${alias}."soap"->'programme'->'actions', '[]'::jsonb)
     ) a)`;

/** Actions du programme filtrées par type (examen ou ordonnance). */
const SOAP_PROGRAMME_TYPES = (alias: string, types: string[]) => `
  EXISTS (
    SELECT 1 FROM jsonb_array_elements(
      COALESCE(${alias}."soap"->'programme'->'actions', '[]'::jsonb)
    ) a
     WHERE a->>'type' IN (${types.map((type) => `'${type}'`).join(', ')})
       AND search_normalize(a->>'libelle') LIKE ANY({{like}}::text[])
  )`;

/** Prédicat sur les diagnostics SOAP (tableau d'objets `{libelle}`). */
const SOAP_DIAGNOSTICS = (alias: string) => `
  EXISTS (
    SELECT 1 FROM jsonb_array_elements(
      COALESCE(${alias}."soap"->'appreciation'->'diagnostics', '[]'::jsonb)
    ) d
     WHERE search_normalize(d->>'libelle') LIKE ANY({{like}}::text[])
  )`;

/** Suivis rattachés à un séjour (utilisé pour élargir le contexte hospitalisation). */
const FOLLOWUPS_OF = `SELECT f2.id FROM "hospitalization_followup" f2 WHERE f2."hospitalizationId" = b.id`;

/** FROM du séjour enrichi de ses suivis (pour agréger les données SOAP). */
const HOSPITALIZATION_WITH_FOLLOWUPS = `"hospitalization" b
  JOIN "patient" p ON p.id = b."patientId"
  JOIN "hospitalization_followup" f ON f."hospitalizationId" = b.id`;

// --- FROM de base par contexte ----------------------------------------------
const CONSULTATION_FROM = '"consultation" b JOIN "patient" p ON p.id = b."patientId"';
const HOSPITALIZATION_FROM = '"hospitalization" b JOIN "patient" p ON p.id = b."patientId"';
const FOLLOWUP_FROM =
  '"hospitalization_followup" b JOIN "hospitalization" h ON h.id = b."hospitalizationId" JOIN "patient" p ON p.id = h."patientId"';
const EXAM_FROM = '"examens" b JOIN "patient" p ON p.id = b."patientId"';
const PRESCRIPTION_FROM =
  '"ordonnance" b LEFT JOIN "patient" p ON p.id = b."patientId"';

const PLANS: Record<SearchContext, ContextPlan> = {
  [SearchContext.CONSULTATION]: {
    context: SearchContext.CONSULTATION,
    label: 'Consultations',
    from: '"consultation" b JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."createdAt"',
    department: 'b."departmentId"',
    validatedColumn: 'b."isValidated"',
    encounterType: 'CONSULTATION',
    criteria: {
      complaints: ['b."motifEtPlaintes"'],
      diagnoses: ['b."hypotheseDiagnostique"'],
      diagnosesJson: [],
      management: ['b."priseEnCharge"'],
      medications: [
        `EXISTS (SELECT 1 FROM "ordonnance" o
                  WHERE o."consultationId" = b.id
                    AND (search_normalize(o."medicaments"::text) LIKE ANY({{like}}::text[])
                         OR EXISTS (SELECT 1 FROM "ligne_ordonnance" lo
                                      JOIN "medicament" m ON m.id = lo."medicament_id"
                                     WHERE lo."ordonnance_id" = o.id
                                       AND (search_normalize(m."nom") LIKE ANY({{like}}::text[])
                                            OR search_normalize(m."dci") LIKE ANY({{like}}::text[])))))`,
      ],
      exams: [
        `EXISTS (SELECT 1 FROM "examens" e
                  WHERE e."consultationId" = b.id
                    AND (search_normalize(e."nature"::text) LIKE ANY({{like}}::text[])
                         OR search_normalize(e."type"::text) LIKE ANY({{like}}::text[])
                         OR search_normalize(e."code"::text) LIKE ANY({{like}}::text[])))`,
      ],
    },
    blocks: {
      complaints: [{ kind: 'SPLIT', expression: 'b."motifEtPlaintes"', from: CONSULTATION_FROM }],
      diagnoses: [{ kind: 'SPLIT', expression: 'b."hypotheseDiagnostique"', from: CONSULTATION_FROM }],
      management: [{ kind: 'SPLIT', expression: 'b."priseEnCharge"', from: CONSULTATION_FROM }],
    },
    medicationSources: [{ encounterType: 'CONSULTATION', from: CONSULTATION_FROM, idExpression: 'b.id' }],
    medicationSource: 'ordonnances de la consultation',
  },

  [SearchContext.HOSPITALIZATION]: {
    context: SearchContext.HOSPITALIZATION,
    label: 'Hospitalisations',
    from: '"hospitalization" b JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."admissionDate"',
    department: 'b."departmentId"',
    validatedColumn: null,
    encounterType: 'HOSPITALIZATION',
    // Le séjour est élargi à ses suivis : motif/soap, diagnostics, programme,
    // examens et ordonnances demandés pendant le séjour.
    criteria: {
      complaints: [
        'b."admissionReason"',
        `EXISTS (SELECT 1 FROM "hospitalization_followup" f
                  WHERE f."hospitalizationId" = b.id
                    AND search_normalize(${SOAP_SUBJECTIF('f')}::text) LIKE ANY({{like}}::text[]))`,
      ],
      diagnoses: [
        'b."dischargeSummary"',
        `EXISTS (SELECT 1 FROM "hospitalization_followup" f
                  WHERE f."hospitalizationId" = b.id
                    AND ${SOAP_DIAGNOSTICS('f')})`,
      ],
      diagnosesJson: [],
      management: [
        'b."treatmentPlan"',
        `EXISTS (SELECT 1 FROM "hospitalization_followup" f
                  WHERE f."hospitalizationId" = b.id
                    AND search_normalize(${SOAP_PROGRAMME('f')}::text) LIKE ANY({{like}}::text[]))`,
      ],
      medications: [
        `EXISTS (SELECT 1 FROM "ordonnance" o
                  WHERE (o."hospitalizationId" = b.id
                         OR o."hospitalizationFollowUpId" IN (${FOLLOWUPS_OF}))
                    AND (search_normalize(o."medicaments"::text) LIKE ANY({{like}}::text[])
                         OR EXISTS (SELECT 1 FROM "ligne_ordonnance" lo
                                      JOIN "medicament" m ON m.id = lo."medicament_id"
                                     WHERE lo."ordonnance_id" = o.id
                                       AND (search_normalize(m."nom") LIKE ANY({{like}}::text[])
                                            OR search_normalize(m."dci") LIKE ANY({{like}}::text[])))))`,
        `EXISTS (SELECT 1 FROM "hospitalization_followup" f
                  WHERE f."hospitalizationId" = b.id
                    AND ${SOAP_PROGRAMME_TYPES('f', ['ORDONNANCE'])})`,
      ],
      exams: [
        `EXISTS (SELECT 1 FROM "examens" e
                  WHERE (e."hospitalisationId" = b.id
                         OR e."hospitalizationFollowUpId" IN (${FOLLOWUPS_OF}))
                    AND (search_normalize(e."nature"::text) LIKE ANY({{like}}::text[])
                         OR search_normalize(e."type"::text) LIKE ANY({{like}}::text[])
                         OR search_normalize(e."code"::text) LIKE ANY({{like}}::text[])))`,
        `EXISTS (SELECT 1 FROM "hospitalization_followup" f
                  WHERE f."hospitalizationId" = b.id
                    AND ${SOAP_PROGRAMME_TYPES('f', ['EXAMEN_BIOLOGIQUE', 'IMAGERIE'])})`,
      ],
    },
    blocks: {
      // Motifs d'admission + subjectif des suivis.
      complaints: [
        { kind: 'SPLIT', expression: 'b."admissionReason"', from: HOSPITALIZATION_FROM },
        {
          kind: 'SPLIT',
          expression: SOAP_SUBJECTIF('f'),
          from: HOSPITALIZATION_WITH_FOLLOWUPS,
        },
      ],
      // Synthèse de sortie + diagnostics d'appréciation des suivis.
      diagnoses: [
        { kind: 'SPLIT', expression: 'b."dischargeSummary"', from: HOSPITALIZATION_FROM },
        {
          kind: 'JSON_LIBELLES',
          expression: `f."soap"->'appreciation'->'diagnostics'`,
          from: HOSPITALIZATION_WITH_FOLLOWUPS,
        },
      ],
      // Plan de traitement + programme des suivis.
      management: [
        { kind: 'SPLIT', expression: 'b."treatmentPlan"', from: HOSPITALIZATION_FROM },
        { kind: 'SPLIT', expression: SOAP_PROGRAMME('f'), from: HOSPITALIZATION_WITH_FOLLOWUPS },
      ],
    },
    medicationSources: [
      { encounterType: 'HOSPITALIZATION', from: HOSPITALIZATION_FROM, idExpression: 'b.id' },
      // Ordonnances des suivis du séjour (identifiant = celui du suivi).
      {
        encounterType: 'HOSPITALIZATION_FOLLOWUP',
        from: `"hospitalization_followup" bf JOIN "hospitalization" b ON b.id = bf."hospitalizationId" JOIN "patient" p ON p.id = b."patientId"`,
        idExpression: 'bf.id',
      },
    ],
    medicationSource: 'ordonnances du séjour et de ses suivis',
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
    validatedColumn: null,
    encounterType: 'HOSPITALIZATION_FOLLOWUP',
    criteria: {
      complaints: [SOAP_SUBJECTIF('b')],
      diagnoses: [`COALESCE(b."soap"->'appreciation'->'diagnostics'::text, '')`],
      diagnosesJson: [`b."soap"->'appreciation'->'diagnostics'`],
      management: [SOAP_PROGRAMME('b')],
      medications: [
        `EXISTS (SELECT 1 FROM "ordonnance" o
                  WHERE o."hospitalizationFollowUpId" = b.id
                    AND (search_normalize(o."medicaments"::text) LIKE ANY({{like}}::text[])
                         OR EXISTS (SELECT 1 FROM "ligne_ordonnance" lo
                                      JOIN "medicament" m ON m.id = lo."medicament_id"
                                     WHERE lo."ordonnance_id" = o.id
                                       AND (search_normalize(m."nom") LIKE ANY({{like}}::text[])
                                            OR search_normalize(m."dci") LIKE ANY({{like}}::text[])))))`,
        SOAP_PROGRAMME_TYPES('b', ['ORDONNANCE']),
      ],
      exams: [
        `EXISTS (SELECT 1 FROM "examens" e
                  WHERE e."hospitalizationFollowUpId" = b.id
                    AND (search_normalize(e."nature"::text) LIKE ANY({{like}}::text[])
                         OR search_normalize(e."type"::text) LIKE ANY({{like}}::text[])
                         OR search_normalize(e."code"::text) LIKE ANY({{like}}::text[])))`,
        SOAP_PROGRAMME_TYPES('b', ['EXAMEN_BIOLOGIQUE', 'IMAGERIE']),
      ],
    },
    blocks: {
      complaints: [{ kind: 'SPLIT', expression: SOAP_SUBJECTIF('b'), from: FOLLOWUP_FROM }],
      diagnoses: [
        {
          kind: 'JSON_LIBELLES',
          expression: `b."soap"->'appreciation'->'diagnostics'`,
          from: FOLLOWUP_FROM,
        },
      ],
      management: [{ kind: 'SPLIT', expression: SOAP_PROGRAMME('b'), from: FOLLOWUP_FROM }],
    },
    medicationSources: [
      { encounterType: 'HOSPITALIZATION_FOLLOWUP', from: FOLLOWUP_FROM, idExpression: 'b.id' },
    ],
    medicationSource: 'ordonnances et programme du suivi',
  },

  [SearchContext.EXAM]: {
    context: SearchContext.EXAM,
    label: 'Examens',
    from: '"examens" b JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."datePrescription"',
    department: 'b."departmentId"',
    validatedColumn: 'b."isValidated"',
    encounterType: 'EXAMEN',
    criteria: {
      complaints: [],
      diagnoses: ['b."diagnosticsConfirmes"'],
      diagnosesJson: [],
      management: ['b."priseEnCharge"'],
      medications: [],
      exams: [
        `(search_normalize(b."nature"::text) LIKE ANY({{like}}::text[])
          OR search_normalize(b."type"::text) LIKE ANY({{like}}::text[])
          OR search_normalize(b."code"::text) LIKE ANY({{like}}::text[]))`,
      ],
    },
    blocks: {
      complaints: [],
      diagnoses: [{ kind: 'SPLIT', expression: 'b."diagnosticsConfirmes"', from: EXAM_FROM }],
      management: [{ kind: 'SPLIT', expression: 'b."priseEnCharge"', from: EXAM_FROM }],
    },
    medicationSources: [],
    medicationSource: null,
  },

  [SearchContext.PRESCRIPTION]: {
    context: SearchContext.PRESCRIPTION,
    label: 'Ordonnances',
    // LEFT JOIN : certaines ordonnances n'ont pas de patient rattaché.
    from: '"ordonnance" b LEFT JOIN "patient" p ON p.id = b."patientId"',
    tenant: 'b."userId"',
    patient: 'b."patientId"',
    date: 'b."createdAt"',
    department: null,
    validatedColumn: null,
    encounterType: null,
    criteria: {
      complaints: [],
      diagnoses: [],
      diagnosesJson: [],
      management: [],
      medications: [
        `(search_normalize(b."medicaments"::text) LIKE ANY({{like}}::text[])
          OR EXISTS (SELECT 1 FROM "ligne_ordonnance" lo
                       JOIN "medicament" m ON m.id = lo."medicament_id"
                      WHERE lo."ordonnance_id" = b.id
                        AND (search_normalize(m."nom") LIKE ANY({{like}}::text[])
                             OR search_normalize(m."dci") LIKE ANY({{like}}::text[]))))`,
      ],
      exams: [],
    },
    blocks: { complaints: [], diagnoses: [], management: [] },
    medicationSources: [{ encounterType: null, from: PRESCRIPTION_FROM, idExpression: 'b.id' }],
    medicationSource: 'ordonnances',
  },
};

/**
 * 🔎 Moteur de recherche médicale multicritère (100 % SQL).
 *
 * Le chiffrement de niveau champ étant désactivé, tous les champs cliniques sont
 * comparés via `search_normalize()` : recherche insensible aux accents et à la
 * casse, sans déchiffrement applicatif.
 *
 * Chaque contexte est **élargi aux données réellement rattachées** :
 * - un séjour d'hospitalisation englobe ses suivis (SOAP subjectif, diagnostics,
 *   programme, examens et ordonnances demandés) ;
 * - un suivi expose subjectif/appreciation/programme du SOAP ;
 * - une consultation expose ses ordonnances et examens liés.
 *
 * Garanties : `tenantId` en premier paramètre lié de chaque requête, périmètre
 * départemental non élargissable, k-anonymat, aucune donnée nominative, erreur
 * SQL remontée (jamais convertie en zéro).
 */
@Injectable()
export class MedicalSearchService {
  private readonly logger = new Logger(MedicalSearchService.name);

  /**
   * Au-delà de cette population, les blocs agrégés sont ignorés : ils
   * imposeraient un parcours complet de table et monopoliseraient une connexion.
   * Les comptages restent exacts.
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

    const blocksAllowed =
      totals.consultations <= MedicalSearchService.MAX_ROWS_FOR_BLOCKS;

    const topMedications = blocksAllowed
      ? await this.medicationTop(scope.tenantId, where, plan, topLimit)
      : [];
    const topComplaints = blocksAllowed
      ? await this.labelTop(where, plan.blocks.complaints, topLimit)
      : [];
    const topDiagnoses = blocksAllowed
      ? await this.labelTop(where, plan.blocks.diagnoses, topLimit)
      : [];
    const topManagement = blocksAllowed
      ? await this.labelTop(where, plan.blocks.management, topLimit)
      : [];

    const suppressAll = totals.consultations < minCellSize;
    const notes = this.buildNotes(plan, blocksAllowed, suppressAll, totals.consultations, minCellSize);

    return {
      context: plan.context,
      totals,
      period: { startDate: dto.startDate ?? null, endDate: dto.endDate ?? null },
      demographics: {
        genders: this.applyConfidentiality(genders, suppressAll),
        ageBands: this.applyConfidentiality(ageBands, suppressAll),
      },
      topComplaints,
      topDiagnoses,
      topManagement,
      topMedications: this.applyConfidentiality(topMedications, suppressAll, true),
      blockSources: {
        complaints:
          plan.blocks.complaints.length > 0 ? 'motif / subjectif SOAP enregistré' : null,
        diagnoses:
          plan.blocks.diagnoses.length > 0
            ? 'hypothèse, synthèse et diagnostics SOAP'
            : null,
        management:
          plan.blocks.management.length > 0 ? 'prise en charge / programme SOAP' : null,
        medications: plan.medicationSource,
      },
      matchedConsultations: totals.consultations,
      minCellSize,
      notes,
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

    this.pushScope(scope, dto, plan, params, fixed);
    this.pushPeriod(dto, plan, params, fixed);
    this.pushDemographics(dto, plan, params, fixed, clinical);

    // Recherche libre : tous les champs texte du contexte + diagnostics JSON.
    if (dto.text && dto.text.trim()) {
      const like = this.likeParam(params, [dto.text]);
      const alternatives = [
        ...plan.criteria.complaints,
        ...plan.criteria.diagnoses,
        ...plan.criteria.management,
        ...plan.criteria.medications,
        ...plan.criteria.exams,
      ]
        .map((expression) => this.predicate(expression, params, like))
        .filter((value): value is string => Boolean(value));

      if (alternatives.length > 0) {
        clinical.push(`(${alternatives.join(' OR ')})`);
      }
    }

    this.pushCriterion(clinical, params, plan.criteria.complaints, dto.complaints);
    this.pushCriterion(clinical, params, plan.criteria.diagnoses, dto.diagnoses);
    this.pushCriterion(clinical, params, plan.criteria.diagnosesJson, dto.diagnoses);
    this.pushCriterion(clinical, params, plan.criteria.management, dto.management);
    this.pushCriterion(clinical, params, plan.criteria.medications, dto.medications);
    this.pushCriterion(clinical, params, plan.criteria.exams, dto.examNatures);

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

    const connector =
      (dto.matchMode ?? SearchMatchMode.ALL) === SearchMatchMode.ANY
        ? ' OR '
        : ' AND ';

    const clauses =
      clinical.length > 0 ? [...fixed, `(${clinical.join(connector)})`] : fixed;

    return { sql: clauses.join(' AND '), params };
  }

  private pushScope(
    scope: SearchScope,
    dto: MedicalSearchDto,
    plan: ContextPlan,
    params: unknown[],
    fixed: string[],
  ): void {
    if (!plan.department) {
      return;
    }
    const allowed = scope.allowedDepartmentIds;
    let effective: number[] | null;
    if (allowed === null) {
      effective = dto.departmentIds ?? null;
    } else {
      effective = dto.departmentIds
        ? dto.departmentIds.filter((id) => allowed.includes(id))
        : allowed;
    }
    if (effective === null) {
      return;
    }
    if (effective.length === 0) {
      fixed.push('1 = 0');
      return;
    }
    fixed.push(`${plan.department} = ANY($${params.push(effective)}::int[])`);
  }

  private pushPeriod(
    dto: MedicalSearchDto,
    plan: ContextPlan,
    params: unknown[],
    fixed: string[],
  ): void {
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
  }

  private pushDemographics(
    dto: MedicalSearchDto,
    plan: ContextPlan,
    params: unknown[],
    fixed: string[],
    clinical: string[],
  ): void {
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
  }

  /** Ajoute un groupe de critères (OR interne) au bloc clinique. */
  private pushCriterion(
    clinical: string[],
    params: unknown[],
    expressions: string[],
    values: string[] | undefined,
  ): void {
    if (!values || values.length === 0 || expressions.length === 0) {
      return;
    }
    const like = this.likeParam(params, values);
    const predicates = expressions
      .map((expression) => this.predicate(expression, params, like))
      .filter((value): value is string => Boolean(value));
    if (predicates.length > 0) {
      clinical.push(`(${predicates.join(' OR ')})`);
    }
  }

  /**
   * Transforme une expression en prédicat :
   * - `{{like}}` présent → prédicat complet fourni par le plan ;
   * - sinon → comparaison texte normalisée.
   */
  private predicate(
    expression: string,
    params: unknown[],
    likeParam: number,
  ): string | null {
    if (expression.includes('{{like}}')) {
      return expression.replace(/\{\{like\}\}/g, `$${likeParam}`);
    }
    if (!expression.trim()) {
      return null;
    }
    return `search_normalize(${this.asText(expression)}) LIKE ANY($${likeParam}::text[])`;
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
   * Normalisation applicative alignée sur `search_normalize()` SQL :
   * accents, casse **et pluriel** (le « s » final est neutralisé). Les deux
   * implémentations doivent rester identiques, sinon un critère ne trouverait
   * pas les données stockées.
   */
  private normalize(value: string): string {
    return (value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/gi, 'oe')
      .replace(/æ/gi, 'ae')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/s\b/g, '')
      .trim();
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
  ): Promise<{ consultations: number; patients: number }> {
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
   * Agrégation d'un bloc de libellés en **une seule requête** : chaque source
   * produit une colonne `label` puis le tout est regroupé sur la forme
   * normalisée (donc « Fièvre » et « fievre » comptent ensemble).
   */
  private async labelTop(
    where: Where,
    sources: BlockSource[],
    limit: number,
  ): Promise<SearchFacetRow[]> {
    if (sources.length === 0) {
      return [];
    }

    const params = [...where.params];
    const limitParam = params.push(limit);

    const selects = sources.map((source) => {
      if (source.kind === 'JSON_LIBELLES') {
        return `SELECT x->>'libelle' AS label
                  FROM ${source.from}
                  CROSS JOIN LATERAL jsonb_array_elements(
                    COALESCE(${source.expression}, '[]'::jsonb)
                  ) x
                 WHERE ${where.sql}`;
      }
      return `SELECT regexp_split_to_table(
                COALESCE(${this.asText(source.expression)}, ''),
                '[,;•|/\\[\\]"\\n\\r]+'
              ) AS label
                FROM ${source.from}
               WHERE ${where.sql}`;
    });

    const rows: Array<{ label: string; count: number }> =
      await this.dataSource.query(
        `SELECT MIN(btrim(label)) AS label, COUNT(*)::int AS count
           FROM (
             ${selects.join(' UNION ALL ')}
           ) t
          WHERE btrim(label) <> ''
            AND length(btrim(label)) BETWEEN 3 AND 90
          GROUP BY search_normalize(label)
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

  /**
   * Top médicaments : agrège toutes les sources du contexte (par exemple séjour
   * **et** ses suivis) en une seule requête.
   */
  private async medicationTop(
    tenantId: number,
    where: Where,
    plan: ContextPlan,
    limit: number,
  ): Promise<Array<{ key: string; label: string; count: number }>> {
    if (plan.medicationSources.length === 0) {
      return [];
    }

    const params = [...where.params];
    const tenantParam = params.push(tenantId);
    const limitParam = params.push(limit);

    const selects = plan.medicationSources.map((source) => {
      const filter = source.encounterType
        ? `r."encounter_type" = '${source.encounterType}'
             AND r."encounter_id" IN (
               SELECT ${source.idExpression} FROM ${source.from} WHERE ${where.sql}
             )`
        : `r."line_kind" = 'PRESCRIPTION'
             AND r."ordonnance_id" IN (
               SELECT ${source.idExpression} FROM ${source.from} WHERE ${where.sql}
             )`;
      return `SELECT COALESCE(r."dci", r."nom") AS label, COUNT(*)::int AS count
                FROM "analytics"."v_prescription_line" r
               WHERE ${filter}
                 AND r."tenant_id" = $${tenantParam}
               GROUP BY 1`;
    });

    const rows: Array<{ label: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT label, SUM(count)::int AS count
           FROM (${selects.join(' UNION ALL ')}) t
          GROUP BY label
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

  private buildNotes(
    plan: ContextPlan,
    blocksAllowed: boolean,
    suppressAll: boolean,
    matched: number,
    minCellSize: number,
  ): string[] {
    const notes: string[] = [
      'Recherche insensible aux accents et à la casse.',
      'Les libellés listés sont ceux enregistrés par les praticiens (données observées) : aucune recommandation médicale n’est produite.',
    ];

    if (plan.context === SearchContext.HOSPITALIZATION) {
      notes.push(
        'Le séjour inclut ses suivis : subjectif (SOAP), diagnostics d’appréciation, actes du programme, examens et ordonnances demandés pendant le séjour.',
      );
    }
    if (plan.context === SearchContext.HOSPITALIZATION_FOLLOWUP) {
      notes.push(
        'Suivi interrogé via les sections SOAP : subjectif (plainte, motif, symptômes), appréciation (diagnostics) et programme (actes, examens, ordonnances).',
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
    if (!blocksAllowed) {
      notes.push(
        `Population très large (${matched}) : les blocs de libellés et de médicaments ne sont pas calculés pour préserver la base. Ajoutez une période, un service ou un critère pour les obtenir.`,
      );
    }
    if (suppressAll) {
      notes.push(
        `Population correspondante inférieure à ${minCellSize} : les effectifs sont masqués (protection contre la ré-identification). Élargissez les critères pour les afficher.`,
      );
    }
    return notes;
  }
}
