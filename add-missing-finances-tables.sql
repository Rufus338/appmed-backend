-- ============================================
-- Script SQL ciblé : Création des colonnes et tables manquantes
-- Module Finances & Facturation - Mediqora
-- Exécution : psql -h <host> -U <user> -d neondb -f add-missing-finances-tables.sql
-- ============================================

BEGIN;

-- ============================================
-- 1. COLONNES MANQUANTES (tables existantes)
-- ============================================

-- 1a. facture : colonne compte_financier_id
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='facture' AND column_name='compte_financier_id') THEN
    ALTER TABLE facture ADD COLUMN compte_financier_id integer;
  END IF;
END $$;

-- 1b. tarif : colonne categorie
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='tarif' AND column_name='categorie') THEN
    ALTER TABLE tarif ADD COLUMN categorie varchar(30);
  END IF;
END $$;

-- 1c. tarif : colonnes dateDebut, dateFin (si absentes)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='tarif' AND column_name='dateDebut') THEN
    ALTER TABLE tarif ADD COLUMN "dateDebut" date;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='tarif' AND column_name='dateFin') THEN
    ALTER TABLE tarif ADD COLUMN "dateFin" date;
  END IF;
END $$;

-- 1d. assurance : colonne type (TypeAssurance enum → varchar)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='assurance' AND column_name='type') THEN
    ALTER TABLE assurance ADD COLUMN type varchar(30) DEFAULT 'PRIVEE';
  END IF;
END $$;

-- 1e. assurance : colonnes plafondAnnuel, plafondParActe, franchise, dateDebut, dateFin
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='assurance' AND column_name='plafondAnnuel') THEN
    ALTER TABLE assurance ADD COLUMN "plafondAnnuel" decimal(14,2);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='assurance' AND column_name='plafondParActe') THEN
    ALTER TABLE assurance ADD COLUMN "plafondParActe" decimal(14,2);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='assurance' AND column_name='franchise') THEN
    ALTER TABLE assurance ADD COLUMN franchise decimal(14,2) DEFAULT 0;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='assurance' AND column_name='dateDebut') THEN
    ALTER TABLE assurance ADD COLUMN "dateDebut" date;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
    WHERE table_name='assurance' AND column_name='dateFin') THEN
    ALTER TABLE assurance ADD COLUMN "dateFin" date;
  END IF;
END $$;

-- ============================================
-- 2. NOUVELLES TABLES
-- ============================================

