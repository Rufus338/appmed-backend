-- =============================================================
-- Migration v6.0 — Refonte Hospitalisation (NON DESTRUCTIVE)
-- Périmètre : hospitalisation / hospitalization_followup / facture / tarif
-- Aucune suppression de colonne. Aucune perte de données.
-- =============================================================

-- ─────────────────────────────────────────────
-- 1. TABLE hospitalization: nouvelles colonnes + mise à jour statut
-- ─────────────────────────────────────────────

-- 1a. Ajouter le type de chambre (nullable pour rétrocompat)
ALTER TABLE hospitalization
  ADD COLUMN IF NOT EXISTS "roomType" VARCHAR(20) NULL;

-- Remplir roomType depuis la colonne 'room' existante (approximation non destructive)
-- VIP si room contient VIP, sinon STANDARD
UPDATE hospitalization
SET "roomType" = CASE
  WHEN room ILIKE '%VIP%' THEN 'VIP'
  ELSE 'STANDARD'
END
WHERE "roomType" IS NULL;

-- 1b. Détails de transfert
ALTER TABLE hospitalization
  ADD COLUMN IF NOT EXISTS "transferDetails" TEXT NULL;

-- 1c. Date de mise en attente de sortie
ALTER TABLE hospitalization
  ADD COLUMN IF NOT EXISTS "pendingDischargeDate" TIMESTAMP NULL;

-- Remplir depuis dischargeDate si statut PENDING_DISCHARGE
UPDATE hospitalization
SET "pendingDischargeDate" = "dischargeDate"
WHERE status = 'PENDING_DISCHARGE' AND "pendingDischargeDate" IS NULL;

-- 1d. Mise à jour du statut (mapping non destructif : STABLE/CRITICAL → IN_TREATMENT)
-- Les statuts sont conservés tels quels — le mapping se fait au niveau applicatif.
-- Si vous souhaitez nettoyer les statuts legacy en base :
-- UPDATE hospitalization SET status = 'IN_TREATMENT' WHERE status IN ('STABLE', 'CRITICAL');

-- ─────────────────────────────────────────────
-- 2. TABLE hospitalization_followup: colonne SOAP
-- ─────────────────────────────────────────────

ALTER TABLE hospitalization_followup
  ADD COLUMN IF NOT EXISTS "soap" JSONB NULL;

-- v6.1: notes devient nullable (le SOAP est la source de vérité)
ALTER TABLE hospitalization_followup ALTER COLUMN notes DROP NOT NULL;

-- Migrer les constantes vitales legacy vers soap.objectif.signesVitaux
UPDATE hospitalization_followup
SET soap = jsonb_build_object(
  'objectif', jsonb_build_object(
    'etatGeneral', COALESCE("patientState", ''),
    'signesVitaux', jsonb_strip_nulls(jsonb_build_object(
      'tensionArterielle', CASE
        WHEN "bloodPressure" IS NOT NULL AND "bloodPressure" != ''
        THEN jsonb_build_object(
          'systolique', (string_to_array("bloodPressure", '/'))[1]::int,
          'diastolique', (string_to_array("bloodPressure", '/'))[2]::int
        )
        ELSE NULL
      END,
      'frequenceCardiaque', CASE WHEN "heartRate" IS NOT NULL THEN jsonb_build_object('valeur', "heartRate") ELSE NULL END,
      'frequenceRespiratoire', CASE WHEN "respiratoryRate" IS NOT NULL THEN jsonb_build_object('valeur', "respiratoryRate") ELSE NULL END,
      'temperature', CASE WHEN temperature IS NOT NULL THEN jsonb_build_object('valeur', temperature) ELSE NULL END,
      'saturationOxygene', CASE WHEN "oxygenSaturation" IS NOT NULL THEN jsonb_build_object('valeur', "oxygenSaturation") ELSE NULL END,
      'glycemie', CASE WHEN "glucoseLevel" IS NOT NULL THEN jsonb_build_object('valeur', "glucoseLevel") ELSE NULL END,
      'douleur', CASE WHEN "painLevel" IS NOT NULL THEN jsonb_build_object('score', "painLevel") ELSE NULL END
    ))
  ),
  'appreciation', jsonb_build_object(
    'commentaireClinique', COALESCE(notes, '')
  )
)
WHERE soap IS NULL;

-- ─────────────────────────────────────────────
-- 3. TABLE facture: followup_id + billing_anchor
-- ─────────────────────────────────────────────

-- Nettoyage: une colonne "billingAnchor" camelCase a pu être créée par erreur
-- (l'entité TypeORM attend billing_anchor en snake_case). On la renomme si présente.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='facture' AND column_name='billingAnchor') THEN
    ALTER TABLE facture RENAME COLUMN "billingAnchor" TO "billing_anchor";
  END IF;
END $$;

ALTER TABLE facture
  ADD COLUMN IF NOT EXISTS "followup_id" INT NULL;

ALTER TABLE facture
  ADD COLUMN IF NOT EXISTS "billing_anchor" VARCHAR(50) NULL;

-- Remplir billing_anchor pour les factures d'admission existantes
UPDATE facture
SET "billing_anchor" = 'ADMISSION'
WHERE "hospitalization_id" IS NOT NULL
  AND type = 'HOSPITALISATION'
  AND "billing_anchor" IS NULL
  AND "followup_id" IS NULL;

-- Ajouter une FK pour followup_id (soft — pas de CASCADE pour éviter les suppressions accidentelles)
-- ALTER TABLE facture
--   ADD CONSTRAINT FK_facture_followup
--   FOREIGN KEY ("followup_id") REFERENCES hospitalization_followup(id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────
-- 4. Contrainte NOT NULL sur roomType après migration
-- ─────────────────────────────────────────────

-- Une fois les données migrées, on peut rendre roomType NOT NULL
-- ALTER TABLE hospitalization ALTER COLUMN "roomType" SET NOT NULL;
-- ALTER TABLE hospitalization ALTER COLUMN "roomType" SET DEFAULT 'STANDARD';

-- ─────────────────────────────────────────────
-- 5. Index pour performance
-- ─────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS IDX_HOSPITALIZATION_ROOM_TYPE ON hospitalization ("roomType");
CREATE INDEX IF NOT EXISTS IDX_FACTURE_FOLLOWUP_ID ON facture ("followup_id");
CREATE INDEX IF NOT EXISTS IDX_FACTURE_BILLING_ANCHOR ON facture ("billing_anchor");
