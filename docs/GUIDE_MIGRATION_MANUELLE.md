# 📘 GUIDE DE MIGRATION MANUELLE - Base de données PostgreSQL

## ℹ️ Informations de connexion

D'après votre configuration :
- **Type** : PostgreSQL
- **Host** : localhost (par défaut)
- **Port** : 5432
- **Database** : appmed_db
- **Username** : postgres
- **Password** : (défini dans votre .env)

---

## 🎯 Objectif de la migration

Modifier la structure de la table `hospitalization_followup` :
- ✅ Rendre `notes` **obligatoire** (NOT NULL)
- ✅ Rendre `dateTime` **optionnel** (NULL)
- ✅ Rendre `type` **optionnel** (NULL) avec valeur par défaut 'ROUTINE'

---

## 📝 MÉTHODE 1 : Via pgAdmin (Interface graphique)

### Étape 1 : Ouvrir pgAdmin
1. Lancez **pgAdmin**
2. Connectez-vous à votre serveur PostgreSQL
3. Naviguez vers : `Servers` → `PostgreSQL` → `Databases` → `appmed_db`

### Étape 2 : Ouvrir l'outil de requête
1. Clic droit sur `appmed_db` → `Query Tool`
2. Une nouvelle fenêtre de requête s'ouvre

### Étape 3 : Exécuter les requêtes de vérification
Copiez et exécutez cette requête pour voir combien de suivis n'ont pas de notes :

```sql
SELECT COUNT(*) as "Nombre de suivis sans notes"
FROM hospitalization_followup 
WHERE notes IS NULL OR notes = '';
```

### Étape 4 : Créer une sauvegarde (RECOMMANDÉ)
```sql
CREATE TABLE hospitalization_followup_backup_20250114 AS 
SELECT * FROM hospitalization_followup;
```

**Résultat attendu** : Message "Query returned successfully"

### Étape 5 : Mettre à jour les notes vides
```sql
UPDATE hospitalization_followup 
SET notes = 'Suivi enregistré sans notes détaillées' 
WHERE notes IS NULL OR notes = '';
```

**Résultat attendu** : Message indiquant le nombre de lignes mises à jour

### Étape 6 : Modifier la structure de la table
Exécutez chaque commande **une par une** :

```sql
-- 1. Rendre 'notes' obligatoire
ALTER TABLE hospitalization_followup 
  ALTER COLUMN notes SET NOT NULL;

-- 2. Rendre 'dateTime' optionnel
ALTER TABLE hospitalization_followup 
  ALTER COLUMN "dateTime" DROP NOT NULL;

-- 3. Rendre 'type' optionnel
ALTER TABLE hospitalization_followup 
  ALTER COLUMN type DROP NOT NULL;

-- 4. Définir la valeur par défaut pour 'type'
ALTER TABLE hospitalization_followup 
  ALTER COLUMN type SET DEFAULT 'ROUTINE';
```

### Étape 7 : Vérifier les modifications
```sql
SELECT 
  column_name as "Colonne",
  data_type as "Type",
  is_nullable as "Nullable",
  column_default as "Valeur par défaut"
FROM information_schema.columns
WHERE table_name = 'hospitalization_followup'
  AND column_name IN ('notes', 'dateTime', 'type')
ORDER BY ordinal_position;
```

**Résultat attendu** :
| Colonne | Type | Nullable | Valeur par défaut |
|---------|------|----------|-------------------|
| notes | text | NO | NULL |
| dateTime | timestamp | YES | NULL |
| type | varchar | YES | 'ROUTINE' |

---

## 💻 MÉTHODE 2 : Via ligne de commande (psql)

### Étape 1 : Se connecter à PostgreSQL
```bash
psql -U postgres -d appmed_db
```

Entrez votre mot de passe quand demandé.

### Étape 2 : Exécuter le script complet
```bash
# Option A : Exécuter le fichier SQL directement
\i C:/Users/Rufus\ Mutombo/Downloads/Telegram\ Desktop/appmed-backend/migrations/update-followup-required-fields-postgres.sql

# Option B : Depuis l'extérieur de psql
psql -U postgres -d appmed_db -f "C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\migrations\update-followup-required-fields-postgres.sql"
```

### Étape 3 : Vérifier le résultat
Dans psql :
```sql
\d hospitalization_followup
```

---

## 🔧 MÉTHODE 3 : Via DBeaver / Autre client SQL

