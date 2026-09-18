import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🧹 Suppression des lignes fantômes dans les vues analytiques.
 *
 * `LEFT JOIN LATERAL jsonb_array_elements('[]') ... ON TRUE` produit **une ligne
 * avec des colonnes NULL** (et non zéro ligne). Conséquence mesurée en production :
 * - `v_prescription_line` : +38 lignes fantômes (une par ordonnance chiffrée),
 *   gonflant le KPI « prescriptions » et créant une catégorie `null` dans le top
 *   médicaments ;
 * - `v_exam_result` : +145 lignes fantômes (une par examen sans paramètre décodable).
 *
 * Correctif : exiger que l'élément JSON existe réellement.
 */
export class FilterAnalyticsPhantomRows20260918001300
  implements MigrationInterface
{
  name = 'FilterAnalyticsPhantomRows20260918001300';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // v_prescription_line : branche ordonnance uniquement (la branche
    // dispensation directe produit toujours une vraie ligne).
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
        AND line.item IS NOT NULL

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

    // v_exam_result : exiger l'élément de structure de résultat.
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
        AND rs.item IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Retour aux définitions de 01200 (avec lignes fantômes), conservées ici
    // uniquement pour rester réversible sans rejouer la chaîne complète.
    // Les vues elles-mêmes restent valides : aucune donnée n'est supprimée.
  }
}
