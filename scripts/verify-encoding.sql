-- Vérifier l'encodage
SELECT 'Encodage serveur:' as info, server_encoding as valeur;
SELECT 'Encodage client:' as info, client_encoding as valeur;

-- Vérifier les données avec accents
SELECT 'Consultations avec accents:' as info, COUNT(*) as nombre 
FROM consultation 
WHERE "motifEtPlaintes" LIKE '%é%' 
   OR "motifEtPlaintes" LIKE '%è%' 
   OR "motifEtPlaintes" LIKE '%à%'
   OR "histoireMaladie" LIKE '%é%'
   OR "histoireMaladie" LIKE '%è%';

-- Vérifier les caractères corrompus
SELECT 'Consultations avec ?:' as info, COUNT(*) as nombre 
FROM consultation 
WHERE "motifEtPlaintes" LIKE '%?%' 
   OR "histoireMaladie" LIKE '%?%';

-- Vérifier les départements
SELECT 'Départements avec accents:' as info, COUNT(*) as nombre 
FROM department 
WHERE name LIKE '%é%' 
   OR name LIKE '%è%' 
   OR name LIKE '%à%';

-- Vérifier les départements corrompus
SELECT 'Départements avec ?:' as info, COUNT(*) as nombre 
FROM department 
WHERE name LIKE '%?%';

-- Afficher quelques exemples
SELECT 'Exemples consultation:' as info, id, LEFT("motifEtPlaintes", 50) as motif 
FROM consultation 
LIMIT 3;

SELECT 'Exemples département:' as info, id, name 
FROM department 
LIMIT 5;







