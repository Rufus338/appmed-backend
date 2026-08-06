-- Migration : paiement pour clients externes (facture externe sans patient)
-- Rendu le 2026-08-05.
--   - paiement.patient_id devient NULLABLE (un client externe n'a pas de patient)
--   - la FK patient_id passe en ON DELETE SET NULL

ALTER TABLE paiement ALTER COLUMN patient_id DROP NOT NULL;

DO $$
DECLARE
  fk_name TEXT;
BEGIN
  SELECT conname INTO fk_name
  FROM pg_constraint
  WHERE conrelid = 'paiement'::regclass
    AND contype = 'f'
    AND confrelid = 'patient'::regclass
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE paiement DROP CONSTRAINT %I', fk_name);
    EXECUTE format(
      'ALTER TABLE paiement ADD CONSTRAINT %I FOREIGN KEY (patient_id) REFERENCES patient(id) ON DELETE SET NULL',
      fk_name
    );
  END IF;
END $$;
