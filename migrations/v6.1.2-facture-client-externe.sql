-- Migration : facture pour clients externes (dispensation externe)
-- Rendu le 2026-08-05.
-- Permet de facturer une dispensation externe (sans dossier patient) :
--   - patient_id devient NULLABLE (un client externe n'a pas de patient)
--   - ajout de la colonne nom_client pour tracer le client externe

-- 1. Supprimer la contrainte NOT NULL sur patient_id
ALTER TABLE facture ALTER COLUMN patient_id DROP NOT NULL;

-- 2. La FK patient_id doit passer en ON DELETE SET NULL (au lieu de RESTRICT)
--    pour ne pas bloquer la suppression d'un patient lié à une facture externe.
--    On ne change que si elle existe (le nom de contrainte peut varier).
DO $$
DECLARE
  fk_name TEXT;
BEGIN
  SELECT conname INTO fk_name
  FROM pg_constraint
  WHERE conrelid = 'facture'::regclass
    AND contype = 'f'
    AND confrelid = 'patient'::regclass
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE facture DROP CONSTRAINT %I', fk_name);
    EXECUTE format(
      'ALTER TABLE facture ADD CONSTRAINT %I FOREIGN KEY (patient_id) REFERENCES patient(id) ON DELETE SET NULL',
      fk_name
    );
  END IF;
END $$;

-- 3. Colonne nom_client (client externe sans dossier patient)
ALTER TABLE facture ADD COLUMN IF NOT EXISTS nom_client VARCHAR(200);

-- 4. Index pour retrouver les factures par nom de client externe
CREATE INDEX IF NOT EXISTS IDX_facture_nom_client ON facture(nom_client);