-- 2a. compte_financier
CREATE TABLE IF NOT EXISTS compte_financier (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  patient_id integer NOT NULL REFERENCES patient(id) ON DELETE RESTRICT,
  statut varchar(30) DEFAULT 'ACTIF',
  "totalFacture" decimal(14,2) DEFAULT 0,
  "totalPaye" decimal(14,2) DEFAULT 0,
  "totalDu" decimal(14,2) DEFAULT 0,
  "totalAssurance" decimal(14,2) DEFAULT 0,
  "totalRemise" decimal(14,2) DEFAULT 0,
  "totalAvance" decimal(14,2) DEFAULT 0,
  "totalRembourse" decimal(14,2) DEFAULT 0,
  "totalCaution" decimal(14,2) DEFAULT 0,
  "soldeCautionDisponible" decimal(14,2) DEFAULT 0,
  notes text,
  "createdAt" timestamptz DEFAULT now(),
  "updatedAt" timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "IDX_cf_user" ON compte_financier(user_id);
CREATE INDEX IF NOT EXISTS "IDX_cf_patient" ON compte_financier(patient_id);
CREATE INDEX IF NOT EXISTS "IDX_cf_statut" ON compte_financier(statut);

-- Maintenant que compte_financier existe, ajouter la FK sur facture
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
    WHERE constraint_name='FK_facture_compte_financier') THEN
    ALTER TABLE facture ADD CONSTRAINT "FK_facture_compte_financier" 
      FOREIGN KEY (compte_financier_id) REFERENCES compte_financier(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 2b. caution
CREATE TABLE IF NOT EXISTS caution (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  patient_id integer NOT NULL REFERENCES patient(id) ON DELETE RESTRICT,
  hospitalization_id integer,
  "dateCaution" date NOT NULL,
  montant decimal(12,2) NOT NULL CHECK (montant > 0),
  "montantUtilise" decimal(12,2) DEFAULT 0,
  "montantRembourse" decimal(12,2) DEFAULT 0,
  "soldeDisponible" decimal(12,2) DEFAULT 0,
  statut varchar(30) DEFAULT 'ACTIVE',
  compte_financier_id integer REFERENCES compte_financier(id) ON DELETE SET NULL,
  motif text,
  notes text,
  encaisse_par_membership_id uuid,
  rembourse_par_membership_id uuid,
  "dateRemboursement" timestamptz,
  "createdAt" timestamptz DEFAULT now(),
  "updatedAt" timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "IDX_caution_user" ON caution(user_id);
CREATE INDEX IF NOT EXISTS "IDX_caution_patient" ON caution(patient_id);
CREATE INDEX IF NOT EXISTS "IDX_caution_hospitalization" ON caution(hospitalization_id);

-- 2c. mouvement_caution
CREATE TABLE IF NOT EXISTS mouvement_caution (
  id serial PRIMARY KEY,
  caution_id integer NOT NULL REFERENCES caution(id) ON DELETE CASCADE,
  type varchar(30) NOT NULL,
  montant decimal(12,2) NOT NULL,
  "soldeApres" decimal(12,2) NOT NULL,
  description text,
  facture_id integer,
  effectue_par_membership_id uuid,
  "dateMouvement" timestamptz DEFAULT now(),
  "createdAt" timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "IDX_mvt_caution" ON mouvement_caution(caution_id);

-- 2d. devis
CREATE TABLE IF NOT EXISTS devis (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  patient_id integer REFERENCES patient(id) ON DELETE SET NULL,
  "numeroDevis" varchar(50) NOT NULL,
  "dateDevis" date NOT NULL,
  "dateValidite" date,
  statut varchar(30) DEFAULT 'BROUILLON',
  "montantHT" decimal(12,2) DEFAULT 0,
  "montantTVA" decimal(12,2) DEFAULT 0,
  "montantTTC" decimal(12,2) DEFAULT 0,
  "montantRemise" decimal(12,2) DEFAULT 0,
  "montantNet" decimal(12,2) DEFAULT 0,
  currency varchar(10) DEFAULT 'FC',
  notes text,
  conditions text,
  cree_par_membership_id uuid,
  valide_par_membership_id uuid,
  "dateValidation" timestamptz,
  "factureId" integer,
  "createdAt" timestamptz DEFAULT now(),
  "updatedAt" timestamptz DEFAULT now(),
  CONSTRAINT "UQ_devis_numero" UNIQUE (user_id, "numeroDevis")
);
CREATE INDEX IF NOT EXISTS "IDX_devis_user" ON devis(user_id);
CREATE INDEX IF NOT EXISTS "IDX_devis_patient" ON devis(patient_id);
CREATE INDEX IF NOT EXISTS "IDX_devis_statut" ON devis(statut);

-- 2e. ligne_devis
CREATE TABLE IF NOT EXISTS ligne_devis (
  id serial PRIMARY KEY,
  devis_id integer NOT NULL REFERENCES devis(id) ON DELETE CASCADE,
  type varchar(30) NOT NULL,
  code varchar(50),
  libelle varchar(200) NOT NULL,
  description text,
  quantite integer DEFAULT 1,
  "prixUnitaire" decimal(12,2) NOT NULL,
  "tauxTVA" decimal(5,2) DEFAULT 0,
  "montantHT" decimal(12,2) DEFAULT 0,
  "montantTVA" decimal(12,2) DEFAULT 0,
  "montantTTC" decimal(12,2) DEFAULT 0,
  "dureeEstimee" integer
);
CREATE INDEX IF NOT EXISTS "IDX_ld_devis" ON ligne_devis(devis_id);

-- 2f. package_medical
CREATE TABLE IF NOT EXISTS package_medical (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  code varchar(50) NOT NULL,
  libelle varchar(200) NOT NULL,
  description text,
  categorie varchar(50),
  "prixForfaitaire" decimal(12,2) DEFAULT 0,
  "isActive" boolean DEFAULT true,
  notes text,
  "createdAt" timestamptz DEFAULT now(),
  "updatedAt" timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "IDX_pkg_user" ON package_medical(user_id);

-- 2g. package_medical_ligne
CREATE TABLE IF NOT EXISTS package_medical_ligne (
  id serial PRIMARY KEY,
  package_id integer NOT NULL REFERENCES package_medical(id) ON DELETE CASCADE,
  type varchar(30) NOT NULL,
  code varchar(50),
  libelle varchar(200) NOT NULL,
  quantite integer DEFAULT 1,
  "prixUnitaire" decimal(12,2) NOT NULL,
  tarif_id integer,
  "dureeEstimee" integer
);
CREATE INDEX IF NOT EXISTS "IDX_pkg_ligne_pkg" ON package_medical_ligne(package_id);

COMMIT;
