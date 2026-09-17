import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 📊 Couche de lecture analytique (schéma `analytics`).
 *
 * Vues **simples** (non matérialisées) créées dans la même base PostgreSQL.
 * Règle absolue : chaque vue expose `tenant_id` et filtre `userId IS NOT NULL`.
 *
 * ⚠️ Aucun moteur analytique ne doit joindre deux vues de faits entre elles
 * (risque de produit cartésien) : les croisements passent par `EXISTS`/CTE.
 *
 * Détail du schéma réel pris en compte :
 * - `ordonnance.medicaments`, `examens.resultatsStructures` sont `text` (simple-json)
 *   → cast `::jsonb` obligatoire ;
 * - `examens.hospitalisationId` (orthographe française) ;
 * - `dispensation` / `ligne_dispensation` utilisent des colonnes snake_case ;
 * - `nurse_observations` n'a pas de colonne tenant → jointure via `patient`.
 */
export class CreateAnalyticsSchemaAndViews20260918000400
  implements MigrationInterface
{
  name = 'CreateAnalyticsSchemaAndViews20260918000400';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "analytics"`);

    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_encounter" AS
      SELECT
        c."userId" AS tenant_id,
        c."patientId" AS patient_id,
        'CONSULTATION'::text AS encounter_type,
        c.id AS encounter_id,
        c."createdAt" AS occurred_at,
        NULL::timestamp AS ended_at,
        NULL::numeric AS los_days,
        c."departmentId" AS department_id,
        d."code" AS department_code,
        d."name" AS department_name,
        c."medecinMembershipId" AS practitioner_id,
        NULL::text AS origin_encounter_type,
        NULL::integer AS origin_encounter_id,
        c."motifEtPlaintes" AS motif,
        c.outcome::text AS outcome,
        NULL::character varying(50) AS discharge_type,
        c.status AS status,
        c."isValidated" AS is_validated,
        (date_part('year', age(c."createdAt", p."dateOfBirth")))::int AS age_at_encounter,
        CASE
          WHEN p."dateOfBirth" IS NULL THEN NULL
          WHEN date_part('year', age(c."createdAt", p."dateOfBirth")) < 5 THEN '0-4'
          WHEN date_part('year', age(c."createdAt", p."dateOfBirth")) < 15 THEN '5-14'
          WHEN date_part('year', age(c."createdAt", p."dateOfBirth")) < 25 THEN '15-24'
          WHEN date_part('year', age(c."createdAt", p."dateOfBirth")) < 45 THEN '25-44'
          WHEN date_part('year', age(c."createdAt", p."dateOfBirth")) < 65 THEN '45-64'
          WHEN date_part('year', age(c."createdAt", p."dateOfBirth")) < 80 THEN '65-79'
          ELSE '80+'
        END AS age_band,
        p.gender AS gender,
        p."bloodType"::text AS blood_type
      FROM "consultation" c
      LEFT JOIN "department" d ON d.id = c."departmentId"
      LEFT JOIN "patient" p ON p.id = c."patientId"
      WHERE c."userId" IS NOT NULL

      UNION ALL

      SELECT
        h."userId" AS tenant_id,
        h."patientId" AS patient_id,
        'HOSPITALIZATION'::text AS encounter_type,
        h.id AS encounter_id,
        h."admissionDate" AS occurred_at,
        h."dischargeDate" AS ended_at,
        CASE
          WHEN h."dischargeDate" IS NULL THEN NULL
          ELSE GREATEST(
            1,
            CEIL(EXTRACT(EPOCH FROM (h."dischargeDate" - h."admissionDate")) / 86400.0)
          )
        END AS los_days,
        h."departmentId" AS department_id,
        d."code" AS department_code,
        d."name" AS department_name,
        h."responsibleDoctorMembershipId" AS practitioner_id,
        CASE WHEN h."originConsultationId" IS NOT NULL THEN 'CONSULTATION'::text END AS origin_encounter_type,
        h."originConsultationId" AS origin_encounter_id,
        h."admissionReason" AS motif,
        NULL::text AS outcome,
        h."dischargeType" AS discharge_type,
        h.status AS status,
        TRUE AS is_validated,
        (date_part('year', age(h."admissionDate", p."dateOfBirth")))::int AS age_at_encounter,
        CASE
          WHEN p."dateOfBirth" IS NULL THEN NULL
          WHEN date_part('year', age(h."admissionDate", p."dateOfBirth")) < 5 THEN '0-4'
          WHEN date_part('year', age(h."admissionDate", p."dateOfBirth")) < 15 THEN '5-14'
          WHEN date_part('year', age(h."admissionDate", p."dateOfBirth")) < 25 THEN '15-24'
          WHEN date_part('year', age(h."admissionDate", p."dateOfBirth")) < 45 THEN '25-44'
          WHEN date_part('year', age(h."admissionDate", p."dateOfBirth")) < 65 THEN '45-64'
          WHEN date_part('year', age(h."admissionDate", p."dateOfBirth")) < 80 THEN '65-79'
          ELSE '80+'
        END AS age_band,
        p.gender AS gender,
        p."bloodType"::text AS blood_type
      FROM "hospitalization" h
      LEFT JOIN "department" d ON d.id = h."departmentId"
      LEFT JOIN "patient" p ON p.id = h."patientId"
      WHERE h."userId" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_diagnosis" AS
      SELECT
        cd.id AS diagnosis_id,
        cd."tenantId" AS tenant_id,
        cd."patientId" AS patient_id,
        cd."encounterType"::text AS encounter_type,
        cd."encounterId" AS encounter_id,
        cd."hospitalizationId" AS hospitalization_id,
        cd."diagnosedAt" AS diagnosed_at,
        cd."resolvedAt" AS resolved_at,
        cd."dictionaryId" AS dictionary_id,
        cd.label AS label,
        cd."normalizedKey" AS normalized_key,
        cd."cim10Code" AS cim10_code,
        dd."cim10Parent" AS cim10_parent,
        dd.categorie AS categorie,
        cd.role::text AS role,
        cd.certainty::text AS certainty,
        cd."clinicalStatus"::text AS clinical_status,
        cd."recordStatus"::text AS record_status,
        cd.criticality::text AS criticality,
        cd."mappingStatus"::text AS mapping_status,
        cd.confidence AS confidence,
        cd."sourceType"::text AS source_type,
        cd."departmentId" AS department_id,
        d."code" AS department_code,
        cd."practitionerMembershipId" AS practitioner_id,
        (date_part('year', age(cd."diagnosedAt", p."dateOfBirth")))::int AS age_at_diagnosis,
        CASE
          WHEN p."dateOfBirth" IS NULL THEN NULL
          WHEN date_part('year', age(cd."diagnosedAt", p."dateOfBirth")) < 5 THEN '0-4'
          WHEN date_part('year', age(cd."diagnosedAt", p."dateOfBirth")) < 15 THEN '5-14'
          WHEN date_part('year', age(cd."diagnosedAt", p."dateOfBirth")) < 25 THEN '15-24'
          WHEN date_part('year', age(cd."diagnosedAt", p."dateOfBirth")) < 45 THEN '25-44'
          WHEN date_part('year', age(cd."diagnosedAt", p."dateOfBirth")) < 65 THEN '45-64'
          WHEN date_part('year', age(cd."diagnosedAt", p."dateOfBirth")) < 80 THEN '65-79'
          ELSE '80+'
        END AS age_band,
        p.gender AS gender,
        (
          cd."recordStatus" = 'CURRENT'
          AND cd."mappingStatus" IN ('MANUAL_SELECTED', 'AUTO_EXACT', 'REVIEWED')
        ) AS is_statistically_usable
      FROM "clinical_diagnosis" cd
      LEFT JOIN "diagnosis_dictionary" dd ON dd.id = cd."dictionaryId"
      LEFT JOIN "department" d ON d.id = cd."departmentId"
      LEFT JOIN "patient" p ON p.id = cd."patientId"
      WHERE cd."deletedAt" IS NULL
        AND cd."tenantId" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_prescription_line" AS
      -- Lignes issues d'une ordonnance (source de vérité = JSON medicaments)
      SELECT
        o."userId" AS tenant_id,
        o."patientId" AS patient_id,
        o.id AS ordonnance_id,
        line.ordinality::int AS line_index,
        CASE
          WHEN o."consultationId" IS NOT NULL THEN 'CONSULTATION'
          WHEN o."hospitalizationId" IS NOT NULL THEN 'HOSPITALIZATION'
          WHEN o."hospitalizationFollowUpId" IS NOT NULL THEN 'HOSPITALIZATION_FOLLOWUP'
          ELSE 'PRESCRIPTION'
        END::text AS encounter_type,
        COALESCE(o."consultationId", o."hospitalizationId", o."hospitalizationFollowUpId") AS encounter_id,
        o."hospitalizationId" AS hospitalization_id,
        o."createdAt" AS prescribed_at,
        o."createdByMembershipId" AS prescriber_id,
        COALESCE(c."departmentId", h."departmentId") AS department_id,
        CASE
          WHEN (line.item->>'medicamentId') ~ '^[0-9]+$'
          THEN (line.item->>'medicamentId')::int
        END AS medicament_id,
        line.item->>'nom' AS nom,
        line.item->>'dci' AS dci,
        NULL::character varying(10) AS atc_code,
        line.item->>'forme' AS forme,
        line.item->>'dosage' AS dosage,
        CASE
          WHEN (line.item->>'quantite') ~ '^[0-9]+(\.[0-9]+)?$'
          THEN (line.item->>'quantite')::numeric
        END AS quantite_prescrite,
        COALESCE(del.quantite_delivree, 0)::numeric AS quantite_delivree,
        CASE
          WHEN COALESCE(del.quantite_delivree, 0) <= 0 THEN 'NON_DISPENSEE'
          WHEN (line.item->>'quantite') ~ '^[0-9]+(\.[0-9]+)?$'
            AND del.quantite_delivree >= (line.item->>'quantite')::numeric THEN 'COMPLETE'
          ELSE 'PARTIELLE'
        END::text AS dispensation_status,
        line.item->>'indication' AS indication_label,
        NULL::integer AS indication_diagnosis_id,
        'PRESCRIPTION'::text AS line_kind,
        m."prixVente" AS prix_unitaire,
        NULL::numeric AS prix_total
      FROM "ordonnance" o
      LEFT JOIN LATERAL jsonb_array_elements(
        COALESCE(NULLIF(o."medicaments", '')::jsonb, '[]'::jsonb)
      ) WITH ORDINALITY AS line(item, ordinality) ON TRUE
      LEFT JOIN "medicament" m
        ON m.id = CASE
          WHEN (line.item->>'medicamentId') ~ '^[0-9]+$'
          THEN (line.item->>'medicamentId')::int
        END
      LEFT JOIN "consultation" c ON c.id = o."consultationId"
      LEFT JOIN "hospitalization" h ON h.id = o."hospitalizationId"
      LEFT JOIN LATERAL (
        SELECT SUM(ld."quantiteDispensee")::numeric AS quantite_delivree
        FROM "ligne_dispensation" ld
        JOIN "dispensation" disp ON disp.id = ld."dispensation_id"
        WHERE disp."ordonnance_id" = o.id
          AND ld."medicament_id" = CASE
            WHEN (line.item->>'medicamentId') ~ '^[0-9]+$'
            THEN (line.item->>'medicamentId')::int
          END
      ) del ON TRUE
      WHERE o."userId" IS NOT NULL

      UNION ALL

      -- Dispensations directes (hors ordonnance)
      SELECT
        disp."user_id" AS tenant_id,
        disp."patient_id" AS patient_id,
        NULL::integer AS ordonnance_id,
        ld.id::int AS line_index,
        CASE
          WHEN disp."consultation_id" IS NOT NULL THEN 'CONSULTATION'
          WHEN disp."hospitalization_id" IS NOT NULL THEN 'HOSPITALIZATION'
          ELSE 'DIRECT'
        END::text AS encounter_type,
        COALESCE(disp."consultation_id", disp."hospitalization_id") AS encounter_id,
        disp."hospitalization_id" AS hospitalization_id,
        disp."dateDispensation"::timestamp AS prescribed_at,
        disp."prescripteur_membership_id" AS prescriber_id,
        COALESCE(c."departmentId", h."departmentId") AS department_id,
        ld."medicament_id" AS medicament_id,
        m."nom" AS nom,
        m."dci" AS dci,
        NULL::character varying(10) AS atc_code,
        m."forme" AS forme,
        NULL::text AS dosage,
        ld."quantitePrescrite"::numeric AS quantite_prescrite,
        ld."quantiteDispensee"::numeric AS quantite_delivree,
        'COMPLETE'::text AS dispensation_status,
        NULL::text AS indication_label,
        NULL::integer AS indication_diagnosis_id,
        'DIRECT'::text AS line_kind,
        ld."prixUnitaire" AS prix_unitaire,
        ld."prixTotal" AS prix_total
      FROM "ligne_dispensation" ld
      JOIN "dispensation" disp ON disp.id = ld."dispensation_id"
      LEFT JOIN "medicament" m ON m.id = ld."medicament_id"
      LEFT JOIN "consultation" c ON c.id = disp."consultation_id"
      LEFT JOIN "hospitalization" h ON h.id = disp."hospitalization_id"
      WHERE disp."ordonnance_id" IS NULL
        AND disp."user_id" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_exam" AS
      SELECT
        e.id AS exam_id,
        e."userId" AS tenant_id,
        e."patientId" AS patient_id,
        e."consultationId" AS consultation_id,
        e."hospitalisationId" AS hospitalization_id,
        e."hospitalizationFollowUpId" AS followup_id,
        e.type AS type,
        e.nature AS nature,
        e.code AS code,
        e.status AS status,
        e.priorite AS priorite,
        e."datePrescription" AS prescribed_at,
        e."datePrevue" AS scheduled_at,
        e."dateRealisation" AS performed_at,
        e."dateReceptionResultats" AS resulted_at,
        CASE
          WHEN e."dateReceptionResultats" IS NOT NULL THEN
            EXTRACT(EPOCH FROM (e."dateReceptionResultats" - e."datePrescription")) / 3600.0
          ELSE NULL
        END AS turnaround_hours,
        e."prescripteurMembershipId" AS prescriber_id,
        e."technicienMembershipId" AS technician_id,
        COALESCE(e."departmentId", c."departmentId", h."departmentId") AS department_id,
        d."code" AS department_code,
        e."indicationDiagnosisId" AS indication_diagnosis_id,
        e."isValidated" AS is_validated,
        (e."resultats" IS NOT NULL OR e."resultatsStructures" IS NOT NULL) AS has_result,
        e."loincCode" AS loinc_code
      FROM "examens" e
      LEFT JOIN "consultation" c ON c.id = e."consultationId"
      LEFT JOIN "hospitalization" h ON h.id = e."hospitalisationId"
      LEFT JOIN "department" d
        ON d.id = COALESCE(e."departmentId", c."departmentId", h."departmentId")
      WHERE e."userId" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_exam_result" AS
      SELECT
        e.id AS exam_id,
        e."userId" AS tenant_id,
        e."patientId" AS patient_id,
        e."dateReceptionResultats" AS resulted_at,
        rs.item->>'labo' AS labo,
        rs.item->>'methode' AS methode,
        p.item->>'nom' AS parameter_name,
        p.ordinality::int AS parameter_index,
        p.item->>'valeur' AS value_raw,
        CASE
          WHEN (p.item->>'valeur') ~ '^\s*-?[0-9]+([.,][0-9]+)?\s*$'
          THEN replace(p.item->>'valeur', ',', '.')::numeric
        END AS value_num,
        COALESCE(p.item->>'unite', p.item->>'unit') AS unit,
        p.item->>'valeurNormale' AS reference_range,
        (upper(COALESCE(p.item->>'statutBiologique', '')) NOT IN ('', 'NORMAL')) AS is_abnormal,
        CASE
          WHEN upper(COALESCE(p.item->>'statutBiologique', '')) LIKE 'ELEV%' THEN 'ELEVE'
          WHEN upper(COALESCE(p.item->>'statutBiologique', '')) LIKE 'DIMIN%' THEN 'DIMINUE'
          WHEN upper(COALESCE(p.item->>'statutBiologique', '')) LIKE 'FAIB%' THEN 'DIMINUE'
          WHEN upper(COALESCE(p.item->>'statutBiologique', '')) = 'NORMAL' THEN 'NORMAL'
          WHEN upper(COALESCE(p.item->>'statutBiologique', '')) LIKE 'CRIT%' THEN 'ELEVE'
          ELSE NULL
        END AS biologic_status,
        p.item->>'interpretation' AS interpretation
      FROM "examens" e
      LEFT JOIN LATERAL jsonb_array_elements(
        COALESCE(NULLIF(e."resultatsStructures", '')::jsonb, '[]'::jsonb)
      ) WITH ORDINALITY AS rs(item, ord) ON TRUE
      LEFT JOIN LATERAL jsonb_array_elements(
        COALESCE(rs.item->'parametresResultats', '[]'::jsonb)
      ) WITH ORDINALITY AS p(item, ordinality) ON TRUE
      WHERE e."userId" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_vital_sign" AS
      -- Observations infirmières (tenant dérivé du patient : pas de colonne tenant)
      SELECT
        p."userId" AS tenant_id,
        n."patient_id" AS patient_id,
        'NURSE_OBSERVATION'::text AS source,
        'NURSE_OBSERVATION'::text AS encounter_type,
        n.id AS encounter_id,
        n."dateTime" AS recorded_at,
        n."parametre" AS parameter_code,
        n."valeur" AS value_raw,
        CASE
          WHEN (n."valeur") ~ '^\s*-?[0-9]+([.,][0-9]+)?\s*$'
          THEN replace(n."valeur", ',', '.')::numeric
        END AS value_num,
        n."unite" AS unit,
        n."isAbnormal" AS is_abnormal,
        n."severity" AS severity
      FROM "nurse_observations" n
      JOIN "patient" p ON p.id = n."patient_id"
      WHERE p."userId" IS NOT NULL

      UNION ALL

      -- Signes vitaux structurés de consultation (JSON)
      SELECT
        c."userId" AS tenant_id,
        c."patientId" AS patient_id,
        'CONSULTATION_JSON'::text AS source,
        'CONSULTATION'::text AS encounter_type,
        c.id AS encounter_id,
        c."createdAt" AS recorded_at,
        kv.key AS parameter_code,
        kv.value #>> '{}' AS value_raw,
        CASE
          WHEN (kv.value #>> '{}') ~ '^\s*-?[0-9]+([.,][0-9]+)?\s*$'
          THEN replace(kv.value #>> '{}', ',', '.')::numeric
        END AS value_num,
        NULL::character varying(20) AS unit,
        NULL::boolean AS is_abnormal,
        NULL::character varying(20) AS severity
      FROM "consultation" c
      CROSS JOIN LATERAL jsonb_each(
        COALESCE((c."signesVitaux")::jsonb, '{}'::jsonb)
      ) AS kv(key, value)
      WHERE c."userId" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const view of [
      'v_vital_sign',
      'v_exam_result',
      'v_exam',
      'v_prescription_line',
      'v_diagnosis',
      'v_encounter',
    ]) {
      await queryRunner.query(`DROP VIEW IF EXISTS "analytics"."${view}"`);
    }
    try {
      await queryRunner.query(`DROP SCHEMA IF EXISTS "analytics"`);
    } catch {
      // Le schéma contient d'autres objets : on le laisse intact.
    }
  }
}
