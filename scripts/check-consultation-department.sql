-- Vérification des données dans consultation et department

-- Voir quelques exemples de données
SELECT 
  id, 
  "hypotheseDiagnostique", 
  "motifEtPlaintes",
  "histoireMaladie"
FROM consultation 
LIMIT 5;

-- Vérifier s'il y a encore des "??"
SELECT 
  'consultation' as table_name,
  COUNT(*) as count_with_bad
FROM consultation 
WHERE 
  "hypotheseDiagnostique" LIKE '%??%' OR 
  "motifEtPlaintes" LIKE '%??%' OR 
  "histoireMaladie" LIKE '%??%' OR
  "antecedents" LIKE '%??%' OR
  "etatGeneral" LIKE '%??%';

-- Voir les données avec des caractères non-ASCII suspects
SELECT 
  id,
  LEFT("hypotheseDiagnostique", 50) as hypothese_preview,
  LENGTH("hypotheseDiagnostique") as longueur
FROM consultation 
WHERE "hypotheseDiagnostique" IS NOT NULL
LIMIT 10;

-- Department
SELECT 
  id,
  "name",
  "code",
  "description"
FROM department 
LIMIT 5;

-- Vérifier department
SELECT 
  'department' as table_name,
  COUNT(*) as count_with_bad
FROM department 
WHERE 
  "name" LIKE '%??%' OR 
  "code" LIKE '%??%' OR 
  "description" LIKE '%??%';

