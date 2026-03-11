# Fix : Caractères Accentués (é → ??)

## 🔧 Solution : Configuration UTF-8

Le problème vient de l'encodage de la connexion PostgreSQL. Voici comment le corriger :

### ✅ Solution 1 : Configuration TypeORM (Déjà Appliquée)

La configuration a été mise à jour dans :
- `src/app.module.ts`
- `src/data-source.ts`

### ✅ Solution 2 : Vérifier l'Encodage de la Base Neon

Vérifiez dans Neon Dashboard que votre base utilise UTF-8 :

```sql
-- Dans Neon SQL Editor
SHOW server_encoding;
-- Doit retourner : UTF8

-- Vérifier l'encodage de la base
SELECT datname, pg_encoding_to_char(encoding) 
FROM pg_database 
WHERE datname = 'neondb';
-- Doit retourner : UTF8
```

### ✅ Solution 3 : Corriger les Données Existantes

Si vous avez déjà des données avec "??", vous devez les corriger :

#### Option A : Mise à Jour Manuelle

```sql
-- Exemple : Corriger les noms de patients
UPDATE patients 
SET nom = 'José' 
WHERE nom LIKE '%??%';

-- Ou pour tous les champs texte
UPDATE patients 
SET nom = REPLACE(nom, '??', 'é')
WHERE nom LIKE '%??%';
```

#### Option B : Migration pour Corriger

Créez une migration pour corriger les données :

```bash
npm run migration:generate -- src/migrations/FixEncodingIssues
```

Puis dans le fichier généré :

```typescript
export class FixEncodingIssues implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Corriger les caractères dans toutes les tables
    await queryRunner.query(`
      UPDATE patients 
      SET nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        nom, '??', 'é'
      ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô')
      WHERE nom LIKE '%??%';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback si nécessaire
  }
}
```

### ✅ Solution 4 : Vérifier l'Encodage des Colonnes

Vérifiez que vos colonnes utilisent le bon type :

```sql
-- Vérifier les types de colonnes
SELECT column_name, data_type, character_set_name
FROM information_schema.columns
WHERE table_name = 'patients' 
  AND column_name = 'nom';

-- Si nécessaire, modifier le type
ALTER TABLE patients 
ALTER COLUMN nom TYPE VARCHAR(255);
```

### ✅ Solution 5 : Configuration de la Connexion

Assurez-vous que votre URL de connexion inclut l'encodage :

```env
DATABASE_URL=postgresql://user:pass@host/db?sslmode=require&client_encoding=UTF8
```

Ou dans TypeORM, ajoutez dans `extra` :

```typescript
extra: {
  options: '-c client_encoding=UTF8',
}
```

## 🔍 Diagnostic

Pour identifier le problème :

```sql
-- 1. Vérifier l'encodage du serveur
SHOW server_encoding;

-- 2. Vérifier l'encodage de la connexion
SHOW client_encoding;

-- 3. Tester l'insertion
INSERT INTO test_table (nom) VALUES ('José');
SELECT nom FROM test_table WHERE nom LIKE '%José%';
```

## 🚀 Après Correction

1. **Redémarrer l'application** :
   ```bash
   npm run start:dev
   ```

2. **Tester l'insertion** :
   ```typescript
   await this.patientRepo.save({
     nom: 'José',
     prenom: 'François'
   });
   ```

3. **Vérifier dans Neon** :
   ```sql
   SELECT * FROM patients WHERE nom LIKE '%José%';
   ```

## ⚠️ Points Importants

1. **L'encodage UTF-8 est maintenant forcé** dans la configuration TypeORM
2. **Les nouvelles données** seront correctement encodées
3. **Les anciennes données** avec "??" doivent être corrigées manuellement
4. **Neon utilise UTF-8 par défaut**, mais la connexion doit le spécifier

## 📝 Script de Correction Automatique

Créez un script pour corriger toutes les données :

```typescript
// scripts/fix-encoding.ts
import { AppDataSource } from '../src/data-source';

async function fixEncoding() {
  await AppDataSource.initialize();
  
  const tables = ['patients', 'users', 'staff', 'consultations'];
  
  for (const table of tables) {
    // Corriger les caractères accentués courants
    await AppDataSource.query(`
      UPDATE ${table}
      SET 
        nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
          COALESCE(nom, ''), 
          '??', 'é'
        ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô')
      WHERE nom LIKE '%??%';
    `);
  }
  
  await AppDataSource.destroy();
}

fixEncoding();
```

Exécutez : `ts-node scripts/fix-encoding.ts`

## ✅ Résumé

1. ✅ Configuration UTF-8 ajoutée dans TypeORM
2. ⚠️ Les données existantes avec "??" doivent être corrigées
3. ✅ Les nouvelles données seront correctement encodées
4. ✅ Redémarrer l'application pour appliquer les changements

