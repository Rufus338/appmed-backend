-- ============================================================
-- MIGRATION: Phase 0-3 — Module Pharmacie MediQora
-- Date: 2026-07-21
-- Description: Ajout des tables lots, dépôts, lignes ordonnance,
--              historique mouvements, alertes, substitutions
-- ============================================================

-- PHASE 0: Dépôts (multi-site)
CREATE TABLE IF NOT EXISTS depot (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  code VARCHAR(50) NOT NULL,
  emplacement VARCHAR(200),
  is_active BOOLEAN DEFAULT TRUE,
  user_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- PHASE 0: Lots de médicaments (traçabilité réglementaire)
CREATE TABLE IF NOT EXISTS lot_medicament (
  id SERIAL PRIMARY KEY,
  numero_lot VARCHAR(100) NOT NULL,
  medicament_id INT NOT NULL REFERENCES medicament(id) ON DELETE RESTRICT,
  depot_id INT NOT NULL REFERENCES depot(id) ON DELETE RESTRICT,
  quantite_initiale INT NOT NULL,
  quantite_disponible INT NOT NULL,
  date_peremption DATE NOT NULL,
  date_reception DATE NOT NULL,
  prix_achat_unitaire DECIMAL(10,2),
  fournisseur VARCHAR(100),
  statut VARCHAR(20) DEFAULT 'ACTIF',
  motif_rappel TEXT,
  user_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS IDX_lot_numero ON lot_medicament(numero_lot);
CREATE INDEX IF NOT EXISTS IDX_lot_peremption ON lot_medicament(date_peremption);
CREATE INDEX IF NOT EXISTS IDX_lot_medicament ON lot_medicament(medicament_id);
CREATE INDEX IF NOT EXISTS IDX_lot_depot ON lot_medicament(depot_id);

-- PHASE 0: Lignes d'ordonnance (prescription structurée)
CREATE TABLE IF NOT EXISTS ligne_ordonnance (
  id SERIAL PRIMARY KEY,
  ordonnance_id INT NOT NULL REFERENCES ordonnance(id) ON DELETE CASCADE,
  medicament_id INT REFERENCES medicament(id) ON DELETE SET NULL,
  nom_medicament VARCHAR(200),
  dosage VARCHAR(100),
  frequence VARCHAR(100),
  duree VARCHAR(100),
  voie_administration VARCHAR(50),
  quantite_prescrite INT NOT NULL,
  quantite_delivree INT DEFAULT 0,
  statut VARCHAR(30) DEFAULT 'EN_ATTENTE',
  commentaire_validation TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS IDX_ligne_ordo_ordonnance ON ligne_ordonnance(ordonnance_id);
CREATE INDEX IF NOT EXISTS IDX_ligne_ordo_medicament ON ligne_ordonnance(medicament_id);

-- PHASE 0: Historique des mouvements de stock (audit trail)
CREATE TABLE IF NOT EXISTS mouvement_stock_historique (
  id SERIAL PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  medicament_id INT NOT NULL REFERENCES medicament(id) ON DELETE RESTRICT,
  lot_id INT REFERENCES lot_medicament(id) ON DELETE SET NULL,
  depot_id INT NOT NULL REFERENCES depot(id) ON DELETE RESTRICT,
  quantite_avant INT NOT NULL,
  quantite_apres INT NOT NULL,
  quantite_mouvement INT NOT NULL,
  motif TEXT,
  effectue_par_membership_id UUID REFERENCES staff_membership(id) ON DELETE SET NULL,
  adresse_ip VARCHAR(50),
  user_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS IDX_mvt_medicament_date ON mouvement_stock_historique(medicament_id, created_at);
CREATE INDEX IF NOT EXISTS IDX_mvt_depot_date ON mouvement_stock_historique(depot_id, created_at);
CREATE INDEX IF NOT EXISTS IDX_mvt_user_date ON mouvement_stock_historique(user_id, created_at);

-- PHASE 3: Alertes stock
CREATE TABLE IF NOT EXISTS alerte_stock (
  id SERIAL PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  medicament_id INT NOT NULL REFERENCES medicament(id) ON DELETE CASCADE,
  depot_id INT REFERENCES depot(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  acquittee BOOLEAN DEFAULT FALSE,
  acquittee_par_membership_id UUID REFERENCES staff_membership(id) ON DELETE SET NULL,
  acquittee_a TIMESTAMP,
  user_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS IDX_alerte_user_acq ON alerte_stock(user_id, acquittee);
CREATE INDEX IF NOT EXISTS IDX_alerte_type ON alerte_stock(type);

-- PHASE 3: Règles de substitution
CREATE TABLE IF NOT EXISTS substitution_medicament (
  id SERIAL PRIMARY KEY,
  medicament_source_id INT NOT NULL REFERENCES medicament(id) ON DELETE CASCADE,
  medicament_cible_id INT NOT NULL REFERENCES medicament(id) ON DELETE CASCADE,
  type VARCHAR(30) DEFAULT 'GENERIQUE',
  priorite INT DEFAULT 1,
  user_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS IDX_sub_source ON substitution_medicament(medicament_source_id);
CREATE INDEX IF NOT EXISTS IDX_sub_user ON substitution_medicament(user_id);

-- ============================================================
-- SEED: Créer un dépôt par défaut pour chaque structure existante
-- ============================================================
INSERT INTO depot (nom, code, is_active, user_id)
SELECT 'Pharmacie Centrale', 'PH-CENTRALE', TRUE, id
FROM "user"
WHERE id NOT IN (SELECT DISTINCT user_id FROM depot)
  AND "isActive" = TRUE;
