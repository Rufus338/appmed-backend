# 🚀 INSTRUCTIONS - MIGRATION FUSIONNÉE

**Migration créée:** `1763892445141-MergeAllAuditCorrections.ts`  
**Date:** $(date)

---

## ✅ POURQUOI UNE MIGRATION FUSIONNÉE ?

La migration fusionnée combine **toutes les corrections de l'audit** en une seule migration :
- ✅ Évite les conflits entre migrations
- ✅ Vérifications d'existence avant modification
- ✅ Idempotente (peut être exécutée plusieurs fois)
- ✅ Logs détaillés pour suivre l'exécution
- ✅ Rollback sécurisé

---

## 📋 ÉTAPES D'EXÉCUTION

### Étape 1 : Préparer les migrations

**Option A : Renommer les migrations individuelles (RECOMMANDÉ)**

Cela évite les conflits si TypeORM essaie de les exécuter :

```bash
# Dans PowerShell
cd "C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend"

# Renommer les migrations individuelles
Rename-Item "src\migrations\1763700000000-AddTokenRotatedAt.ts" "1763700000000-AddTokenRotatedAt.ts.backup"
Rename-Item "src\migrations\1763700000001-AddConsultationIndexes.ts" "1763700000001-AddConsultationIndexes.ts.backup"
Rename-Item "src\migrations\1763700000002-UpdateEmailConstraint.ts" "1763700000002-UpdateEmailConstraint.ts.backup"
Rename-Item "src\migrations\1763700000003-AddNumeroOrdreGlobalUnique.ts" "1763700000003-AddNumeroOrdreGlobalUnique.ts.backup"
Rename-Item "src\migrations\1763892445140-InitMigration.ts" "1763892445140-InitMigration.ts.backup"
```

**Option B : Supprimer les migrations individuelles**

Si vous êtes sûr de ne plus en avoir besoin :

```bash
# ATTENTION : Cette action est irréversible
Remove-Item "src\migrations\1763700000000-AddTokenRotatedAt.ts"
Remove-Item "src\migrations\1763700000001-AddConsultationIndexes.ts"
Remove-Item "src\migrations\1763700000002-UpdateEmailConstraint.ts"
Remove-Item "src\migrations\1763700000003-AddNumeroOrdreGlobalUnique.ts"
Remove-Item "src\migrations\1763892445140-InitMigration.ts"
```

### Étape 2 : Vérifier la migration fusionnée

Vérifier que la migration `1763892445141-MergeAllAuditCorrections.ts` existe :

```bash
# Vérifier que le fichier existe
Test-Path "src\migrations\1763892445141-MergeAllAuditCorrections.ts"
```

### Étape 3 : Sauvegarder la base de données

**⚠️ IMPORTANT :** Toujours faire une sauvegarde avant d'exécuter les migrations :

```bash
# Exemple avec pg_dump (PostgreSQL)
pg_dump -U votre_user -d votre_database > backup_avant_migration_$(Get-Date -Format "yyyyMMdd_HHmmss").sql
```

### Étape 4 : Exécuter la migration

```bash
# Exécuter la migration fusionnée
npm run migration:run
```

Vous devriez voir des logs détaillés :
```
🚀 Démarrage de la migration fusionnée - Corrections audit AppMed
📝 Étape 1/4: Ajout du champ token_rotated_at...
  ✅ Colonne token_rotated_at ajoutée
📝 Étape 2/4: Création des index sur consultation...
  ✅ Index idx_consultation_user_id créé
  ...
```

### Étape 5 : Vérifier l'exécution

```sql
-- 1. Vérifier token_rotated_at
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'user' AND column_name = 'token_rotated_at';

-- 2. Vérifier les index consultation
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'consultation' 
AND indexname LIKE 'idx_consultation%'
ORDER BY indexname;

-- 3. Vérifier la contrainte email
SELECT constraint_name, check_clause 
FROM information_schema.check_constraints 
WHERE constraint_name = 'CHK_STAFF_EMAIL_FORMAT';
```

---

## ✅ CE QUE FAIT LA MIGRATION FUSIONNÉE

### 1. Ajoute `token_rotated_at` (CRITIQUE #2)
- Vérifie l'existence avant création
- Ajoute la colonne si elle n'existe pas

### 2. Crée les index sur consultation (ÉLEVÉ #8)
- `idx_consultation_user_id`
- `idx_consultation_medecin_id`
- `idx_consultation_patient_id`
- `idx_consultation_created_at` (DESC)
- `idx_consultation_user_created` (composite)

**Note :** Si `idx_consultation_date` existe déjà, il sera remplacé par `idx_consultation_created_at` avec DESC.

### 3. Met à jour la contrainte email (ÉLEVÉ #3)
- Remplace `LIKE '%@%'` par une regex PostgreSQL stricte
- Vérifie la contrainte actuelle avant modification

### 4. Contrainte UNIQUE numeroOrdre (MOYEN #21 - Optionnelle)
- Ne fait rien par défaut
- Peut être activée en décommentant dans la migration

### 5. Conserve les index existants
- Ne supprime PAS les index patient existants
- Ne supprime PAS l'index facture existant
- Vérifie l'existence avant toute modification

---

## 🔄 ROLLBACK

Si vous devez annuler la migration :

```bash
npm run migration:revert
```

La méthode `down()` restaurera :
- L'ancienne contrainte email
- Supprimera les index consultation créés
- Supprimera la colonne `token_rotated_at`

---

## ⚠️ PROBLÈMES POTENTIELS

### Si la migration échoue

1. **Vérifier les logs** pour identifier l'étape qui a échoué
2. **Vérifier l'état de la base** avec les requêtes SQL ci-dessus
3. **Corriger manuellement** si nécessaire
4. **Relancer** la migration (elle est idempotente)

### Si des index existent déjà

La migration vérifie l'existence avant création, donc elle ne créera pas de doublons.

### Si la contrainte email est déjà à jour

La migration vérifie la valeur actuelle et ne fait rien si elle est déjà à jour.

---

## ✅ CHECKLIST POST-MIGRATION

- [ ] Migration exécutée sans erreur
- [ ] Colonne `token_rotated_at` présente
- [ ] 5 index consultation créés
- [ ] Contrainte email mise à jour
- [ ] Logs de migration vérifiés
- [ ] Tests passent toujours

---

## 📞 SUPPORT

Si vous rencontrez des problèmes :
1. Vérifier les logs de la migration
2. Vérifier l'état de la base avec les requêtes SQL
3. Consulter `ANALYSE_MIGRATION_AUTO.md` pour plus de détails

---

**Dernière mise à jour:** $(date)

