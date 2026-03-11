-- Afficher les données restantes avec "?" pour identification manuelle

-- Consultation - Afficher les enregistrements avec "?"
SELECT 
  id,
  LEFT("hypotheseDiagnostique", 100) as hypothese_preview,
  LEFT("motifEtPlaintes", 100) as motif_preview,
  LEFT("histoireMaladie", 100) as histoire_preview
FROM consultation 
WHERE 
  "hypotheseDiagnostique" LIKE '%?%' OR 
  "motifEtPlaintes" LIKE '%?%' OR 
  "histoireMaladie" LIKE '%?%'
LIMIT 10;

-- Department - Afficher les enregistrements avec "?"
SELECT 
  id,
  "name",
  "code",
  LEFT("description", 100) as description_preview
FROM department 
WHERE 
  "name" LIKE '%?%' OR 
  "description" LIKE '%?%'
LIMIT 10;

-- Compter les "?" restants par colonne
SELECT 
  'consultation.hypotheseDiagnostique' as column_name,
  COUNT(*) as count_with_question_marks
FROM consultation WHERE "hypotheseDiagnostique" LIKE '%?%'
UNION ALL
SELECT 'consultation.motifEtPlaintes', COUNT(*) FROM consultation WHERE "motifEtPlaintes" LIKE '%?%'
UNION ALL
SELECT 'consultation.histoireMaladie', COUNT(*) FROM consultation WHERE "histoireMaladie" LIKE '%?%'
UNION ALL
SELECT 'department.name', COUNT(*) FROM department WHERE "name" LIKE '%?%'
UNION ALL
SELECT 'department.description', COUNT(*) FROM department WHERE "description" LIKE '%?%';

