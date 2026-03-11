-- ============================================
-- SCRIPT DE VALIDATION POST-MIGRATION
-- Vérifie que toutes les corrections sont bien appliquées
-- ============================================

-- 1. Vérifier token_rotated_at
SELECT 
  '1. Token Rotation' as verification,
  CASE 
    WHEN COUNT(*) > 0 THEN '✅ OK'
    ELSE '❌ MANQUANT'
  END as statut,
  COUNT(*) as colonnes_trouvees
FROM information_schema.columns 
WHERE table_name = 'user' AND column_name = 'token_rotated_at';

-- 2. Vérifier les index consultation
SELECT 
  '2. Index Consultation' as verification,
  CASE 
    WHEN COUNT(*) >= 5 THEN '✅ OK (' || COUNT(*) || ' index)'
    ELSE '⚠️ INCOMPLET (' || COUNT(*) || ' index)'
  END as statut,
  COUNT(*) as index_trouves,
  string_agg(indexname, ', ' ORDER BY indexname) as index_liste
FROM pg_indexes 
WHERE tablename = 'consultation' 
AND indexname LIKE 'idx_consultation%';

-- 3. Vérifier la contrainte email
SELECT 
  '3. Contrainte Email' as verification,
  CASE 
    WHEN check_clause LIKE '%~*%' THEN '✅ OK (Regex stricte)'
    WHEN check_clause LIKE '%LIKE%' THEN '⚠️ ANCIENNE (LIKE)'
    ELSE '❌ MANQUANT'
  END as statut,
  check_clause
FROM information_schema.check_constraints 
WHERE constraint_name = 'CHK_STAFF_EMAIL_FORMAT';

-- 4. Vérifier les index patient (doivent être conservés)
SELECT 
  '4. Index Patient' as verification,
  CASE 
    WHEN COUNT(*) >= 3 THEN '✅ OK (' || COUNT(*) || ' index)'
    ELSE '⚠️ INCOMPLET'
  END as statut,
  COUNT(*) as index_trouves
FROM pg_indexes 
WHERE tablename = 'patient' 
AND indexname LIKE 'idx_patient%';

-- 5. Résumé global
SELECT 
  'RÉSUMÉ' as verification,
  CASE 
    WHEN 
      (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'user' AND column_name = 'token_rotated_at') > 0
      AND (SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'consultation' AND indexname LIKE 'idx_consultation%') >= 5
      AND (SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_name = 'CHK_STAFF_EMAIL_FORMAT' AND check_clause LIKE '%~*%') > 0
    THEN '✅ TOUTES LES CORRECTIONS APPLIQUÉES'
    ELSE '⚠️ VÉRIFICATIONS À FAIRE'
  END as statut;

-- 6. Détail des index consultation créés
SELECT 
  indexname,
  indexdef,
  CASE 
    WHEN indexname = 'idx_consultation_created_at' THEN '✅ Nouveau (remplace idx_consultation_date)'
    WHEN indexname = 'idx_consultation_medecin_id' THEN '✅ Nouveau'
    WHEN indexname = 'idx_consultation_user_created' THEN '✅ Nouveau (composite)'
    ELSE 'ℹ️ Existant'
  END as statut
FROM pg_indexes 
WHERE tablename = 'consultation' 
AND indexname LIKE 'idx_consultation%'
ORDER BY indexname;

