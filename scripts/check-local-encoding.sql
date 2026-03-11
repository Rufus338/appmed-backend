-- Vérifier l'encodage de la base PostgreSQL locale
SHOW server_encoding;
SHOW client_encoding;

-- Vérifier quelques données
SELECT id, LEFT("motifEtPlaintes", 50) as motif 
FROM consultation 
LIMIT 5;

SELECT id, name 
FROM department 
LIMIT 5;







