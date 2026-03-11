-- Correction des "???" et "??" dans consultation et department

-- Fonction pour corriger tous les patterns
CREATE OR REPLACE FUNCTION fix_all_question_marks(text_value TEXT) 
RETURNS TEXT AS $$
BEGIN
  -- Corriger les "???" d'abord (triples)
  text_value := REPLACE(text_value, '???voluant', 'évoluant');
  text_value := REPLACE(text_value, '???pigastrique', 'épigastrique');
  text_value := REPLACE(text_value, '???volution', 'évolution');
  
  -- Corriger les "??" (doubles)
  text_value := REPLACE(text_value, '??partement', 'département');
  text_value := REPLACE(text_value, 'D??partement', 'Département');
  text_value := REPLACE(text_value, 'd??partement', 'département');
  
  -- Patterns avec "?" simples (déjà dans la fonction précédente)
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
  text_value := REPLACE(text_value, 's?accompagne', 's''accompagne');
  text_value := REPLACE(text_value, 'C?phal?es', 'Céphalées');
  text_value := REPLACE(text_value, 'c?phal?es', 'céphalées');
  text_value := REPLACE(text_value, 'phosph?nes', 'phosphènes');
  text_value := REPLACE(text_value, 'aigu?', 'aiguë');
  text_value := REPLACE(text_value, 'apr?s', 'après');
  text_value := REPLACE(text_value, 'l?abdomen', 'l''abdomen');
  text_value := REPLACE(text_value, 'prolong?e', 'prolongée');
  text_value := REPLACE(text_value, 'r?sistante', 'résistante');
  text_value := REPLACE(text_value, 'cutan?', 'cutané');
  text_value := REPLACE(text_value, 'pr?sentant', 'présentant');
  text_value := REPLACE(text_value, 'suite ?', 'suite à');
  text_value := REPLACE(text_value, '39?40', '39-40');
  text_value := REPLACE(text_value, 'class?s', 'classés');
  
  RETURN text_value;
END;
$$ LANGUAGE plpgsql;

-- Appliquer à consultation
UPDATE consultation 
SET 
  "hypotheseDiagnostique" = fix_all_question_marks("hypotheseDiagnostique"),
  "motifEtPlaintes" = fix_all_question_marks("motifEtPlaintes"),
  "histoireMaladie" = fix_all_question_marks("histoireMaladie"),
  "antecedents" = fix_all_question_marks("antecedents"),
  "etatGeneral" = fix_all_question_marks("etatGeneral"),
  "teteEtCou" = fix_all_question_marks("teteEtCou"),
  "thorax" = fix_all_question_marks("thorax"),
  "abdomen" = fix_all_question_marks("abdomen"),
  "membreSuperieur" = fix_all_question_marks("membreSuperieur"),
  "membreInferieur" = fix_all_question_marks("membreInferieur"),
  "complementAnamnese" = fix_all_question_marks("complementAnamnese"),
  "autresParticularites" = fix_all_question_marks("autresParticularites"),
  "priseEnCharge" = fix_all_question_marks("priseEnCharge"),
  "suiviConsultation" = fix_all_question_marks("suiviConsultation")
WHERE 
  "hypotheseDiagnostique" LIKE '%?%' OR 
  "motifEtPlaintes" LIKE '%?%' OR 
  "histoireMaladie" LIKE '%?%';

-- Appliquer à department
UPDATE department 
SET 
  "name" = fix_all_question_marks("name"),
  "description" = fix_all_question_marks("description")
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

-- Nettoyer
DROP FUNCTION IF EXISTS fix_all_question_marks(TEXT);

