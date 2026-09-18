import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🛡️ Robustesse JSON des vues analytiques + transparence sur les charges chiffrées.
 *
 * Problème corrigé : `jsonb_array_elements()` / `jsonb_each()` lèvent
 * `22023 cannot extract elements from a scalar` dès qu'une valeur n'est pas un
 * tableau/objet. Or les charges utiles PHI sont **chiffrées** au niveau champ
 * (`"mediqora:enc:v2:…"`) et stockées comme chaînes : elles sont opaques en SQL.
 *
 * Conséquences assumées et désormais explicites :
 * - les vues ne plantent plus (elles produisent 0 ligne pour ces enregistrements) ;
 * - `analytics.v_encrypted_payload` liste les enregistrements exclus, pour que
 *   l'API puisse signaler une sous-estimation au lieu de la masquer.
 *
 * Purement correctif : aucune donnée OLTP n'est modifiée, seules des fonctions
 * et des vues sont (re)créées.
 */
export class FixAnalyticsViewsJsonSafety20260918001200
  implements MigrationInterface
{
  name = 'FixAnalyticsViewsJsonSafety20260918001200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "analytics"`);

    // ---------- Helpers tolérants ----------
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "analytics"."safe_jsonb_array"(input text)
      RETURNS jsonb
      LANGUAGE plpgsql
      IMMUTABLE
      AS $$
      DECLARE
        trimmed text := btrim(coalesce(input, ''));
        parsed jsonb;
      BEGIN
        IF trimmed = '' OR left(trimmed, 1) NOT IN ('[', '{') THEN
          RETURN '[]'::jsonb;
        END IF;
        BEGIN
          parsed := trimmed::jsonb;
        EXCEPTION WHEN others THEN
          RETURN '[]'::jsonb;
        END;
        IF jsonb_typeof(parsed) = 'array' THEN
          RETURN parsed;
        END IF;
        RETURN '[]'::jsonb;
      END;
      $$;
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "analytics"."safe_jsonb_object"(input text)
      RETURNS jsonb
      LANGUAGE plpgsql
      IMMUTABLE
      AS $$
      DECLARE
        trimmed text := btrim(coalesce(input, ''));
        parsed jsonb;
      BEGIN
        IF trimmed = '' OR left(trimmed, 1) NOT IN ('[', '{') THEN
          RETURN '{}'::jsonb;
        END IF;
        BEGIN
          parsed := trimmed::jsonb;
        EXCEPTION WHEN others THEN
          RETURN '{}'::jsonb;
        END;
        IF jsonb_typeof(parsed) = 'object' THEN
          RETURN parsed;
        END IF;
        RETURN '{}'::jsonb;
      END;
      $$;
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "analytics"."is_encrypted_payload"(input text)
      RETURNS boolean
      LANGUAGE sql
      IMMUTABLE
      AS $$
        SELECT btrim(coalesce(input, '')) ~ '^"?mediqora:enc:'
      $$;
    `);

    // ---------- v_prescription_line (lignes d'ordonnance déchiffrables) ----------
    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_prescription_line" AS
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
        m."atcCode" AS atc_code,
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
        "analytics"."safe_jsonb_array"(o."medicaments")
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
        m."atcCode" AS atc_code,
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

    // ---------- v_exam_result (paramètres déchiffrables) ----------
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
        "analytics"."safe_jsonb_array"(e."resultatsStructures")
      ) WITH ORDINALITY AS rs(item, ord) ON TRUE
      LEFT JOIN LATERAL jsonb_array_elements(
        "analytics"."safe_jsonb_array"(rs.item->>'parametresResultats')
      ) WITH ORDINALITY AS p(item, ordinality) ON TRUE
      WHERE e."userId" IS NOT NULL
    `);

    // ---------- v_vital_sign (signes vitaux non chiffrés) ----------
    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_vital_sign" AS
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
        "analytics"."safe_jsonb_object"(c."signesVitaux"::text)
      ) AS kv(key, value)
      WHERE c."userId" IS NOT NULL
    `);

    // ---------- Transparence : enregistrements chiffrés donc exclus ----------
    await queryRunner.query(`
      CREATE OR REPLACE VIEW "analytics"."v_encrypted_payload" AS
      SELECT
        o."userId" AS tenant_id,
        'ORDONNANCE'::text AS source,
        o.id::text AS source_id,
        o."patientId" AS patient_id,
        o."createdAt" AS occurred_at,
        'medicaments'::text AS field
      FROM "ordonnance" o
      WHERE o."userId" IS NOT NULL
        AND "analytics"."is_encrypted_payload"(o."medicaments")

      UNION ALL

      SELECT
        e."userId",
        'EXAMEN'::text,
        e.id::text,
        e."patientId",
        e."datePrescription",
        'resultatsStructures'::text
      FROM "examens" e
      WHERE e."userId" IS NOT NULL
        AND "analytics"."is_encrypted_payload"(e."resultatsStructures")

      UNION ALL

      SELECT
        c."userId",
        'CONSULTATION'::text,
        c.id::text,
        c."patientId",
        c."createdAt",
        'signesVitaux'::text
      FROM "consultation" c
      WHERE c."userId" IS NOT NULL
        AND "analytics"."is_encrypted_payload"(c."signesVitaux"::text)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Les vues dépendent des helpers : on les supprime avant les fonctions,
    // sinon le DROP échoue. Les définitions précédentes (buguées sur les
    // charges chiffrées) sont restaurables en rejouant 00400 puis 00500.
    await queryRunner.query(
      `DROP VIEW IF EXISTS "analytics"."v_encrypted_payload"`,
    );
    await queryRunner.query(`DROP VIEW IF EXISTS "analytics"."v_vital_sign"`);
    await queryRunner.query(`DROP VIEW IF EXISTS "analytics"."v_exam_result"`);
    await queryRunner.query(
      `DROP VIEW IF EXISTS "analytics"."v_prescription_line"`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "analytics"."is_encrypted_payload"(text)`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "analytics"."safe_jsonb_object"(text)`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS "analytics"."safe_jsonb_array"(text)`,
    );
  }
}
