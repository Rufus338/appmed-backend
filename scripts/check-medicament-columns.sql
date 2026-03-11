-- Vérifier les colonnes de la table medicament
SELECT column_name, data_type, character_maximum_length
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'medicament'
ORDER BY ordinal_position;

-- Chercher des colonnes avec des caractères suspects
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'medicament'
  AND (column_name LIKE '%?%' OR column_name LIKE '%??%');







