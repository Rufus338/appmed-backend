-- Renommer la colonne corrompue stup??fiant en stupéfiant
ALTER TABLE medicament RENAME COLUMN "stup??fiant" TO "stupéfiant";

-- Vérifier que la colonne a été renommée
SELECT column_name 
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'medicament'
  AND column_name LIKE '%stup%';


