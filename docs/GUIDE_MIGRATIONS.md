# 📦 GUIDE D'EXÉCUTION DES MIGRATIONS

Ce guide explique comment exécuter les migrations créées lors de l'audit.

---

## ⚠️ ATTENTION : MIGRATION AUTOMATIQUE

Si vous avez une migration automatique `1763892445140-InitMigration.ts` générée par TypeORM :

**❌ NE PAS L'UTILISER TELLE QUELLE**

**Raison :**
- Elle supprime des index existants (risque de performance)
- Elle ne contient pas toutes les corrections de l'audit
- Elle n'a pas de vérifications d'existence

**✅ Solution :** Utiliser nos migrations manuelles à la place (voir `ANALYSE_MIGRATION_AUTO.md`)

**Action recommandée :**
```bash
# Renommer la migration automatique pour éviter son exécution
mv src/migrations/1763892445140-InitMigration.ts src/migrations/1763892445140-InitMigration.ts.backup
```

---

## 🗂️ MIGRATIONS CRÉÉES

### 1. `1763700000000-AddTokenRotatedAt.ts`
**Objectif:** Ajouter le champ `token_rotated_at` à la table `user` pour la rotation automatique des tokens JWT.

**Commande:**
```bash
npm run migration:run
```

**Vérification:**
```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'user' AND column_name = 'token_rotated_at';
```

---

### 2. `1763700000001-AddConsultationIndexes.ts`
**Objectif:** Ajouter des index de performance sur la table `consultation`.

**Index créés:**
- `idx_consultation_user_id` - Sur `userId`
- `idx_consultation_medecin_id` - Sur `medecinId`
- `idx_consultation_patient_id` - Sur `patientId`
- `idx_consultation_created_at` - Sur `createdAt` (DESC)
- `idx_consultation_user_created` - Composite sur `userId` et `createdAt` (DESC)

**Commande:**
```bash
npm run migration:run
```

**Vérification:**
```sql
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'consultation' 
AND indexname LIKE 'idx_consultation%';
```

---

### 3. `1763700000002-UpdateEmailConstraint.ts`
**Objectif:** Améliorer la validation email dans la table `staff` avec une regex PostgreSQL stricte.

**Commande:**
```bash
npm run migration:run
```

**Vérification:**
```sql
SELECT constraint_name, check_clause 
FROM information_schema.check_constraints 
WHERE constraint_name = 'CHK_STAFF_EMAIL_FORMAT';
```

---

### 4. `1763700000003-AddNumeroOrdreGlobalUnique.ts`
**Objectif:** Migration optionnelle pour ajouter une contrainte UNIQUE globale sur `numeroOrdre`.

⚠️ **IMPORTANT:** Cette migration est **optionnelle** et dépend de la réglementation locale.

**Si l'unicité globale est requise:**
1. Ouvrir le fichier `1763700000003-AddNumeroOrdreGlobalUnique.ts`
2. Décommenter la requête SQL dans la méthode `up()`
3. Exécuter la migration

**Si l'unicité par structure est suffisante (recommandé pour multi-tenant):**
- Ne rien faire - la migration ne fera rien par défaut

**Commande (si activée):**
```bash
npm run migration:run
```

---

## 🚀 EXÉCUTION EN MASSE

### Option 1 : Migration Fusionnée (RECOMMANDÉ)

Une migration fusionnée `1763892445141-MergeAllAuditCorrections.ts` a été créée qui contient **toutes les corrections** en une seule migration idempotente.

**Avantages :**
- ✅ Évite les conflits entre migrations
- ✅ Vérifications d'existence avant modification
- ✅ Idempotente (peut être exécutée plusieurs fois)
- ✅ Logs détaillés pour suivre l'exécution

**Commande :**
```bash
# Exécuter la migration fusionnée
npm run migration:run
```

**Avant d'exécuter :**
1. Renommer ou supprimer les migrations individuelles pour éviter les doublons :
   ```bash
   # Renommer les migrations individuelles (optionnel)
   mv src/migrations/1763700000000-AddTokenRotatedAt.ts src/migrations/1763700000000-AddTokenRotatedAt.ts.backup
   mv src/migrations/1763700000001-AddConsultationIndexes.ts src/migrations/1763700000001-AddConsultationIndexes.ts.backup
   mv src/migrations/1763700000002-UpdateEmailConstraint.ts src/migrations/1763700000002-UpdateEmailConstraint.ts.backup
   mv src/migrations/1763700000003-AddNumeroOrdreGlobalUnique.ts src/migrations/1763700000003-AddNumeroOrdreGlobalUnique.ts.backup
   mv src/migrations/1763892445140-InitMigration.ts src/migrations/1763892445140-InitMigration.ts.backup
   ```

2. Exécuter la migration fusionnée :
   ```bash
   npm run migration:run
   ```

### Option 2 : Migrations Individuelles

Si vous préférez exécuter les migrations une par une :

```bash
# Exécuter toutes les migrations en attente
npm run migration:run

# Vérifier le statut des migrations
npm run migration:show

# Revenir en arrière (rollback de la dernière migration)
npm run migration:revert
```

---

## ✅ CHECKLIST POST-MIGRATION

Après avoir exécuté les migrations, vérifier:

- [ ] Le champ `token_rotated_at` existe dans la table `user`
- [ ] Les index sur `consultation` sont créés
- [ ] La contrainte email sur `staff` est mise à jour
- [ ] Aucune erreur dans les logs de migration
- [ ] Les tests passent toujours

---

## 🔄 ROLLBACK

Si vous devez annuler une migration:

```bash
# Rollback de la dernière migration
npm run migration:revert

# Rollback de toutes les migrations
npm run migration:revert:all
```

---

## 📝 NOTES IMPORTANTES

1. **Sauvegarde:** Toujours faire une sauvegarde de la base de données avant d'exécuter les migrations en production.

2. **Tests:** Exécuter les migrations d'abord en environnement de développement/staging.

3. **Downtime:** Les migrations peuvent nécessiter un court downtime selon la taille de la base de données.

4. **Index:** Les index peuvent prendre du temps à créer sur de grandes tables. Planifier en conséquence.

---

**Dernière mise à jour:** $(date)

