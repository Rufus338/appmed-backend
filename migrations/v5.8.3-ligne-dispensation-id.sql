ALTER TABLE ligne_facture ADD COLUMN IF NOT EXISTS ligne_dispensation_id INTEGER;
CREATE INDEX IF NOT EXISTS "IDX_lf_ligne_disp" ON ligne_facture(ligne_dispensation_id);
