-- Script intelligent pour corriger tous les "?" dans consultation et department
-- Utilise une fonction pour remplacer les patterns français courants

-- Créer une fonction de correction
CREATE OR REPLACE FUNCTION fix_french_encoding(text_value TEXT) 
RETURNS TEXT AS $$
BEGIN
  -- Patterns français médicaux les plus courants
  text_value := REPLACE(text_value, '?voluant', 'évoluant');
  text_value := REPLACE(text_value, '?lev?e', 'élevée');
  text_value := REPLACE(text_value, '?levée', 'élevée');
  text_value := REPLACE(text_value, '?lev', 'élev');
  text_value := REPLACE(text_value, '?pist', 'épist');
  text_value := REPLACE(text_value, '?pigastrique', 'épigastrique');
  text_value := REPLACE(text_value, 'd?abord', 'd''abord');
  text_value := REPLACE(text_value, 'd?installation', 'd''installation');
  text_value := REPLACE(text_value, 'd?h?maturie', 'd''hématurie');
  text_value := REPLACE(text_value, 'd?hématurie', 'd''hématurie');
  text_value := REPLACE(text_value, 'd?h?moptysie', 'd''hémoptysie');
  text_value := REPLACE(text_value, 'd?hémoptysie', 'd''hémoptysie');
  text_value := REPLACE(text_value, 'd?alcool', 'd''alcool');
  text_value := REPLACE(text_value, 'd?ingestion', 'd''ingestion');
  text_value := REPLACE(text_value, 'jaun?tre', 'jaunâtre');
  text_value := REPLACE(text_value, 'D?partement', 'Département');
  text_value := REPLACE(text_value, 'd?partement', 'département');
  text_value := REPLACE(text_value, '?volution', 'évolution');
  text_value := REPLACE(text_value, '?tat', 'état');
  text_value := REPLACE(text_value, 'g?n?ralis?e', 'généralisée');
  text_value := REPLACE(text_value, 'généralis?e', 'généralisée');
  text_value := REPLACE(text_value, 'g?n?ralisée', 'généralisée');
  text_value := REPLACE(text_value, 'r?cente', 'récente');
  text_value := REPLACE(text_value, 'r?cente', 'récente');
  text_value := REPLACE(text_value, 's?accompagne', 's''accompagne');
  text_value := REPLACE(text_value, 's?accompagne', 's''accompagne');
  
  -- Corriger les "?" isolés par contexte (approximation)
  -- Note: Ceci est une approximation, une correction manuelle peut être nécessaire
  
  RETURN text_value;
END;
$$ LANGUAGE plpgsql;

-- Appliquer la fonction à toutes les colonnes texte de consultation
UPDATE consultation 
SET 
  "hypotheseDiagnostique" = fix_french_encoding("hypotheseDiagnostique"),
  "motifEtPlaintes" = fix_french_encoding("motifEtPlaintes"),
  "histoireMaladie" = fix_french_encoding("histoireMaladie"),
  "antecedents" = fix_french_encoding("antecedents"),
  "etatGeneral" = fix_french_encoding("etatGeneral"),
  "teteEtCou" = fix_french_encoding("teteEtCou"),
  "thorax" = fix_french_encoding("thorax"),
  "abdomen" = fix_french_encoding("abdomen"),
  "membreSuperieur" = fix_french_encoding("membreSuperieur"),
  "membreInferieur" = fix_french_encoding("membreInferieur"),
  "complementAnamnese" = fix_french_encoding("complementAnamnese"),
  "autresParticularites" = fix_french_encoding("autresParticularites"),
  "priseEnCharge" = fix_french_encoding("priseEnCharge"),
  "suiviConsultation" = fix_french_encoding("suiviConsultation")
WHERE 
  "hypotheseDiagnostique" LIKE '%?%' OR 
  "motifEtPlaintes" LIKE '%?%' OR 
  "histoireMaladie" LIKE '%?%' OR
  "antecedents" LIKE '%?%' OR
  "etatGeneral" LIKE '%?%' OR
  "teteEtCou" LIKE '%?%' OR
  "thorax" LIKE '%?%' OR
  "abdomen" LIKE '%?%' OR
  "membreSuperieur" LIKE '%?%' OR
  "membreInferieur" LIKE '%?%' OR
  "complementAnamnese" LIKE '%?%' OR
  "autresParticularites" LIKE '%?%' OR
  "priseEnCharge" LIKE '%?%' OR
  "suiviConsultation" LIKE '%?%';

-- Appliquer à department
UPDATE department 
SET 
  "name" = fix_french_encoding("name"),
  "description" = fix_french_encoding("description")
WHERE 
  "name" LIKE '%?%' OR 
  "description" LIKE '%?%';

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

-- Nettoyer la fonction
DROP FUNCTION IF EXISTS fix_french_encoding(TEXT);

