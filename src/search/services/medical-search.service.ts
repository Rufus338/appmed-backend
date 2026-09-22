import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EncryptionService } from '../../security/encryption/encryption.service';
import {
  decouperTermesCliniques,
  normaliserCleClinique,
  normaliserTexteRecherche,
} from '../../common/utils/clinical-text.util';
import {
  MedicalSearchDto,
  SEARCH_AGE_BANDS,
  SEARCH_AGE_PRESETS,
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
  topDiagnoses: SearchFacetRow[];
  topComplaints: SearchFacetRow[];
  topManagement: SearchFacetRow[];
  topMedications: SearchFacetRow[];
  /** Les blocs textuels (diagnostics/plaintes/prises en charge) ont-ils pu être calculés ? */
  textBreakdown: { performed: boolean; reason?: string };
  matchedConsultations: number;
  scannedCandidates: number;
  encryptedPrescriptionsInScope: number;
  /** Nombre de champs textuels non déchiffrables (clé de chiffrement incompatible). */
  decryptionFailures: number;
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

interface TextDoc {
  id: number;
  /** Texte déchiffré tel qu'enregistré (sert à l'affichage). */
  raw: { motif: string; diagnostic: string; management: string };
  /** Texte normalisé (sans accents) utilisé uniquement pour la comparaison. */
  norm: { motif: string; diagnostic: string; management: string };
}

type TextField = 'motif' | 'diagnostic' | 'management';

interface DecryptContext {
  tenantId: number | null;
  subjectId: number;
  createdByMembershipId: string | null;
}

interface AggregateWhere {
  sql: string;
  params: unknown[];
}

/**
 * 🔎 Moteur de recherche médicale multicritère (contexte Consultation).
 *
 * ⚠️ Contrainte structurante : les champs cliniques de la consultation
 * (`motifEtPlaintes`, `hypotheseDiagnostique`, `priseEnCharge`…) sont **chiffrés
 * au niveau champ** par `PhiEncryptionSubscriber`. Un `LIKE` SQL matcherait le
 * chiffré : les critères textuels sont donc appliqués **côté serveur après
 * déchiffrement**, sur un ensemble de candidats préalablement borné par les
 * critères non chiffrés (période, service, sexe, âge, médicaments, diagnostics
 * normalisés).
 *
 * Garanties :
 * - `tenantId` injecté en premier paramètre lié sur CHAQUE requête ;
 * - périmètre départemental appliqué (le client ne peut que restreindre) ;
 * - k-anonymat sur toutes les répartitions ;
 * - aucune donnée nominative : les patients sont exposés par `Patient N°<id>` ;
 * - une erreur SQL est remontée, jamais convertie en `0`.
 */
@Injectable()
export class MedicalSearchService {
  private readonly logger = new Logger(MedicalSearchService.name);

  /** Au-delà, le filtrage textuel est refusé (ensemble non borné). */
  private static readonly MAX_CANDIDATES = 20000;

  constructor(
    private readonly dataSource: DataSource,
    @Optional()
    private readonly encryption?: EncryptionService,
  ) {}

  async search(scope: SearchScope, dto: MedicalSearchDto): Promise<SearchSummary> {
    const match = await this.resolveMatch(scope, dto);
    const minCellSize = dto.minCellSize ?? 5;
    const topLimit = dto.topLimit ?? 15;

    const totals = await this.totals(match.aggregate);
    const genders = await this.genderDistribution(match.aggregate);
    const ageBands = await this.ageBandDistribution(match.aggregate);
    const topMedications = await this.medicationTop(
      scope.tenantId,
      match.aggregate,
      topLimit,
    );
    const encryptedPrescriptionsInScope = await this.encryptedPrescriptionCount(
      scope.tenantId,
      match.aggregate,
    );

    const scopedDocs = match.docs
      ? this.restrictDocs(match.docs, match.matchedIds)
      : null;

    const topDiagnoses = scopedDocs
      ? this.freeTextTop(scopedDocs, 'diagnostic', topLimit, minCellSize)
      : [];
    const topComplaints = scopedDocs
      ? this.freeTextTop(scopedDocs, 'motif', topLimit, minCellSize)
      : [];
    const topManagement = scopedDocs
      ? this.freeTextTop(scopedDocs, 'management', topLimit, minCellSize)
      : [];

    const notes: string[] = [
      'Les critères textuels (plainte, diagnostic, prise en charge) sont appliqués après déchiffrement côté serveur : le chiffrement de niveau champ interdit toute recherche SQL directe.',
      'Les diagnostics et prises en charge listés sont les libellés tels qu’enregistrés par les praticiens (données observées, aucune recommandation médicale).',
    ];
    if (encryptedPrescriptionsInScope > 0) {
      notes.push(
        `${encryptedPrescriptionsInScope} ordonnance(s) du périmètre sont chiffrées et ne peuvent pas alimenter la recherche par médicament : les volumes de médicaments peuvent être sous-estimés.`,
      );
    }
    if (match.decryptionFailures > 0) {
      notes.push(
        `${match.decryptionFailures} champ(s) clinique(s) n'ont pas pu être déchiffrés (clé ou contexte de chiffrement incompatible) : les recherches et répartitions textuelles peuvent être incomplètes.`,
      );
    }

    return {
      context: dto.context ?? SearchContext.CONSULTATION,
      totals,
      period: {
        startDate: dto.startDate ?? null,
        endDate: dto.endDate ?? null,
      },
      demographics: {
        genders: this.applyConfidentiality(genders, minCellSize),
        ageBands: this.applyConfidentiality(ageBands, minCellSize, true),
      },
      topDiagnoses,
      topComplaints,
      topManagement,
      topMedications: this.applyConfidentiality(topMedications, minCellSize, true),
      textBreakdown: scopedDocs
        ? { performed: true }
        : {
            performed: false,
            reason: `Blocs textuels non calculés : ${match.baseCount} consultations correspondent. Ajoutez une période, un service ou un critère pour les obtenir.`,
          },
      matchedConsultations: totals.consultations,
      scannedCandidates: match.scannedCandidates,
      encryptedPrescriptionsInScope,
      decryptionFailures: match.decryptionFailures,
      minCellSize,
      notes,
    };
  }

  async listPatients(
    scope: SearchScope,
    dto: MedicalSearchDto,
  ): Promise<SearchPatientPage> {
    const match = await this.resolveMatch(scope, dto);
    const page = Math.max(dto.page ?? 1, 1);
    const limit = Math.min(Math.max(dto.limit ?? 25, 1), 200);

    const total = match.matchedIds
      ? match.matchedIds.length > 0
        ? await this.countPatientsByIds(scope.tenantId, match.matchedIds)
        : 0
      : await this.countPatientsByWhere(match.aggregate);

    if (total === 0) {
      return { total: 0, page, limit, totalPages: 0, patients: [] };
    }

    const rows: Array<{
      patient_id: number;
      consultation_id: number;
      occurred_at: Date | string | null;
    }> = await this.dataSource.query(
      match.matchedIds
        ? `SELECT DISTINCT ON (c."patientId")
                  c."patientId" AS patient_id,
                  c.id AS consultation_id,
                  c."createdAt" AS occurred_at
             FROM "consultation" c
            WHERE c."userId" = $1 AND c.id = ANY($2::int[])
            ORDER BY c."patientId", c."createdAt" DESC`
        : `SELECT DISTINCT ON (c."patientId")
                  c."patientId" AS patient_id,
                  c.id AS consultation_id,
                  c."createdAt" AS occurred_at
             FROM "consultation" c
             JOIN "patient" p ON p.id = c."patientId"
            WHERE ${match.aggregate.sql}
            ORDER BY c."patientId", c."createdAt" DESC`,
      match.matchedIds
        ? [scope.tenantId, match.matchedIds]
        : match.aggregate.params,
    );

    const sorted = rows
      .map((row) => ({
        patientId: Number(row.patient_id),
        label: `Patient N°${Number(row.patient_id)}`,
        consultationId: Number(row.consultation_id),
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

  /** Facettes d'aide à la saisie (aucune donnée nominative). */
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
      contexts: [
        { value: SearchContext.CONSULTATION, label: 'Consultations', enabled: true },
      ],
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
  // Résolution des correspondances
  // ---------------------------------------------------------------------------

  private async resolveMatch(
    scope: SearchScope,
    dto: MedicalSearchDto,
  ): Promise<{
    aggregate: AggregateWhere;
    matchedIds: number[] | null;
    docs: Map<number, TextDoc> | null;
    baseCount: number;
    scannedCandidates: number;
    decryptionFailures: number;
  }> {
    const base = this.buildBaseWhere(scope, dto);
    const baseCount = await this.countConsultations(base);

    const needsText = this.hasTextCriteria(dto);
    const cap = MedicalSearchService.MAX_CANDIDATES;

    if (needsText && baseCount > cap) {
      throw new BadRequestException(
        `Recherche textuelle impossible sur ${baseCount} consultations (maximum ${cap}). Ajoutez une période, un service, un sexe ou une tranche d'âge pour restreindre.`,
      );
    }

    if (needsText) {
      const { docs, decryptionFailures } = await this.loadCandidates(base, cap);
      const matchedIds = this.filterByText(docs, dto);
      return {
        aggregate: {
          sql: `c."userId" = $1 AND c.id = ANY($2::int[])`,
          params: [scope.tenantId, matchedIds],
        },
        matchedIds,
        docs,
        baseCount,
        scannedCandidates: docs.size,
        decryptionFailures,
      };
    }

    // Sans critère textuel : agrégats exacts directement en SQL. Les documents
    // ne sont chargés (pour les blocs textuels) que si l'ensemble reste borné.
    if (baseCount <= cap) {
      const { docs, decryptionFailures } = await this.loadCandidates(base, cap);
      return {
        aggregate: base,
        matchedIds: null,
        docs,
        baseCount,
        scannedCandidates: baseCount,
        decryptionFailures,
      };
    }

    return {
      aggregate: base,
      matchedIds: null,
      docs: null,
      baseCount,
      scannedCandidates: baseCount,
      decryptionFailures: 0,
    };
  }

  /**
   * Construit le WHERE « base » : uniquement des colonnes NON chiffrées ou des
   * tables structurées. Les critères textuels sont traités après déchiffrement.
   */
  private buildBaseWhere(scope: SearchScope, dto: MedicalSearchDto): AggregateWhere {
    if (!Number.isInteger(scope.tenantId) || scope.tenantId <= 0) {
      throw new BadRequestException('Contexte tenant invalide');
    }

    const params: unknown[] = [];
    const clauses: string[] = [`c."userId" = $${params.push(scope.tenantId)}`];

    // Périmètre départemental : le client ne peut que restreindre.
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
        clauses.push('1 = 0');
      } else {
        clauses.push(`c."departmentId" = ANY($${params.push(effective)}::int[])`);
      }
    }

    if (dto.startDate) {
      clauses.push(`c."createdAt" >= $${params.push(new Date(dto.startDate))}`);
    }
    if (dto.endDate) {
      clauses.push(
        `c."createdAt" < $${params.push(
          new Date(new Date(dto.endDate).getTime() + 24 * 3600 * 1000),
        )}`,
      );
    }

    if (dto.genders && dto.genders.length > 0) {
      clauses.push(`p.gender = ANY($${params.push(dto.genders)}::text[])`);
    }

    const ageExpr = `date_part('year', age(c."createdAt", p."dateOfBirth"))`;

    if (dto.ageBands && dto.ageBands.length > 0) {
      clauses.push(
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
        clauses.push(
          `(${ranges
            .map((range) => `(${ageExpr} BETWEEN ${range.min} AND ${range.max})`)
            .join(' OR ')})`,
        );
      }
    }

    if (dto.ageMin !== undefined) {
      clauses.push(`${ageExpr} >= $${params.push(dto.ageMin)}`);
    }
    if (dto.ageMax !== undefined) {
      clauses.push(`${ageExpr} <= $${params.push(dto.ageMax)}`);
    }

    if (dto.validatedOnly) {
      clauses.push(`c."isValidated" = true`);
    }

    // Diagnostics normalisés (non chiffrés) — exploités dès que la normalisation
    // alimente `clinical_diagnosis`.
    const diagnosisClauses: string[] = [];
    if (dto.diagnoses && dto.diagnoses.length > 0) {
      diagnosisClauses.push(
        `d.label ILIKE ANY($${params.push(
          dto.diagnoses.map((term) => `%${term}%`),
        )}::text[])`,
        `d."normalizedKey" ILIKE ANY($${params.push(
          dto.diagnoses.map((term) => `%${normaliserCleClinique(term)}%`),
        )}::text[])`,
      );
    }
    if (dto.cim10Codes && dto.cim10Codes.length > 0) {
      diagnosisClauses.push(
        `d."cim10Code" = ANY($${params.push(dto.cim10Codes)}::text[])`,
      );
    }
    if (diagnosisClauses.length > 0) {
      clauses.push(
        `EXISTS (SELECT 1 FROM "clinical_diagnosis" d
                  WHERE d."encounterType" = 'CONSULTATION'
                    AND d."encounterId" = c.id
                    AND d."recordStatus" = 'CURRENT'
                    AND (${diagnosisClauses.join(' OR ')}))`,
      );
    }

    // Médicaments : lignes structurées (non chiffrées) + ordonnances déchiffrables.
    if (dto.medications && dto.medications.length > 0) {
      const likeParam = params.push(
        dto.medications.map((term) => `%${term}%`),
      );
      clauses.push(
        `(
          EXISTS (SELECT 1 FROM "ordonnance" o
                    LEFT JOIN LATERAL jsonb_array_elements(
                      "analytics"."safe_jsonb_array"(o."medicaments")
                    ) AS line(item) ON TRUE
                   WHERE o."consultationId" = c.id
                     AND (line.item->>'nom' ILIKE ANY($${likeParam}::text[])
                          OR line.item->>'dci' ILIKE ANY($${likeParam}::text[])))
          OR EXISTS (SELECT 1 FROM "ligne_ordonnance" lo
                       JOIN "ordonnance" o2 ON o2.id = lo."ordonnance_id"
                       JOIN "medicament" m ON m.id = lo."medicament_id"
                      WHERE o2."consultationId" = c.id
                        AND (m.nom ILIKE ANY($${likeParam}::text[])
                             OR m.dci ILIKE ANY($${likeParam}::text[])))
        )`,
      );
    }

    return { sql: clauses.join(' AND '), params };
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
  // Chargement + déchiffrement des champs textuels
  // ---------------------------------------------------------------------------

  private async loadCandidates(
    base: AggregateWhere,
    limit: number,
  ): Promise<{ docs: Map<number, TextDoc>; decryptionFailures: number }> {
    const rows: Array<{
      id: number;
      motif: string | null;
      diagnostic: string | null;
      management: string | null;
      user_id: number | null;
      created_by: string | null;
    }> = await this.dataSource.query(
      `SELECT c.id AS id,
              c."motifEtPlaintes" AS motif,
              c."hypotheseDiagnostique" AS diagnostic,
              c."priseEnCharge" AS management,
              c."userId" AS user_id,
              c."createdByMembershipId" AS created_by
         FROM "consultation" c
         JOIN "patient" p ON p.id = c."patientId"
        WHERE ${base.sql}
        ORDER BY c."createdAt" DESC
        LIMIT $${base.params.length + 1}`,
      [...base.params, limit],
    );

    const docs = new Map<number, TextDoc>();
    let decryptionFailures = 0;

    for (const row of rows) {
      const context: DecryptContext = {
        tenantId: row.user_id === null ? null : Number(row.user_id),
        subjectId: Number(row.id),
        createdByMembershipId: row.created_by ?? null,
      };

      const motif = this.decrypt(row.motif, context);
      const diagnostic = this.decrypt(row.diagnostic, context);
      const management = this.decrypt(row.management, context);
      decryptionFailures +=
        (motif.failed ? 1 : 0) +
        (diagnostic.failed ? 1 : 0) +
        (management.failed ? 1 : 0);

      const raw = {
        motif: motif.text,
        diagnostic: diagnostic.text,
        management: management.text,
      };
      docs.set(Number(row.id), {
        id: Number(row.id),
        raw,
        norm: {
          motif: this.normalise(raw.motif),
          diagnostic: this.normalise(raw.diagnostic),
          management: this.normalise(raw.management),
        },
      });
    }
    return { docs, decryptionFailures };
  }

  /**
   * Déchiffre une valeur PHI.
   *
   * L'AAD est portée par l'enveloppe elle-même : un premier essai sans contexte
   * suffit pour les enregistrements normaux. En cas d'échec (enveloppe écrite
   * avec un contexte plus riche), on retente avec le contexte complet. Si les
   * deux échouent, l'échec est **compté et remonté** — jamais converti en texte
   * vide silencieux.
   */
  private decrypt(
    value: unknown,
    context: DecryptContext,
  ): { text: string; failed: boolean } {
    if (value === null || value === undefined) {
      return { text: '', failed: false };
    }
    if (typeof value !== 'string') {
      return {
        text: typeof value === 'object' ? JSON.stringify(value) : String(value),
        failed: false,
      };
    }
    if (!this.encryption || !this.encryption.isEncrypted(value)) {
      return { text: value, failed: false };
    }

    const attempts: Array<Record<string, unknown>> = [
      {},
      {
        tenantId: context.tenantId ?? undefined,
        entityName: 'Consultation',
        purpose: 'consultation-phi',
        subjectId: context.subjectId,
        additionalAuthenticatedData: context.createdByMembershipId
          ? { createdByMembershipId: context.createdByMembershipId }
          : undefined,
      },
    ];

    for (const attempt of attempts) {
      try {
        const plain = this.encryption.decryptFromStorage(value, attempt as never);
        if (plain === null || plain === undefined) {
          return { text: '', failed: false };
        }
        return {
          text: typeof plain === 'string' ? plain : JSON.stringify(plain),
          failed: false,
        };
      } catch {
        // On tente l'essai suivant ; l'échec n'est journalisé qu'en dernier recours.
      }
    }

    this.logger.warn(
      `Champ chiffré non déchiffrable (consultation #${context.subjectId}) : clé de chiffrement ou contexte incompatible.`,
    );
    return { text: '', failed: true };
  }

  private normalise(value: string): string {
    return normaliserTexteRecherche(value);
  }

  private hasTextCriteria(dto: MedicalSearchDto): boolean {
    return Boolean(
      (dto.text && dto.text.trim()) ||
        (dto.complaints && dto.complaints.length > 0) ||
        (dto.diagnoses && dto.diagnoses.length > 0) ||
        (dto.management && dto.management.length > 0),
    );
  }

  private filterByText(docs: Map<number, TextDoc>, dto: MedicalSearchDto): number[] {
    const groups: Array<{ terms: string[]; fields: TextField[] }> = [];

    const push = (values: string[] | undefined, fields: TextField[]) => {
      if (!values || values.length === 0) {
        return;
      }
      const terms = values
        .map((value) => normaliserTexteRecherche(value))
        .filter(Boolean);
      if (terms.length > 0) {
        groups.push({ terms, fields });
      }
    };

    push(dto.complaints, ['motif']);
    push(dto.diagnoses, ['diagnostic']);
    push(dto.management, ['management']);
    push(dto.text ? [dto.text] : undefined, ['motif', 'diagnostic', 'management']);

    if (groups.length === 0) {
      return Array.from(docs.keys());
    }

    const requireAll = (dto.matchMode ?? SearchMatchMode.ALL) === SearchMatchMode.ALL;
    const matched: number[] = [];

    for (const doc of docs.values()) {
      const results = groups.map((group) =>
        group.terms.some((term) =>
          group.fields.some((field) => String(doc.norm[field] ?? '').includes(term)),
        ),
      );
      if (requireAll ? results.every(Boolean) : results.some(Boolean)) {
        matched.push(doc.id);
      }
    }

    return matched;
  }

  private restrictDocs(
    docs: Map<number, TextDoc>,
    matchedIds: number[] | null,
  ): TextDoc[] {
    if (!matchedIds) {
      return Array.from(docs.values());
    }
    const allowed = new Set(matchedIds);
    return Array.from(docs.values()).filter((doc) => allowed.has(doc.id));
  }

  // ---------------------------------------------------------------------------
  // Agrégats
  // ---------------------------------------------------------------------------

  private async countConsultations(where: AggregateWhere): Promise<number> {
    const rows: Array<{ count: number }> = await this.dataSource.query(
      `SELECT COUNT(*)::int AS count
         FROM "consultation" c
         JOIN "patient" p ON p.id = c."patientId"
        WHERE ${where.sql}`,
      where.params,
    );
    return Number(rows[0]?.count ?? 0);
  }

  private async totals(where: AggregateWhere): Promise<{
    consultations: number;
    patients: number;
  }> {
    const rows: Array<{ consultations: number; patients: number }> =
      await this.dataSource.query(
        `SELECT COUNT(*)::int AS consultations,
                COUNT(DISTINCT c."patientId")::int AS patients
           FROM "consultation" c
           JOIN "patient" p ON p.id = c."patientId"
          WHERE ${where.sql}`,
        where.params,
      );
    return {
      consultations: Number(rows[0]?.consultations ?? 0),
      patients: Number(rows[0]?.patients ?? 0),
    };
  }

  private async countPatientsByWhere(where: AggregateWhere): Promise<number> {
    return (await this.totals(where)).patients;
  }

  private async countPatientsByIds(tenantId: number, ids: number[]): Promise<number> {
    const rows: Array<{ count: number }> = await this.dataSource.query(
      `SELECT COUNT(DISTINCT c."patientId")::int AS count
         FROM "consultation" c
        WHERE c."userId" = $1 AND c.id = ANY($2::int[])`,
      [tenantId, ids],
    );
    return Number(rows[0]?.count ?? 0);
  }

  private async genderDistribution(
    where: AggregateWhere,
  ): Promise<Array<{ key: string | null; label: string | null; count: number }>> {
    const rows: Array<{ key: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT p.gender AS key, COUNT(*)::int AS count
           FROM "consultation" c
           JOIN "patient" p ON p.id = c."patientId"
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
    where: AggregateWhere,
  ): Promise<Array<{ key: string | null; label: string | null; count: number }>> {
    const ageExpr = `date_part('year', age(c."createdAt", p."dateOfBirth"))`;
    const rows: Array<{ key: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT ${this.ageBandExpression(ageExpr)} AS key, COUNT(*)::int AS count
           FROM "consultation" c
           JOIN "patient" p ON p.id = c."patientId"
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

  private async medicationTop(
    tenantId: number,
    where: AggregateWhere,
    limit: number,
  ): Promise<Array<{ key: string; label: string; count: number }>> {
    const params = [...where.params];
    const tenantParam = params.push(tenantId);
    const limitParam = params.push(limit);

    const rows: Array<{ label: string | null; count: number }> =
      await this.dataSource.query(
        `SELECT COALESCE(r.dci, r.nom) AS label, COUNT(*)::int AS count
           FROM "analytics"."v_prescription_line" r
          WHERE r."encounter_type" = 'CONSULTATION'
            AND r."encounter_id" IN (
              SELECT c.id FROM "consultation" c
                JOIN "patient" p ON p.id = c."patientId"
               WHERE ${where.sql}
            )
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

  private async encryptedPrescriptionCount(
    tenantId: number,
    where: AggregateWhere,
  ): Promise<number> {
    const params = [...where.params];
    const tenantParam = params.push(tenantId);

    const rows: Array<{ count: number }> = await this.dataSource.query(
      `SELECT COUNT(*)::int AS count
         FROM "analytics"."v_encrypted_payload" e
        WHERE e."source" = 'ORDONNANCE'
          AND e."patient_id" IN (
            SELECT c."patientId" FROM "consultation" c
              JOIN "patient" p ON p.id = c."patientId"
             WHERE ${where.sql}
          )
          AND e."tenant_id" = $${tenantParam}`,
      params,
    );
    return Number(rows[0]?.count ?? 0);
  }

  /** Compte les libellés libres (diagnostics, plaintes, prises en charge). */
  private freeTextTop(
    docs: TextDoc[],
    field: TextField,
    limit: number,
    minCellSize: number,
  ): SearchFacetRow[] {
    const counts = new Map<string, { label: string; count: number }>();

    for (const doc of docs) {
      const raw = doc.raw[field];
      if (!raw) {
        continue;
      }
      for (const term of decouperTermesCliniques(raw)) {
        const key = normaliserTexteRecherche(term);
        if (!key) {
          continue;
        }
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, { label: term, count: 1 });
        }
      }
    }

    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
      .map((entry) => ({
        key: entry.label,
        label: entry.label,
        count: entry.count >= minCellSize ? entry.count : null,
        suppressed: entry.count < minCellSize,
      }));
  }

  private applyConfidentiality(
    rows: Array<{ key: string | null; label: string | null; count: number }>,
    minCellSize: number,
    hideLabel = false,
  ): SearchFacetRow[] {
    return rows.map((row) => {
      const suppressed = row.count < minCellSize;
      return {
        key: suppressed && hideLabel ? null : row.key,
        label: suppressed && hideLabel ? null : row.label,
        count: suppressed ? null : row.count,
        suppressed,
      };
    });
  }
}
