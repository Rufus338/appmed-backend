-- Migration v5.9.0 : Examens — support client externe
-- Ajout des colonnes pour les patients non enregistrés (même pattern que pharmacie/dispensation)

-- 1. Rendre patient_id nullable (les examens existants ont déjà une valeur)
ALTER TABLE examens ALTER COLUMN "patientId" DROP NOT NULL;

-- 2. Ajouter les colonnes client externe
ALTER TABLE examens ADD COLUMN IF NOT EXISTS "nom_client" VARCHAR(200) NULL;
ALTER TABLE examens ADD COLUMN IF NOT EXISTS "telephone_client" VARCHAR(30) NULL;
ALTER TABLE examens ADD COLUMN IF NOT EXISTS "est_prescription_externe" BOOLEAN DEFAULT FALSE;
ALTER TABLE examens ADD COLUMN IF NOT EXISTS "source_externe" VARCHAR(255) NULL;

-- 3. Index pour recherche par nom client
CREATE INDEX IF NOT EXISTS "IDX_examens_nom_client" ON examens ("nom_client");