### Étape 1 : Créer une connexion
1. Ouvrez DBeaver
2. Créez une nouvelle connexion PostgreSQL
3. Paramètres :
   - Host: `localhost`
   - Port: `5432`
   - Database: `appmed_db`
   - Username: `postgres`
   - Password: (votre mot de passe)

### Étape 2 : Ouvrir l'éditeur SQL
1. Clic droit sur `appmed_db` → `SQL Editor` → `New SQL Script`

### Étape 3 : Copier-coller et exécuter
1. Ouvrez le fichier `update-followup-required-fields-postgres.sql`
2. Copiez tout le contenu
3. Collez dans l'éditeur SQL
4. Exécutez (F5 ou bouton Execute)

---

## ✅ Checklist de vérification post-migration

Après avoir exécuté la migration, vérifiez :

### 1. Structure de la table
```sql
SELECT 
  column_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'hospitalization_followup'
  AND column_name IN ('notes', 'dateTime', 'type');
```

**Vérifiez que** :
- [ ] `notes` → `is_nullable = NO`
- [ ] `dateTime` → `is_nullable = YES`
- [ ] `type` → `is_nullable = YES` et `column_default = 'ROUTINE'`

### 2. Données intactes
```sql
-- Vérifier le nombre total de suivis
SELECT COUNT(*) FROM hospitalization_followup;

-- Vérifier qu'il n'y a plus de notes NULL
SELECT COUNT(*) FROM hospitalization_followup WHERE notes IS NULL;
-- Résultat attendu: 0
```

### 3. Test de création
```sql
-- Tester la création d'un suivi avec seulement les notes
INSERT INTO hospitalization_followup (
  "hospitalizationId",
  notes,
  "alertDoctor",
  "createdAt",
  "updatedAt"
) VALUES (
  1, -- Remplacez par un ID d'hospitalisation existant
  'Test de migration - suivi minimal',
  false,
  NOW(),
  NOW()
);

-- Vérifier que ça fonctionne
SELECT * FROM hospitalization_followup 
WHERE notes LIKE 'Test de migration%'
ORDER BY id DESC LIMIT 1;
```

---

## 🚨 En cas de problème

### Problème : "ERROR: column "notes" contains null values"
**Solution** : Vous avez oublié l'étape 5 (mise à jour des notes vides)

Exécutez :
```sql
UPDATE hospitalization_followup 
SET notes = 'Suivi enregistré sans notes détaillées' 
WHERE notes IS NULL OR notes = '';
```

Puis réessayez l'ALTER TABLE.

### Problème : "ERROR: column "dateTime" does not exist"
**Solution** : Le nom de la colonne est sensible à la casse en PostgreSQL

Utilisez des guillemets doubles :
```sql
ALTER TABLE hospitalization_followup 
  ALTER COLUMN "dateTime" DROP NOT NULL;
```

### Annuler la migration
Si vous devez revenir en arrière :
```sql
-- Restaurer depuis la sauvegarde
DROP TABLE hospitalization_followup;
ALTER TABLE hospitalization_followup_backup_20250114 
  RENAME TO hospitalization_followup;

-- OU annuler les modifications une par une
ALTER TABLE hospitalization_followup ALTER COLUMN notes DROP NOT NULL;
ALTER TABLE hospitalization_followup ALTER COLUMN "dateTime" SET NOT NULL;
ALTER TABLE hospitalization_followup ALTER COLUMN type SET NOT NULL;
ALTER TABLE hospitalization_followup ALTER COLUMN type DROP DEFAULT;
```

---

## 📊 Après la migration

1. **Redémarrer votre application backend** :
   ```bash
   npm run start:dev
   # ou
   npm run start:prod
   ```

2. **Tester la création d'un suivi** via l'interface

3. **Vérifier les logs** pour s'assurer qu'il n'y a pas d'erreur

---

## 💡 Notes importantes

- ⚠️ La migration est **irréversible** (sauf si vous avez fait une sauvegarde)
- ✅ Faites toujours une sauvegarde avant
- 🧪 Testez d'abord sur une base de développement
- 📝 Documentez la date et l'heure de la migration
- 🔄 Redémarrez l'application après la migration

---

**Date de création** : 14 janvier 2025
**Fichier SQL** : `update-followup-required-fields-postgres.sql`
**Durée estimée** : 2-5 minutes





