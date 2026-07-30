-- ============================================================
-- Migration v5.8.0 : Refonte module Soins infirmiers + Facturation
-- Date: 2026-07-30
-- Description:
--   1. NurseAction enrichi : contexte, consultationId, hospitalizationId, metadata
--   2. Facture : colonne acte_infirmier_id pour l'idempotence
-- ============================================================

-- ============================================================
-- 1. NURSE_ACTIONS : nouveaux champs
-- ============================================================

-- Ajout contexte
ALTER TABLE nurse_actions
  ADD COLUMN IF NOT EXISTS contexte VARCHAR(30) NOT NULL DEFAULT 'LIBRE';

-- Ajout FK consultation
ALTER TABLE nurse_actions
  ADD COLUMN IF NOT EXISTS consultation_id INTEGER;

-- Ajout FK hospitalisation
ALTER TABLE nurse_actions
  ADD COLUMN IF NOT EXISTS hospitalization_id INTEGER;

-- Ajout métadonnées JSONB
ALTER TABLE nurse_actions
  ADD COLUMN IF NOT EXISTS metadata JSONB;

-- Index pour les nouveaux champs
CREATE INDEX IF NOT EXISTS "IDX_NURSE_ACTION_CONTEXTE" ON nurse_actions(contexte);
CREATE INDEX IF NOT EXISTS "IDX_NURSE_ACTION_CONSULTATION" ON nurse_actions(consultation_id);
CREATE INDEX IF NOT EXISTS "IDX_NURSE_ACTION_HOSPITALIZATION" ON nurse_actions(hospitalization_id);

-- Contraintes FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'FK_nurse_actions_consultation'
  ) THEN
    ALTER TABLE nurse_actions
      ADD CONSTRAINT "FK_nurse_actions_consultation"
      FOREIGN KEY (consultation_id) REFERENCES consultation(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'FK_nurse_actions_hospitalization'
  ) THEN
    ALTER TABLE nurse_actions
      ADD CONSTRAINT "FK_nurse_actions_hospitalization"
      FOREIGN KEY (hospitalization_id) REFERENCES hospitalization(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================
-- 2. FACTURE : colonne acte_infirmier_id pour idempotence
-- ============================================================

ALTER TABLE facture
  ADD COLUMN IF NOT EXISTS acte_infirmier_id INTEGER;

CREATE INDEX IF NOT EXISTS "IDX_facture_acte_infirmier" ON facture(acte_infirmier_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'FK_facture_acte_infirmier'
  ) THEN
    ALTER TABLE facture
      ADD CONSTRAINT "FK_facture_acte_infirmier"
      FOREIGN KEY (acte_infirmier_id) REFERENCES nurse_actions(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================
-- Changelog
-- ============================================================
-- v5.8.0 : Création initiale des colonnes contexte, consultation/hospitalization FK,
--          metadata JSONB sur nurse_actions, acte_infirmier_id sur facture
