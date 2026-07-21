-- ============================================================
-- MIGRATION: Phase 1 — Lots, Multi-dépôts, Transferts
-- Date: 2026-07-21
-- Description:
--   1. Ajout depot_id à la table stock (multi-dépôt)
--   2. Ajout lot_medicament_id à la table ligne_dispensation
--   3. Création table transfert_stock (transferts inter-dépôts)
--   4. Création d'un dépôt par défaut pour les structures existantes
--   5. Migration des données stock.lot → lot_medicament (si applicable)
-- ============================================================

-- ⚠️ Vérification préalable : les tables depot et lot_medicament
--    doivent exister (créées par la migration Phase 0).

-- ============================================================
-- ÉTAPE 1 : Ajout depot_id à stock (NULL = legacy, pas de régression)
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'stock' AND column_name = 'depot_id'
  ) THEN
    ALTER TABLE stock ADD COLUMN depot_id INT REFERENCES depot(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS IDX_stock_depot ON stock(depot_id);
  END IF;
END $$;

-- ============================================================
-- ÉTAPE 2 : Ajout lot_medicament_id à ligne_dispensation
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ligne_dispensation' AND column_name = 'lot_medicament_id'
  ) THEN
    ALTER TABLE ligne_dispensation ADD COLUMN lot_medicament_id INT REFERENCES lot_medicament(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS IDX_ligne_disp_lot ON ligne_dispensation(lot_medicament_id);
  END IF;
END $$;

-- ============================================================
-- ÉTAPE 3 : Création table transfert_stock
-- ============================================================
CREATE TABLE IF NOT EXISTS transfert_stock (
  id SERIAL PRIMARY KEY,
  depot_source_id INT NOT NULL REFERENCES depot(id) ON DELETE RESTRICT,
  depot_destination_id INT NOT NULL REFERENCES depot(id) ON DELETE RESTRICT,
  date_transfert DATE NOT NULL,
  statut VARCHAR(20) DEFAULT 'BROUILLON',
  notes TEXT,
  cree_par_membership_id UUID REFERENCES staff_membership(id) ON DELETE SET NULL,
  valide_par_membership_id UUID REFERENCES staff_membership(id) ON DELETE SET NULL,
  user_id INT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS IDX_transfert_source ON transfert_stock(depot_source_id);
CREATE INDEX IF NOT EXISTS IDX_transfert_dest ON transfert_stock(depot_destination_id);
CREATE INDEX IF NOT EXISTS IDX_transfert_user_date ON transfert_stock(user_id, created_at);

-- ============================================================
-- ÉTAPE 4 : Créer un dépôt par défaut pour les structures sans dépôt
-- ============================================================
INSERT INTO depot (nom, code, is_active, user_id)
SELECT 'Pharmacie Centrale', 'PH-CENTRALE', TRUE, u.id
FROM "user" u
WHERE u."isActive" = TRUE
  AND u."isDeleted" = FALSE
  AND NOT EXISTS (SELECT 1 FROM depot d WHERE d.user_id = u.id);

-- ============================================================
-- ÉTAPE 5 : Rattacher les stocks existants au dépôt par défaut
-- ============================================================
UPDATE stock s
SET depot_id = d.id
FROM depot d
WHERE s.depot_id IS NULL
  AND s.user_id = d.user_id;

-- ============================================================
-- ÉTAPE 6 (OPTIONNEL) : Migrer stock.lot → lot_medicament
--   Si des stocks legacy ont un numéro de lot, on crée un lot.
--   Décommentez cette section après avoir vérifié les données.
-- ============================================================
/*
INSERT INTO lot_medicament (
  numero_lot, medicament_id, depot_id,
  quantite_initiale, quantite_disponible,
  date_peremption, date_reception, statut, user_id
)
SELECT
  s.lot,
  s.medicament_id,
  s.depot_id,
  s.quantite_disponible,
  s.quantite_disponible,
  COALESCE(s.date_peremption, NOW() + INTERVAL '1 year'),
  NOW(),
  'ACTIF',
  s.user_id
FROM stock s
WHERE s.lot IS NOT NULL
  AND s.lot != ''
  AND s.depot_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM lot_medicament lm
    WHERE lm.numero_lot = s.lot
      AND lm.medicament_id = s.medicament_id
      AND lm.depot_id = s.depot_id
      AND lm.user_id = s.user_id
  );
*/

-- ============================================================
-- ROLLBACK (si nécessaire) :
--   ALTER TABLE stock DROP COLUMN depot_id;
--   ALTER TABLE ligne_dispensation DROP COLUMN lot_medicament_id;
--   DROP TABLE transfert_stock;
-- ============================================================
