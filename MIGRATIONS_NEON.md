# Migrations avec Neon - Créer des Tables

## ✅ Réponse Rapide

**Oui, c'est exactement pareil qu'avec PostgreSQL local !** 

Le processus est identique : vous créez votre entité TypeORM, générez une migration, et l'exécutez. Neon fonctionne exactement comme PostgreSQL.

## 🔄 Processus Identique

### Avec PostgreSQL Local (avant)
```typescript
// 1. Créer l'entité
@Entity()
export class MaNouvelleTable { ... }

// 2. Si synchronize: true → Tables créées automatiquement
// OU
// 2. Générer migration → npm run migration:generate
// 3. Exécuter migration → npm run migration:run
```

### Avec Neon (maintenant)
```typescript
// 1. Créer l'entité (IDENTIQUE)
@Entity()
export class MaNouvelleTable { ... }

// 2. Générer migration → npm run migration:generate
// 3. Exécuter migration → npm run migration:run
// ✅ Les tables sont créées dans Neon exactement comme avant !
```

## 📋 Étapes Détaillées

### Étape 1 : Créer votre Entité

Créez votre fichier d'entité comme d'habitude :

```typescript
// src/ma-nouvelle-table/ma-nouvelle-table.entity.ts
import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('ma_nouvelle_table')
export class MaNouvelleTable {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  nom: string;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
}
```

### Étape 2 : Ajouter l'Entité au Module

```typescript
// src/ma-nouvelle-table/ma-nouvelle-table.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MaNouvelleTable } from './ma-nouvelle-table.entity';
import { MaNouvelleTableService } from './ma-nouvelle-table.service';

@Module({
  imports: [TypeOrmModule.forFeature([MaNouvelleTable])],
  providers: [MaNouvelleTableService],
  exports: [MaNouvelleTableService],
})
export class MaNouvelleTableModule {}
```

### Étape 3 : Générer la Migration

```bash
npm run migration:generate -- src/migrations/CreateMaNouvelleTable
```

Cette commande va :
- ✅ Comparer vos entités avec le schéma actuel dans Neon
- ✅ Générer automatiquement le fichier de migration SQL
- ✅ Créer le fichier dans `src/migrations/`

### Étape 4 : Vérifier la Migration Générée

Le fichier généré ressemblera à :

```typescript
// src/migrations/1765300000000-CreateMaNouvelleTable.ts
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateMaNouvelleTable1765300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "ma_nouvelle_table" (
        "id" SERIAL NOT NULL,
        "nom" character varying NOT NULL,
        "description" character varying,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ma_nouvelle_table" PRIMARY KEY ("id")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "ma_nouvelle_table"`);
  }
}
```

### Étape 5 : Exécuter la Migration sur Neon

```bash
npm run migration:run
```

Cette commande va :
- ✅ Se connecter à Neon (via DATABASE_URL)
- ✅ Exécuter toutes les migrations en attente
- ✅ Créer la table dans Neon
- ✅ Enregistrer la migration dans la table `migrations`

## 🎯 Différences avec PostgreSQL Local

### Aucune Différence dans le Code !

| Aspect | PostgreSQL Local | Neon |
|--------|------------------|------|
| **Création d'entité** | ✅ Identique | ✅ Identique |
| **Génération migration** | ✅ Identique | ✅ Identique |
| **Exécution migration** | ✅ Identique | ✅ Identique |
| **Syntaxe SQL** | ✅ PostgreSQL | ✅ PostgreSQL (même chose) |
| **TypeORM** | ✅ Fonctionne | ✅ Fonctionne |

### Seule Différence : La Connexion

**Avant (PostgreSQL local)** :
```env
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=***REMOVED***
DATABASE_NAME=appmed_db
```

**Maintenant (Neon)** :
```env
DATABASE_URL=postgresql://neondb_owner:password@ep-xxx.neon.tech/neondb?sslmode=require
```

**Mais TypeORM utilise la même configuration !** Il se connecte simplement à Neon au lieu de localhost.

## 🔍 Vérifier que ça Fonctionne

### 1. Vérifier dans Neon Dashboard

1. Allez sur [console.neon.tech](https://console.neon.tech)
2. Ouvrez votre projet
3. Allez dans l'onglet **"SQL Editor"**
4. Exécutez :

```sql
-- Voir toutes les tables
SELECT tablename FROM pg_tables WHERE schemaname = 'public';

-- Voir la structure de votre nouvelle table
\d ma_nouvelle_table

-- Ou avec SQL
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'ma_nouvelle_table';
```

### 2. Vérifier dans votre Application

```typescript
// Dans votre service
async findAll() {
  return this.maNouvelleTableRepo.find();
  // ✅ Fonctionne exactement comme avec PostgreSQL local !
}
```

## ⚠️ Points Importants

### 1. `synchronize: false` (Recommandé)

Votre configuration a `synchronize: false`, ce qui est **correct pour la production** :

- ✅ **Avantage** : Contrôle total sur les migrations
- ✅ **Sécurité** : Pas de modifications automatiques
- ✅ **Traçabilité** : Toutes les modifications sont dans les fichiers de migration

**Ne changez PAS `synchronize` à `true` en production !**

### 2. Migrations en Ordre

Les migrations s'exécutent dans l'ordre chronologique (timestamp) :
- `1733500000000-CreateSubscriptionTable.ts` (exécutée en premier)
- `1765200000000-AddPaymentProviderToSubscription.ts` (exécutée après)

### 3. Rollback de Migration

Si vous devez annuler une migration :

```bash
# TypeORM ne supporte pas le rollback automatique
# Vous devez créer une migration manuelle pour annuler
npm run migration:generate -- src/migrations/RevertMaNouvelleTable
```

Puis dans le fichier généré, ajoutez le code pour supprimer la table.

## 🚀 Workflow Complet

```bash
# 1. Créer/modifier votre entité
# src/ma-table/ma-table.entity.ts

# 2. Générer la migration
npm run migration:generate -- src/migrations/CreateMaTable

# 3. Vérifier le fichier généré
# src/migrations/XXXXXX-CreateMaTable.ts

# 4. Exécuter sur Neon
npm run migration:run

# 5. Vérifier dans Neon Dashboard
# ✅ Table créée !
```

## 📝 Exemple Complet

### Créer une Table "Produits"

```typescript
// 1. Entité
@Entity('produits')
export class Produit {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  nom: string;

  @Column('decimal', { precision: 10, scale: 2 })
  prix: number;

  @Column({ default: true })
  actif: boolean;
}
```

```bash
# 2. Générer migration
npm run migration:generate -- src/migrations/CreateProduitsTable

# 3. Exécuter
npm run migration:run
```

```sql
-- 4. Vérifier dans Neon SQL Editor
SELECT * FROM produits;
```

## ✅ Résumé

**Avec Neon, c'est EXACTEMENT pareil qu'avec PostgreSQL local :**

1. ✅ Créez vos entités TypeORM normalement
2. ✅ Générez les migrations avec `npm run migration:generate`
3. ✅ Exécutez les migrations avec `npm run migration:run`
4. ✅ Les tables sont créées dans Neon automatiquement

**La seule différence** : Vous vous connectez à Neon au lieu de localhost, mais TypeORM gère tout de la même manière !

🎉 **Votre workflow de développement reste identique !**

