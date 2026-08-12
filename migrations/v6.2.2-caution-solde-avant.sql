-- =============================================================
-- Migration v6.2.2 — Traçabilité caution : colonne soldeAvant
-- Table : mouvement_caution (historique des mouvements de caution)
-- NON DESTRUCTIVE : ajout d'une colonne nullable uniquement.
-- =============================================================

ALTER TABLE mouvement_caution
  ADD COLUMN IF NOT EXISTS solde_avant DECIMAL(12,2) NULL;

-- Rétro-remplissage : pour les mouvements existants, le solde avant est
-- reconstruit comme soldeApres + montant (déduction) ou soldeApres - montant
-- (encaissement/remboursement) selon le type. Approche conservatrice :
-- on ne touche pas aux anciens enregistrements (NULL = non renseigné),
-- les nouveaux mouvements renseigneront toujours solde_avant.
