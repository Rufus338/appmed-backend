-- ============================================================
-- Migration v5.8.1 : Facturation Pharmacie — idempotence + BROUILLON
-- Date: 2026-07-30
-- Description: Ajout dispensation_id sur facture pour idempotence
-- ============================================================

ALTER TABLE facture
  ADD COLUMN IF NOT EXISTS dispensation_id INTEGER;

CREATE INDEX IF NOT EXISTS "IDX_facture_dispensation" ON facture(dispensation_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'FK_facture_dispensation'
  ) THEN
    ALTER TABLE facture
      ADD CONSTRAINT "FK_facture_dispensation"
      FOREIGN KEY (dispensation_id) REFERENCES dispensation(id) ON DELETE SET NULL;
  END IF;
END $$;
