-- Migration PostgreSQL pour modifier les champs obligatoires des suivis d'hospitalisation
-- Date: 2025-01-14
-- Description: Rendre 'notes' obligatoire et 'dateTime', 'type' optionnels
-- Base de données: PostgreSQL

-- ===================================================================
-- ÉTAPE 1: VÉRIFICATION PRÉALABLE
-- ===================================================================

-- Vérifier le nombre de suivis sans notes
-- IMPORTANT: Exécutez cette requête d'abord pour savoir combien de lignes seront affectées
SELECT COUNT(*) as "Nombre de suivis sans notes"
FROM hospitalization_followup 
WHERE notes IS NULL OR notes = '';

-- Afficher les suivis sans notes (pour vérification)
-- Décommentez pour voir les données concernées
-- SELECT id, "dateTime", type, notes 
-- FROM hospitalization_followup 
-- WHERE notes IS NULL OR notes = '' 
-- LIMIT 10;

-- ===================================================================
-- ÉTAPE 2: SAUVEGARDE (OPTIONNEL MAIS RECOMMANDÉ)
-- ===================================================================

-- Créer une table de sauvegarde
-- Décommentez pour créer une sauvegarde
-- CREATE TABLE hospitalization_followup_backup_20250114 AS 
-- SELECT * FROM hospitalization_followup;

-- ===================================================================
-- ÉTAPE 3: MISE À JOUR DES DONNÉES
-- ===================================================================

-- Remplir les notes vides avec une valeur par défaut
-- IMPORTANT: À faire AVANT de rendre la colonne NOT NULL
UPDATE hospitalization_followup 
SET notes = 'Suivi enregistré sans notes détaillées' 
WHERE notes IS NULL OR notes = '';

-- Afficher le nombre de lignes mises à jour
-- SELECT COUNT(*) as "Nombre de mises à jour" FROM hospitalization_followup WHERE notes = 'Suivi enregistré sans notes détaillées';

-- ===================================================================
-- ÉTAPE 4: MODIFICATION DE LA STRUCTURE
-- ===================================================================

-- 4.1: Modifier la colonne 'notes' pour la rendre NOT NULL
ALTER TABLE hospitalization_followup 
  ALTER COLUMN notes SET NOT NULL;

-- 4.2: Modifier la colonne 'dateTime' pour la rendre NULL
ALTER TABLE hospitalization_followup 
  ALTER COLUMN "dateTime" DROP NOT NULL;

-- 4.3: Modifier la colonne 'type' pour la rendre NULL avec valeur par défaut
ALTER TABLE hospitalization_followup 
  ALTER COLUMN type DROP NOT NULL;

-- 4.4: Définir la valeur par défaut pour 'type'
ALTER TABLE hospitalization_followup 
  ALTER COLUMN type SET DEFAULT 'ROUTINE';

-- ===================================================================
-- ÉTAPE 5: VÉRIFICATION POST-MIGRATION
-- ===================================================================

-- Vérifier la structure de la table
SELECT 
  column_name as "Colonne",
  data_type as "Type",
  is_nullable as "Nullable",
  column_default as "Valeur par défaut"
FROM information_schema.columns
WHERE table_name = 'hospitalization_followup'
  AND column_name IN ('notes', 'dateTime', 'type')
ORDER BY ordinal_position;

-- Résultat attendu:
-- notes     | text      | NO  | NULL
-- dateTime  | timestamp | YES | NULL
-- type      | varchar   | YES | 'ROUTINE'

-- ===================================================================
-- ÉTAPE 6: STATISTIQUES FINALES
-- ===================================================================

-- Compter le nombre total de suivis
SELECT COUNT(*) as "Nombre total de suivis" FROM hospitalization_followup;

-- Vérifier qu'il n'y a plus de notes NULL
SELECT COUNT(*) as "Suivis avec notes NULL (devrait être 0)" 
FROM hospitalization_followup 
WHERE notes IS NULL;

-- Afficher quelques exemples de suivis
SELECT 
  id,
  "dateTime",
  type,
  LEFT(notes, 50) || '...' as "Notes (aperçu)"
FROM hospitalization_followup 
ORDER BY id DESC 
LIMIT 5;

-- ===================================================================
-- NOTES IMPORTANTES
-- ===================================================================
-- 
-- 1. Cette migration est IRRÉVERSIBLE une fois exécutée
-- 2. Faites une sauvegarde avant d'exécuter (décommentez ÉTAPE 2)
-- 3. Exécutez d'abord les requêtes de vérification (ÉTAPE 1)
-- 4. Testez sur une base de données de développement avant la production
-- 5. Après la migration, redémarrez votre application NestJS
--
-- Pour annuler la migration (si nécessaire):
-- ALTER TABLE hospitalization_followup ALTER COLUMN notes DROP NOT NULL;
-- ALTER TABLE hospitalization_followup ALTER COLUMN "dateTime" SET NOT NULL;
-- ALTER TABLE hospitalization_followup ALTER COLUMN type SET NOT NULL;
-- ALTER TABLE hospitalization_followup ALTER COLUMN type DROP DEFAULT;
--
-- ===================================================================





