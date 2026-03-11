# ⚡ DÉMARRAGE RAPIDE - MIGRATION FUSIONNÉE

**Migration:** `1763892445141-MergeAllAuditCorrections.ts`  
**Temps estimé:** 2-5 minutes

---

## 🚀 EXÉCUTION EN 3 ÉTAPES

### Étape 1 : Préparer (30 secondes)

```powershell
# Exécuter le script de préparation
.\scripts\prepare-migration-fusionnee.ps1
```

**OU manuellement :**
```powershell
Rename-Item "src\migrations\1763700000000-AddTokenRotatedAt.ts" "1763700000000-AddTokenRotatedAt.ts.backup"
Rename-Item "src\migrations\1763700000001-AddConsultationIndexes.ts" "1763700000001-AddConsultationIndexes.ts.backup"
Rename-Item "src\migrations\1763700000002-UpdateEmailConstraint.ts" "1763700000002-UpdateEmailConstraint.ts.backup"
Rename-Item "src\migrations\1763700000003-AddNumeroOrdreGlobalUnique.ts" "1763700000003-AddNumeroOrdreGlobalUnique.ts.backup"
Rename-Item "src\migrations\1763892445140-InitMigration.ts" "1763892445140-InitMigration.ts.backup"
```

### Étape 2 : Sauvegarder (1 minute)

```bash
# Sauvegarder la base de données
pg_dump -U votre_user -d votre_database > backup_avant_migration.sql
```

### Étape 3 : Exécuter (1-3 minutes)

```bash
npm run migration:run
```

---

## ✅ VÉRIFICATION RAPIDE

```sql
-- Vérifier que tout est OK
SELECT 
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'user' AND column_name = 'token_rotated_at') as token_rotated_at_exists,
  (SELECT COUNT(*) FROM pg_indexes WHERE tablename = 'consultation' AND indexname LIKE 'idx_consultation%') as consultation_indexes_count,
  (SELECT COUNT(*) FROM information_schema.check_constraints WHERE constraint_name = 'CHK_STAFF_EMAIL_FORMAT') as email_constraint_exists;
```

**Résultat attendu :**
- `token_rotated_at_exists`: 1
- `consultation_indexes_count`: 5
- `email_constraint_exists`: 1

---

## ⚠️ EN CAS D'ERREUR

1. Vérifier les logs de la migration
2. Vérifier l'état avec les requêtes SQL ci-dessus
3. La migration est idempotente - vous pouvez la relancer

---

**C'est tout !** 🎉

