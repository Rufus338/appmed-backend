-- Script pour corriger les "?" qui remplacent les caractères accentués
-- Ce problème est différent de "??" - ici ce sont des "?" simples

-- ========================================
-- TABLE: consultation
-- ========================================

UPDATE consultation 
SET 
  "hypotheseDiagnostique" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "hypotheseDiagnostique", 
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "hypotheseDiagnostique" LIKE '%?%';

UPDATE consultation 
SET 
  "motifEtPlaintes" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "motifEtPlaintes",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "motifEtPlaintes" LIKE '%?%';

UPDATE consultation 
SET 
  "histoireMaladie" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "histoireMaladie",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "histoireMaladie" LIKE '%?%';

-- Corriger toutes les autres colonnes texte de consultation
UPDATE consultation 
SET 
  "antecedents" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "antecedents",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "antecedents" LIKE '%?%';

UPDATE consultation 
SET 
  "etatGeneral" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "etatGeneral",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "etatGeneral" LIKE '%?%';

-- Continuer pour toutes les autres colonnes...
UPDATE consultation 
SET 
  "teteEtCou" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "teteEtCou",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "teteEtCou" LIKE '%?%';

UPDATE consultation 
SET 
  "thorax" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "thorax",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "thorax" LIKE '%?%';

UPDATE consultation 
SET 
  "abdomen" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "abdomen",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "abdomen" LIKE '%?%';

UPDATE consultation 
SET 
  "membreSuperieur" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "membreSuperieur",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "membreSuperieur" LIKE '%?%';

UPDATE consultation 
SET 
  "membreInferieur" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "membreInferieur",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "membreInferieur" LIKE '%?%';

UPDATE consultation 
SET 
  "complementAnamnese" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "complementAnamnese",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "complementAnamnese" LIKE '%?%';

UPDATE consultation 
SET 
  "autresParticularites" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "autresParticularites",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "autresParticularites" LIKE '%?%';

UPDATE consultation 
SET 
  "priseEnCharge" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "priseEnCharge",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "priseEnCharge" LIKE '%?%';

UPDATE consultation 
SET 
  "suiviConsultation" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "suiviConsultation",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'jaunâtre', 'jaunâtre')
  
WHERE "suiviConsultation" LIKE '%?%';

-- ========================================
-- TABLE: department
-- ========================================

UPDATE department 
SET 
  "name" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "name",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'D?partement', 'Département')
  
WHERE "name" LIKE '%?%';

UPDATE department 
SET 
  "description" = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    "description",
    '?voluant', 'évoluant'
  ), '?lev?e', 'élevée'), '?levée', 'élevée'), '?lev', 'élev'), '?pist', 'épist'), '?pigastrique', 'épigastrique'),
  'd?abord', 'd''abord'), 'd?installation', 'd''installation'), 'd?h?maturie', 'd''hématurie'), 'd?hématurie', 'd''hématurie'),
  'd?h?moptysie', 'd''hémoptysie'), 'd?hémoptysie', 'd''hémoptysie'), 'd?alcool', 'd''alcool'), 'd?ingestion', 'd''ingestion'),
  'jaun?tre', 'jaunâtre'), 'D?partement', 'Département')
  
WHERE "description" LIKE '%?%';

-- Vérification finale
SELECT 
  'consultation' as table_name,
  COUNT(*) as count_with_question_marks
FROM consultation 
WHERE 
  "hypotheseDiagnostique" LIKE '%?%' OR 
  "motifEtPlaintes" LIKE '%?%' OR 
  "histoireMaladie" LIKE '%?%';

SELECT 
  'department' as table_name,
  COUNT(*) as count_with_question_marks
FROM department 
WHERE 
  "name" LIKE '%?%' OR 
  "description" LIKE '%?%';

