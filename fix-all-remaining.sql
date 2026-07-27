-- Colonnes encore manquantes après analyse des logs

-- tarif
ALTER TABLE tarif ADD COLUMN IF NOT EXISTS "dureeEstimee" integer;
ALTER TABLE tarif ADD COLUMN IF NOT EXISTS "serviceConcerne" varchar(100);

-- paiement (manque plusieurs colonnes référencées par l'entité)
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS compte_financier_id integer;
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS "typePaiement" varchar(50);
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS patient_id integer;
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS "montant_en_fc" decimal(12,2);
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS ligne_facture_id integer;
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS user_id integer;
ALTER TABLE paiement ADD COLUMN IF NOT EXISTS currency varchar(10) DEFAULT 'FC';
