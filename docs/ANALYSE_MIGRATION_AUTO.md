# ⚠️ ANALYSE DE LA MIGRATION AUTOMATIQUE

**Migration analysée:** `1763892445140-InitMigration.ts`  
**Date:** $(date)

---

## 🔍 CONTENU DE LA MIGRATION AUTOMATIQUE

### Ce qu'elle fait :
1. ✅ **Ajoute** `token_rotated_at` à la table `user`
2. ⚠️ **Supprime** plusieurs index existants :
   - `idx_consultation_date`
   - `idx_consultation_patient_id`
   - `idx_consultation_user_id`
   - `idx_patient_user_id`
   - `idx_patient_archived`
   - `idx_patient_created_at`
   - `idx_facture_user_date`

### Ce qui MANQUE :
1. ❌ **Les nouveaux index sur consultation** (de `1763700000001-AddConsultationIndexes.ts`)
2. ❌ **La mise à jour de la contrainte email** (de `1763700000002-UpdateEmailConstraint.ts`)
3. ❌ **Vérifications d'existence** avant création/suppression

---

## ⚠️ PROBLÈMES IDENTIFIÉS

### 1. Suppression d'index existants
La migration automatique **supprime des index** qui existent peut-être déjà. Cela peut :
- ❌ Casser les performances si ces index sont utilisés
- ❌ Causer des erreurs si les index n'existent pas

### 2. Manque les nouvelles corrections
La migration automatique ne contient **PAS** :
- Les nouveaux index sur `consultation` (5 index)
- La contrainte email améliorée sur `staff`

### 3. Pas de vérifications
Contrairement à nos migrations manuelles, elle ne vérifie pas l'existence avant de créer/supprimer.

---

## ✅ RECOMMANDATION

### Option 1 : Utiliser nos migrations manuelles (RECOMMANDÉ)

**Ne PAS utiliser** la migration automatique `1763892445140-InitMigration.ts`.

**Utiliser à la place** nos migrations manuelles qui sont complètes et sécurisées :

1. ✅ `1763700000000-AddTokenRotatedAt.ts` - Ajoute `token_rotated_at` avec vérifications
2. ✅ `1763700000001-AddConsultationIndexes.ts` - Ajoute les 5 index sur consultation
3. ✅ `1763700000002-UpdateEmailConstraint.ts` - Met à jour la contrainte email
4. ⚠️ `1763700000003-AddNumeroOrdreGlobalUnique.ts` - Optionnelle

**Avantages :**
- ✅ Vérifications d'existence avant modification
- ✅ Contient toutes les corrections de l'audit
- ✅ Rollback sécurisé
- ✅ Idempotentes (peuvent être exécutées plusieurs fois)

### Option 2 : Fusionner les migrations

Si vous voulez utiliser la migration automatique, vous devez :

1. **Modifier** `1763892445140-InitMigration.ts` pour :
   - Ajouter les vérifications d'existence
   - Ajouter les nouveaux index sur consultation
   - Ajouter la mise à jour de la contrainte email
   - Ne PAS supprimer les index existants (ou vérifier d'abord)

2. **Supprimer** les migrations manuelles pour éviter les doublons

---

## 🚀 ACTION RECOMMANDÉE

### Étape 1 : Supprimer ou renommer la migration automatique

```bash
# Renommer pour éviter l'exécution automatique
mv src/migrations/1763892445140-InitMigration.ts src/migrations/1763892445140-InitMigration.ts.backup
```

### Étape 2 : Utiliser nos migrations manuelles

```bash
# Exécuter nos migrations dans l'ordre
npm run migration:run
```

Les migrations seront exécutées dans l'ordre :
1. `1763700000000-AddTokenRotatedAt.ts`
2. `1763700000001-AddConsultationIndexes.ts`
3. `1763700000002-UpdateEmailConstraint.ts`
4. `1763700000003-AddNumeroOrdreGlobalUnique.ts` (optionnelle)

---

## ✅ VÉRIFICATION POST-MIGRATION

Après exécution, vérifier :

```sql
-- 1. Vérifier token_rotated_at
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'user' AND column_name = 'token_rotated_at';

-- 2. Vérifier les index consultation
SELECT indexname FROM pg_indexes 
WHERE tablename = 'consultation' 
AND indexname LIKE 'idx_consultation%';

-- 3. Vérifier la contrainte email
SELECT constraint_name, check_clause 
FROM information_schema.check_constraints 
WHERE constraint_name = 'CHK_STAFF_EMAIL_FORMAT';
```

---

## 📝 CONCLUSION

**❌ NE PAS utiliser** la migration automatique `1763892445140-InitMigration.ts` telle quelle.

**✅ UTILISER** nos migrations manuelles qui sont complètes, sécurisées et contiennent toutes les corrections de l'audit.

---

**Dernière mise à jour:** $(date)

