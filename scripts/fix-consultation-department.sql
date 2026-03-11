-- Script spécifique pour corriger consultation et department
-- Les colonnes camelCase nécessitent des guillemets doubles

-- ========================================
-- TABLE: consultation
-- ========================================

UPDATE consultation 
SET 
  "hypotheseDiagnostique" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "hypotheseDiagnostique", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "motifEtPlaintes" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "motifEtPlaintes", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "histoireMaladie" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "histoireMaladie", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "antecedents" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "antecedents", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "etatGeneral" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "etatGeneral", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "teteEtCou" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "teteEtCou", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "thorax" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "thorax", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "abdomen" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "abdomen", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "membreSuperieur" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "membreSuperieur", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "membreInferieur" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "membreInferieur", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "complementAnamnese" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "complementAnamnese", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "autresParticularites" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "autresParticularites", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "priseEnCharge" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "priseEnCharge", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "suiviConsultation" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "suiviConsultation", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "status" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "status", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
  
WHERE 
  "hypotheseDiagnostique" LIKE '%??%' OR 
  "motifEtPlaintes" LIKE '%??%' OR 
  "histoireMaladie" LIKE '%??%' OR 
  "antecedents" LIKE '%??%' OR 
  "etatGeneral" LIKE '%??%' OR 
  "teteEtCou" LIKE '%??%' OR 
  "thorax" LIKE '%??%' OR 
  "abdomen" LIKE '%??%' OR 
  "membreSuperieur" LIKE '%??%' OR 
  "membreInferieur" LIKE '%??%' OR 
  "complementAnamnese" LIKE '%??%' OR 
  "autresParticularites" LIKE '%??%' OR 
  "priseEnCharge" LIKE '%??%' OR 
  "suiviConsultation" LIKE '%??%' OR 
  "status" LIKE '%??%';

-- ========================================
-- TABLE: department
-- ========================================

UPDATE department 
SET 
  "name" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "name", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "code" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "code", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "description" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "description", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  
  "type" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "type", '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
  
WHERE 
  "name" LIKE '%??%' OR 
  "code" LIKE '%??%' OR 
  "description" LIKE '%??%' OR 
  "type" LIKE '%??%';

-- ========================================
-- VÉRIFICATION
-- ========================================

SELECT 
  'consultation' as table_name,
  COUNT(*) as count_with_bad_encoding
FROM consultation 
WHERE 
  "hypotheseDiagnostique" LIKE '%??%' OR 
  "motifEtPlaintes" LIKE '%??%' OR 
  "histoireMaladie" LIKE '%??%' OR 
  "antecedents" LIKE '%??%' OR 
  "etatGeneral" LIKE '%??%' OR 
  "teteEtCou" LIKE '%??%' OR 
  "thorax" LIKE '%??%' OR 
  "abdomen" LIKE '%??%' OR 
  "membreSuperieur" LIKE '%??%' OR 
  "membreInferieur" LIKE '%??%' OR 
  "complementAnamnese" LIKE '%??%' OR 
  "autresParticularites" LIKE '%??%' OR 
  "priseEnCharge" LIKE '%??%' OR 
  "suiviConsultation" LIKE '%??%' OR 
  "status" LIKE '%??%'

UNION ALL

SELECT 
  'department' as table_name,
  COUNT(*) as count_with_bad_encoding
FROM department 
WHERE 
  "name" LIKE '%??%' OR 
  "code" LIKE '%??%' OR 
  "description" LIKE '%??%' OR 
  "type" LIKE '%??%';
