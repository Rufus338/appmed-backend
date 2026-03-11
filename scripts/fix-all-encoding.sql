-- Script SQL pour corriger l'encodage dans toutes les tables
-- À exécuter dans Neon SQL Editor

-- Fonction pour remplacer les caractères mal encodés
-- Note: PostgreSQL ne peut pas remplacer directement "??" car c'est ambigu
-- On doit utiliser une approche différente

-- ========================================
-- CORRECTION DES CARACTÈRES ACCENTUÉS
-- ========================================

-- Méthode 1: Corriger les caractères les plus courants
-- Cette méthode fonctionne si vous savez quels caractères étaient censés être là

-- Exemple pour la table "patients"
UPDATE patients 
SET 
  nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    nom, 
    '??', 'é'  -- Remplace le premier "??" par "é"
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE nom LIKE '%??%';

UPDATE patients 
SET 
  prenom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    prenom, 
    '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE prenom LIKE '%??%';

UPDATE patients 
SET 
  adresse = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    adresse, 
    '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE adresse LIKE '%??%';

-- ========================================
-- SCRIPT AUTOMATIQUE POUR TOUTES LES TABLES
-- ========================================

-- Cette fonction génère les commandes UPDATE pour toutes les colonnes texte
DO $$
DECLARE
    r RECORD;
    update_sql TEXT;
    column_list TEXT;
BEGIN
    -- Parcourir toutes les tables
    FOR r IN 
        SELECT DISTINCT table_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND data_type IN ('character varying', 'text', 'varchar')
        ORDER BY table_name
    LOOP
        -- Construire la liste des colonnes texte pour cette table
        SELECT string_agg(
            column_name || ' = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(' ||
            column_name || ', ''??'', ''é''), ''??'', ''è''), ''??'', ''à''), ''??'', ''ù''), ''??'', ''ô''), ''??'', ''ê''), ''??'', ''î''), ''??'', ''û'')',
            ', '
        ) INTO column_list
        FROM information_schema.columns
        WHERE table_schema = 'public'
        AND table_name = r.table_name
        AND data_type IN ('character varying', 'text', 'varchar');
        
        -- Construire la commande UPDATE
        IF column_list IS NOT NULL THEN
            update_sql := 'UPDATE ' || quote_ident(r.table_name) || 
                         ' SET ' || column_list ||
                         ' WHERE ' || (
                            SELECT string_agg(column_name || ' LIKE ''%??%''', ' OR ')
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                            AND table_name = r.table_name
                            AND data_type IN ('character varying', 'text', 'varchar')
                         ) || ';';
            
            -- Exécuter la commande
            EXECUTE update_sql;
            
            RAISE NOTICE 'Table % corrigée', r.table_name;
        END IF;
    END LOOP;
END $$;

-- ========================================
-- VÉRIFICATION APRÈS CORRECTION
-- ========================================

-- Compter les enregistrements avec "??" restants
SELECT 
    'patients' as table_name,
    COUNT(*) as count_with_bad_encoding
FROM patients 
WHERE nom LIKE '%??%' OR prenom LIKE '%??%' OR adresse LIKE '%??%'

UNION ALL

SELECT 
    'users' as table_name,
    COUNT(*) as count_with_bad_encoding
FROM users 
WHERE email LIKE '%??%' OR name LIKE '%??%'

UNION ALL

SELECT 
    'staff' as table_name,
    COUNT(*) as count_with_bad_encoding
FROM staff 
WHERE nom LIKE '%??%' OR prenom LIKE '%??%'

UNION ALL

SELECT 
    'consultations' as table_name,
    COUNT(*) as count_with_bad_encoding
FROM consultations 
WHERE diagnostic LIKE '%??%' OR observations LIKE '%??%';

-- ========================================
-- ALTERNATIVE: CORRECTION MANUELLE PAR TABLE
-- ========================================

-- Si le script automatique ne fonctionne pas, utilisez ces commandes une par une

-- Table: users
UPDATE users 
SET 
  name = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    name, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  email = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    email, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE name LIKE '%??%' OR email LIKE '%??%';

-- Table: staff
UPDATE staff 
SET 
  nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    nom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  prenom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    prenom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE nom LIKE '%??%' OR prenom LIKE '%??%';

-- Table: consultations
UPDATE consultations 
SET 
  diagnostic = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    diagnostic, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  observations = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    observations, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE diagnostic LIKE '%??%' OR observations LIKE '%??%';

-- Table: ordonnances
UPDATE ordonnances 
SET 
  instructions = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    instructions, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE instructions LIKE '%??%';

-- Table: medicaments
UPDATE medicaments 
SET 
  nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    nom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  description = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    description, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE nom LIKE '%??%' OR description LIKE '%??%';

-- Ajoutez d'autres tables selon vos besoins...

