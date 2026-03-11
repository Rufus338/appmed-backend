-- Migration pour modifier les champs obligatoires des suivis d'hospitalisation
-- Date: 2025-01-14
-- Description: Rendre 'notes' obligatoire et 'dateTime', 'type' optionnels

-- Étape 1: Remplir les notes vides avec une valeur par défaut
-- (Important: à faire AVANT de rendre la colonne NOT NULL)
UPDATE hospitalization_followup 
SET notes = 'Suivi enregistré sans notes détaillées' 
WHERE notes IS NULL OR notes = '';

-- Étape 2: Modifier la colonne 'notes' pour la rendre NOT NULL
ALTER TABLE hospitalization_followup 
  MODIFY COLUMN notes TEXT NOT NULL;

-- Étape 3: Modifier la colonne 'dateTime' pour la rendre NULL
-- (Permet de créer un suivi sans spécifier la date/heure)
ALTER TABLE hospitalization_followup 
  MODIFY COLUMN dateTime TIMESTAMP NULL;

-- Étape 4: Modifier la colonne 'type' pour la rendre NULL
-- (Utilise la valeur par défaut 'ROUTINE' si non spécifié)
ALTER TABLE hospitalization_followup 
  MODIFY COLUMN type VARCHAR(50) NULL DEFAULT 'ROUTINE';

-- Vérification des modifications
SELECT 
  COLUMN_NAME, 
  IS_NULLABLE, 
  DATA_TYPE,
  COLUMN_DEFAULT,
  COLUMN_TYPE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'hospitalization_followup'
  AND TABLE_SCHEMA = DATABASE()
  AND COLUMN_NAME IN ('notes', 'dateTime', 'type')
ORDER BY ORDINAL_POSITION;

-- Résultat attendu:
-- notes         | NO  | text      | NULL           | text
-- dateTime      | YES | timestamp | NULL           | timestamp
-- type          | YES | varchar   | 'ROUTINE'      | varchar(50)





