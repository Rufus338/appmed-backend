-- Migration v6.2.0 : Module "Bloc & Interventions"
-- =================================================
-- 1. Création du catalogue des actes médico-chirurgicaux (catalogue_acte)
-- 2. Ajout des colonnes cycle/catalogue + obstétrique/néonatologie sur acte_chirurgical
--
-- Note : les colonnes de acte_chirurgical suivent le format camelCase existant
-- de la table (existant en base : "dateOperation", "typeIntervention"...).

-- ============ 1. TABLE catalogue_acte ============
CREATE TABLE IF NOT EXISTS catalogue_acte (
  id SERIAL PRIMARY KEY,
  code VARCHAR(100) UNIQUE NOT NULL,
  nom VARCHAR(255) NOT NULL,
  categorie VARCHAR(50) DEFAULT 'CHIRURGIE' NOT NULL,
  type VARCHAR(50) DEFAULT 'ACTE_CHIRURGICAL' NOT NULL,
  prix DECIMAL(10,2) DEFAULT 0 NOT NULL,
  dureeEstimee INTEGER,
  preparation TEXT,
  typeAnesthesie VARCHAR(100),
  notes TEXT,
  blocOperatoire BOOLEAN DEFAULT true NOT NULL,
  disponible BOOLEAN DEFAULT true NOT NULL,
  isActive BOOLEAN DEFAULT true NOT NULL,
  "userId" INTEGER,
  "createdAt" TIMESTAMP DEFAULT now() NOT NULL,
  "updatedAt" TIMESTAMP DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS IDX_catalogue_acte_categorie ON catalogue_acte (categorie);
CREATE INDEX IF NOT EXISTS IDX_catalogue_acte_type ON catalogue_acte (type);
CREATE INDEX IF NOT EXISTS IDX_catalogue_acte_user ON catalogue_acte ("userId");

-- ============ 2. Colonnes acte_chirurgical : CYCLE & CATALOGUE ============
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS categorie VARCHAR(50) DEFAULT 'CHIRURGIE' NOT NULL;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS statut VARCHAR(50) DEFAULT 'PROGRAMME' NOT NULL;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "codeActe" VARCHAR(100);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "nomActe" VARCHAR(255);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "salleBloc" VARCHAR(100);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS preparation TEXT;

-- ============ 3. Colonnes acte_chirurgical : OBSTÉTRIQUE / NÉONATOLOGIE ============
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS apgar1 INTEGER;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS apgar5 INTEGER;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS apgar10 INTEGER;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "modeAccouchement" VARCHAR(50);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS delivrance VARCHAR(100);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "poidsNaissance" DECIMAL(10,2);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "tailleNaissance" DECIMAL(10,2);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "perimetreCranien" DECIMAL(10,2);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "sexeNouveauNe" VARCHAR(20);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "lieuNaissance" VARCHAR(100);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "heureNaissance" TIMESTAMP;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS accoucheur VARCHAR(255);
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "actesPosesSalle" TEXT;
ALTER TABLE acte_chirurgical ADD COLUMN IF NOT EXISTS "suitesPostOp" TEXT;

-- ============ 4. Seed initial du catalogue (actes par défaut, globaux userId = NULL) ============
INSERT INTO catalogue_acte (code, nom, categorie, type, prix, dureeEstimee, preparation, typeAnesthesie, blocOperatoire)
VALUES
  -- CHIRURGIE
  ('APPENDICECTOMIE', 'Appendicectomie', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 250000, 60, 'Bilan pré-op, jeûne 8h', 'Générale', true),
  ('HERNIE_INGUINALE', 'Cure de hernie inguinale', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 300000, 90, 'Bilan pré-op, jeûne 8h', 'Générale', true),
  ('HERNIE_OMBILICALE', 'Cure de hernie ombilicale', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 220000, 60, 'Bilan pré-op, jeûne 8h', 'Générale', true),
  ('CHOLECYSTECTOMIE', 'Cholécystectomie', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 450000, 120, 'Bilan pré-op complet, jeûne 8h', 'Générale', true),
  ('LAPAROTOMIE', 'Laparotomie exploratrice', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 400000, 120, 'Bilan pré-op complet', 'Générale', true),
  ('HEMORROIDECTOMIE', 'Hémorroïdectomie', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 180000, 45, 'Préparation colique', 'Rachianesthésie', true),
  ('EXERESE_KYSTE', 'Exérèse de kyste', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 120000, 45, 'Aucune', 'Locale', false),
  ('EXERESE_LIPOME', 'Exérèse de lipome', 'CHIRURGIE', 'ACTE_CHIRURGICAL', 100000, 30, 'Aucune', 'Locale', false),
  -- OBSTETRIQUE
  ('AVB', 'Accouchement par voie basse (AVB)', 'OBSTETRIQUE', 'ACCOUCHEMENT', 200000, 60, 'Surveillance du travail', 'Péridurale possible', false),
  ('CESARIENNE', 'Césarienne', 'OBSTETRIQUE', 'ACCOUCHEMENT', 400000, 60, 'Bilan pré-op, jeûne 6h', 'Rachianesthésie', true),
  ('CESARIENNE_ITERATIVE', 'Césarienne itérative', 'OBSTETRIQUE', 'ACCOUCHEMENT', 450000, 75, 'Bilan pré-op complet', 'Rachianesthésie', true),
  ('CURETAGE', 'Curetage utérin', 'OBSTETRIQUE', 'ACTE_OBSTETRIQUE', 150000, 30, 'Aucune', 'Rachianesthésie', false),
  ('EPISIOTOMIE', 'Épisiotomie', 'OBSTETRIQUE', 'ACTE_OBSTETRIQUE', 50000, 15, 'Aucune', 'Locale', false),
  ('DELIVRANCE_ARTIFICIELLE', 'Délivrance artificielle', 'OBSTETRIQUE', 'ACTE_OBSTETRIQUE', 60000, 20, 'Aucune', 'Analgésie', false),
  ('REVISION_UTERINE', 'Révision utérine', 'OBSTETRIQUE', 'ACTE_OBSTETRIQUE', 70000, 20, 'Aucune', 'Analgésie', false),
  ('VENTOUSE', 'Extraction par ventouse', 'OBSTETRIQUE', 'ACCOUCHEMENT', 120000, 30, 'Aucune', 'Analgésie', false),
  ('FORCEPS', 'Extraction par forceps', 'OBSTETRIQUE', 'ACCOUCHEMENT', 150000, 30, 'Aucune', 'Analgésie', false),
  -- GYNECOLOGIE
  ('HYSTERECTOMIE', 'Hystérectomie', 'GYNECOLOGIE', 'ACTE_GYNECOLOGIQUE', 600000, 150, 'Bilan pré-op complet', 'Générale', true),
  ('MYOMECTOMIE', 'Myomectomie', 'GYNECOLOGIE', 'ACTE_GYNECOLOGIQUE', 550000, 120, 'Bilan pré-op complet', 'Générale', true),
  ('KYSTE_OVAIRE', 'Kystectomie ovarienne', 'GYNECOLOGIE', 'ACTE_GYNECOLOGIQUE', 350000, 90, 'Bilan pré-op', 'Générale', true),
  ('COLPOSCOPIE', 'Colposcopie + biopsie', 'GYNECOLOGIE', 'ACTE_GYNECOLOGIQUE', 80000, 30, 'Aucune', 'Aucune', false),
  ('POSE_DIU', 'Pose de dispositif intra-utérin (DIU)', 'GYNECOLOGIE', 'ACTE_GYNECOLOGIQUE', 30000, 15, 'Aucune', 'Aucune', false),
  -- NEONATOLOGIE
  ('APGAR', 'Évaluation Apgar (1-5-10 min)', 'NEONATOLOGIE', 'ACTE_NEONATAL', 20000, 10, 'Aucune', 'Aucune', false),
  ('EXAMEN_NOUVEAU_NE', 'Examen complet du nouveau-né', 'NEONATOLOGIE', 'ACTE_NEONATAL', 50000, 30, 'Aucune', 'Aucune', false),
  ('REANIMATION_NEONATALE', 'Réanimation néonatale', 'NEONATOLOGIE', 'ACTE_NEONATAL', 80000, 60, 'Aucune', 'Aucune', false),
  ('PHOTOTHERAPIE', 'Photothérapie (ictère néonatal)', 'NEONATOLOGIE', 'ACTE_NEONATAL', 60000, 120, 'Aucune', 'Aucune', false),
  ('SOINS_CORDON', 'Soins du cordon ombilical', 'NEONATOLOGIE', 'ACTE_NEONATAL', 15000, 10, 'Aucune', 'Aucune', false),
  -- MECANIQUE
  ('REDUCTION_FRACTURE', 'Réduction de fracture', 'MECANIQUE', 'ACTE_MECANIQUE', 100000, 45, 'Radiographie pré-op', 'Locale', false),
  ('REDUCTION_LUXATION', 'Réduction de luxation', 'MECANIQUE', 'ACTE_MECANIQUE', 80000, 30, 'Radiographie', 'Analgésie', false),
  ('PLATRE', 'Confection de plâtre', 'MECANIQUE', 'ACTE_MECANIQUE', 40000, 30, 'Radiographie', 'Aucune', false),
  ('SUTURE', 'Suture de plaie', 'MECANIQUE', 'ACTE_MECANIQUE', 30000, 20, 'Aucune', 'Locale', false),
  ('DRAINAGE_ABCES', 'Drainage d''abcès', 'MECANIQUE', 'ACTE_MECANIQUE', 40000, 20, 'Aucune', 'Locale', false),
  ('PONCTION', 'Ponction (pleurale, ascite, articulaire)', 'MECANIQUE', 'ACTE_MECANIQUE', 50000, 20, 'Aucune', 'Locale', false)
ON CONFLICT (code) DO NOTHING;
