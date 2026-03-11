# 🚀 GUIDE : Générer la migration avec TypeORM CLI

## 📋 Préparation

### Étape 1 : Vérifier que vos entities sont à jour

Les fichiers suivants ont été modifiés et doivent refléter la nouvelle structure :

✅ `src/hospitalization/hospitalization-followup.entity.ts`
- `notes` : `NOT NULL` (obligatoire)
- `dateTime` : `NULL` (optionnel)
- `type` : `NULL` (optionnel)

### Étape 2 : S'assurer que la base de données est accessible

Vérifiez votre fichier `.env` :

```env
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=***REMOVED***
DATABASE_NAME=appmed_db
```

---

## 🎯 MÉTHODE 1 : Générer automatiquement la migration

TypeORM va comparer votre entity avec la structure actuelle de la base de données et générer automatiquement les commandes SQL nécessaires.

### Commande :

```bash
npm run migration:generate -- src/migrations/UpdateFollowupRequiredFields
```

### Ce qui va se passer :

1. TypeORM se connecte à votre base de données
2. Compare la structure actuelle avec vos entities
3. Détecte les différences
4. Génère un fichier migration dans `src/migrations/`
5. Le fichier contient les méthodes `up()` et `down()`

### Exemple de sortie attendue :

```
Migration /src/migrations/1705234567890-UpdateFollowupRequiredFields.ts has been generated successfully.
```

---

## 📝 MÉTHODE 2 : Créer manuellement la migration

Si la génération automatique ne fonctionne pas, créez la migration manuellement :

```bash
npm run typeorm -- migration:create src/migrations/UpdateFollowupRequiredFields
```

Ensuite, éditez le fichier créé et ajoutez le code SQL.

---

## ⚙️ Contenu de la migration générée

Le fichier généré ressemblera à ceci :

```typescript
import { MigrationInterface, QueryRunner } from "typeorm";

export class UpdateFollowupRequiredFields1705234567890 implements MigrationInterface {
    name = 'UpdateFollowupRequiredFields1705234567890'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Remplir les notes vides avant de les rendre obligatoires
        await queryRunner.query(`
            UPDATE hospitalization_followup 
            SET notes = 'Suivi enregistré sans notes détaillées' 
            WHERE notes IS NULL OR notes = ''
        `);

        // Modifier les colonnes
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "notes" SET NOT NULL
        `);
        
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "dateTime" DROP NOT NULL
        `);
        
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "type" DROP NOT NULL
        `);
        
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "type" SET DEFAULT 'ROUTINE'
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Annuler les modifications
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "type" DROP DEFAULT
        `);
        
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "type" SET NOT NULL
        `);
        
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "dateTime" SET NOT NULL
        `);
        
        await queryRunner.query(`
            ALTER TABLE "hospitalization_followup" 
            ALTER COLUMN "notes" DROP NOT NULL
        `);
    }
}
```

---

## ▶️ Exécuter la migration

Une fois la migration générée, exécutez-la :

```bash
npm run migration:run
```

### Sortie attendue :

```
query: SELECT * FROM "typeorm_migrations" "typeorm_migrations" ORDER BY "id" DESC
query: BEGIN TRANSACTION
Migration UpdateFollowupRequiredFields1705234567890 has been executed successfully.
query: COMMIT
```

---

## ⏮️ Annuler la migration (si nécessaire)

Si vous devez revenir en arrière :

```bash
npm run typeorm -- migration:revert -d src/data-source.ts
```

---

## 🔧 Dépannage

### Erreur : "Cannot find module 'src/data-source'"

**Solution :** Le fichier `src/data-source.ts` a été créé pour vous. Assurez-vous qu'il existe.

### Erreur : "No changes in database schema were found"

**Cause :** La base de données a déjà la même structure que vos entities.

**Solutions :**
1. Vérifiez que vos entities sont bien modifiées
2. La migration a peut-être déjà été appliquée
3. Utilisez la méthode manuelle (MÉTHODE 2)

### Erreur : "column notes contains null values"

**Solution :** Modifiez la migration pour d'abord remplir les notes vides :

```typescript
public async up(queryRunner: QueryRunner): Promise<void> {
    // IMPORTANT: Ajouter AVANT ALTER COLUMN SET NOT NULL
    await queryRunner.query(`
        UPDATE hospitalization_followup 
        SET notes = 'Suivi enregistré sans notes détaillées' 
        WHERE notes IS NULL OR notes = ''
    `);
    
    // Ensuite seulement
    await queryRunner.query(`
        ALTER TABLE "hospitalization_followup" 
        ALTER COLUMN "notes" SET NOT NULL
    `);
}
```

### Erreur de connexion à la base de données

**Vérifiez :**
1. PostgreSQL est démarré
2. Les credentials dans `.env` sont corrects
3. La base de données `appmed_db` existe

```bash
# Tester la connexion
psql -U postgres -d appmed_db -c "\dt"
```

---

## ✅ Vérification post-migration

Après avoir exécuté la migration :

### 1. Vérifier la structure

```sql
\d hospitalization_followup
```

### 2. Vérifier les données

```sql
SELECT COUNT(*) FROM hospitalization_followup WHERE notes IS NULL;
-- Résultat attendu: 0
```

### 3. Tester la création

Créez un suivi de test via votre API et vérifiez qu'il fonctionne.

---

## 📊 Résumé des commandes

```bash
# 1. Générer la migration (automatique)
npm run migration:generate -- src/migrations/UpdateFollowupRequiredFields

# 2. Créer la migration (manuelle)
npm run typeorm -- migration:create src/migrations/UpdateFollowupRequiredFields

# 3. Exécuter la migration
npm run migration:run

# 4. Voir le statut des migrations
npm run typeorm -- migration:show -d src/data-source.ts

# 5. Annuler la dernière migration
npm run typeorm -- migration:revert -d src/data-source.ts
```

---

## 🎯 Workflow recommandé

1. **Développement :**
   ```bash
   # Générer la migration
   npm run migration:generate -- src/migrations/UpdateFollowupRequiredFields
   
   # Vérifier le fichier généré
   # Modifier si nécessaire (ajouter UPDATE pour notes vides)
   
   # Exécuter
   npm run migration:run
   ```

2. **Production :**
   ```bash
   # D'abord, faire une sauvegarde
   pg_dump -U postgres appmed_db > backup_$(date +%Y%m%d).sql
   
   # Puis exécuter la migration
   npm run migration:run
   
   # Vérifier
   psql -U postgres -d appmed_db -c "\d hospitalization_followup"
   ```

---

**Avantages de cette méthode :**
- ✅ Historique des migrations versionnées
- ✅ Possibilité de rollback
- ✅ Synchronisation facile entre environnements
- ✅ Génération automatique du SQL
- ✅ Traçabilité complète

**Date de création :** 14 janvier 2025





