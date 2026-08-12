-- =============================================================
-- Migration v6.3.0 — Source de revenu sur facture
-- Table : facture — colonne source_revenu (activité de facturation)
--
-- NON DESTRUCTIVE : ajout d'une colonne nullable + backfill depuis
-- la colonne `type` existante (attribution automatique).
-- =============================================================

ALTER TABLE facture
  ADD COLUMN IF NOT EXISTS source_revenu VARCHAR(30) NULL;

-- Index pour les agrégations par source de revenu (CA par activité)
CREATE INDEX IF NOT EXISTS "IDX_facture_source_revenu"
  ON facture(user_id, source_revenu, dateFacture);

-- Rétro-remplissage : attribuer la source depuis le type de facture existant.
-- Ne touche PAS aux valeurs déjà renseignées (NULL uniquement).
UPDATE facture
SET source_revenu = CASE
  WHEN type = 'CONSULTATION' THEN 'CONSULTATION'
  WHEN type = 'PHARMACIE'    THEN 'PHARMACIE'
  WHEN type = 'HOSPITALISATION' THEN 'HOSPITALISATION'
  WHEN type = 'ACTE_CHIRURGICAL' THEN 'ACTES_CHIRURGICAUX'
  WHEN type = 'EXAMEN' THEN (
    -- Distinguer Labo / Imagerie selon les lignes de la facture
    SELECT CASE
      WHEN EXISTS (
        SELECT 1 FROM ligne_facture lf
        WHERE lf.facture_id = facture.id AND lf.type = 'EXAMEN_LABO'
      ) AND NOT EXISTS (
        SELECT 1 FROM ligne_facture lf2
        WHERE lf2.facture_id = facture.id AND lf2.type = 'EXAMEN_IMAGERIE'
      ) THEN 'LABORATOIRE'
      WHEN EXISTS (
        SELECT 1 FROM ligne_facture lf
        WHERE lf.facture_id = facture.id AND lf.type = 'EXAMEN_IMAGERIE'
      ) AND NOT EXISTS (
        SELECT 1 FROM ligne_facture lf2
        WHERE lf2.facture_id = facture.id AND lf2.type = 'EXAMEN_LABO'
      ) THEN 'IMAGERIE'
      ELSE 'LABORATOIRE'
    END
  )
  ELSE 'AUTRE'
END
WHERE source_revenu IS NULL;
