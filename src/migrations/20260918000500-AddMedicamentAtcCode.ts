import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🏷️ Classification ATC des médicaments (crochet optionnel).
 *
 * Purement additif. Aucune transformation automatique : les colonnes restent
 * `nullable` et sont renseignées par validation humaine.
 * La vue `analytics.v_prescription_line` est remplacée pour exposer `atc_code`
 * (le contrat de colonnes ne change pas, seule la source devient réelle).
 */
export class AddMedicamentAtcCode20260918000500 implements MigrationInterface {
  name = 'AddMedicamentAtcCode20260918000500';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "medicament" ADD COLUMN IF NOT EXISTS "atcCode" character varying(10)`,
    );
    await queryRunner.query(
      `ALTER TABLE "medicament" ADD COLUMN IF NOT EXISTS "atcClass" character varying(50)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_analytics_medicament_atc" ON "medicament" ("atcCode") WHERE "atcCode" IS NOT NULL`,
    );

    // Remplace uniquement la colonne atc_code (NULL → m.atcCode) sans changer le contrat.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'analytics'
            AND table_name = 'v_prescription_line'
        ) THEN
          EXECUTE $view$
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
          $view$;
        END IF;
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_analytics_medicament_atc"`);
    await queryRunner.query(
      `ALTER TABLE "medicament" DROP COLUMN IF EXISTS "atcClass"`,
    );
    await queryRunner.query(
      `ALTER TABLE "medicament" DROP COLUMN IF EXISTS "atcCode"`,
    );
  }
}
