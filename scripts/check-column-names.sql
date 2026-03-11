-- Script pour vérifier les noms de colonnes réels dans la base de données
-- À exécuter dans psql pour identifier les noms exacts des colonnes

-- Vérifier les colonnes de la table facture
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'facture' 
  AND column_name IN ('user_id', 'userId', 'dateFacture', 'date_facture')
ORDER BY column_name;

-- Vérifier les colonnes de la table patient
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'patient' 
  AND column_name IN ('user_id', 'userId', 'firstName', 'first_name', 'lastName', 'last_name', 'createdAt', 'created_at', 'isArchived', 'is_archived')
ORDER BY column_name;

-- Vérifier les colonnes de la table consultation
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'consultation' 
  AND column_name IN ('patientId', 'patient_id', 'userId', 'user_id', 'createdAt', 'created_at')
ORDER BY column_name;

