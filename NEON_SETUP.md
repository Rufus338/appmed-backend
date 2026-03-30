# Configuration de Neon Database

Ce guide vous explique comment connecter votre application à Neon, un service PostgreSQL serverless.

## Étapes de configuration

### 1. Créer un compte et une base de données sur Neon

1. Allez sur [neon.tech](https://neon.tech)
2. Créez un compte ou connectez-vous
3. Créez un nouveau projet
4. Créez une nouvelle base de données dans votre projet

### 2. Obtenir l'URL de connexion

1. Dans le dashboard Neon, allez dans l'onglet **Connection Details**
2. Copiez l'URL de connexion qui ressemble à :
   ```
   postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require
   ```

### 3. Configurer votre fichier .env

Ouvrez votre fichier `.env` (créez-le à partir de `env.example` si nécessaire) et ajoutez :

```env
# Option recommandée : Utiliser DATABASE_URL (format Neon)
DATABASE_URL=postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require
```

**Important** : Assurez-vous que l'URL contient `?sslmode=require` à la fin pour activer SSL.

### 4. Alternative : Variables individuelles

Si vous préférez utiliser des variables individuelles, vous pouvez extraire les informations de l'URL :

```env
DATABASE_HOST=ep-xxx-xxx.region.neon.tech
DATABASE_PORT=5432
DATABASE_USERNAME=votre_username
DATABASE_PASSWORD=votre_password
DATABASE_NAME=votre_dbname
DATABASE_SSL=true
```

### 5. Tester la connexion

Démarrez votre application :

```bash
npm run start:dev
```

L'application devrait se connecter automatiquement à Neon. Si vous voyez des erreurs de connexion, vérifiez :

- ✅ L'URL de connexion est correcte
- ✅ `?sslmode=require` est présent dans l'URL
- ✅ Les identifiants sont corrects
- ✅ Votre IP n'est pas bloquée par le firewall Neon (si activé)

## Migration des données existantes

Si vous avez déjà des données dans une base de données PostgreSQL locale, voici plusieurs méthodes pour les migrer vers Neon :

### 📋 Prérequis

Avant de commencer, assurez-vous d'avoir :
- ✅ PostgreSQL installé localement avec `pg_dump` et `psql`
- ✅ L'URL de connexion Neon (avec `?sslmode=require`)
- ✅ Les identifiants de votre base de données locale

### Méthode 1 : pg_dump et psql (Recommandée pour données complètes)

Cette méthode copie toutes les données, schémas, index, contraintes, etc.

#### Étape 1 : Exporter depuis PostgreSQL local

```bash
# Windows PowerShell
pg_dump -h localhost -U postgres -d appmed_db -F c -f backup.dump

# Ou en format SQL (plus facile à lire)
pg_dump -h localhost -U postgres -d appmed_db > backup.sql

# Si vous avez besoin de spécifier le port
pg_dump -h localhost -p 5432 -U postgres -d appmed_db > backup.sql
```

**Note** : Vous serez invité à entrer le mot de passe PostgreSQL.

#### Étape 2 : Importer dans Neon

```bash
# Format dump binaire (.dump)
pg_restore -d "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" backup.dump

# Format SQL (.sql)
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" < backup.sql
```

**Alternative avec variables d'environnement** :

```bash
# Windows PowerShell
$env:PGPASSWORD="votre_password_neon"
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" -f backup.sql
```

### Méthode 2 : pg_dump avec options avancées

Pour un contrôle plus fin sur ce qui est exporté :

```bash
# Exporter uniquement les données (sans le schéma)
pg_dump -h localhost -U postgres -d appmed_db --data-only > data_only.sql

# Exporter uniquement le schéma (sans les données)
pg_dump -h localhost -U postgres -d appmed_db --schema-only > schema_only.sql

# Exporter avec compression
pg_dump -h localhost -U postgres -d appmed_db -F c -Z 9 -f backup_compressed.dump
```

### Méthode 3 : Utiliser les migrations TypeORM (Recommandée pour structure)

Si vous utilisez TypeORM migrations, cette méthode recrée la structure mais **ne copie pas les données** :

#### Étape 1 : Configurer temporairement Neon dans .env

```env
# Temporairement, utilisez Neon pour les migrations
DATABASE_URL=postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require
```

#### Étape 2 : Exécuter les migrations

```bash
npm run migration:run
```

#### Étape 3 : Copier les données séparément

Après avoir créé la structure, utilisez la Méthode 1 pour copier uniquement les données :

```bash
# Exporter uniquement les données depuis PostgreSQL local
pg_dump -h localhost -U postgres -d appmed_db --data-only --inserts > data_only.sql

# Importer dans Neon
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" < data_only.sql
```

### Méthode 4 : Script de migration personnalisé

Créez un script Node.js pour migrer les données table par table (utile pour grandes bases de données) :

```bash
# Utiliser le script fourni (voir section suivante)
node scripts/migrate-to-neon.js
```

### 🔧 Script de migration automatique

Un script PowerShell est disponible pour automatiser la migration :

```powershell
# Windows PowerShell
.\scripts\migrate-to-neon.ps1
```

### ⚠️ Points importants

1. **Ordre des migrations** :
   - D'abord créer la structure (migrations TypeORM ou `--schema-only`)
   - Ensuite copier les données (`--data-only`)

2. **Contraintes de clés étrangères** :
   - Si vous avez des erreurs de contraintes, exportez avec `--disable-triggers` :
   ```bash
   pg_dump -h localhost -U postgres -d appmed_db --disable-triggers > backup.sql
   ```

3. **Tables spécifiques** :
   - Pour migrer seulement certaines tables :
   ```bash
   pg_dump -h localhost -U postgres -d appmed_db -t table1 -t table2 > partial_backup.sql
   ```

4. **Vérification** :
   - Après migration, vérifiez le nombre de lignes :
   ```sql
   -- Dans Neon
   SELECT schemaname, tablename, n_tup_ins - n_tup_del as row_count 
   FROM pg_stat_user_tables 
   ORDER BY tablename;
   ```

### 🐛 Résolution de problèmes

**Erreur : "connection refused"**
- Vérifiez que votre IP n'est pas bloquée par le firewall Neon
- Vérifiez l'URL de connexion

**Erreur : "SSL required"**
- Assurez-vous que `?sslmode=require` est dans l'URL

**Erreur : "permission denied"**
- Vérifiez les permissions de l'utilisateur Neon
- Assurez-vous que l'utilisateur a les droits nécessaires

**Erreur : "relation already exists"**
- La structure existe déjà, utilisez `--data-only` pour copier uniquement les données

## Sécurité

- ⚠️ **Ne commitez jamais** votre fichier `.env` dans Git
- ✅ Utilisez des variables d'environnement pour les secrets
- ✅ Activez SSL (`sslmode=require`) pour toutes les connexions
- ✅ Utilisez des mots de passe forts pour votre base de données Neon

## Support

Pour plus d'informations sur Neon :
- Documentation : [neon.tech/docs](https://neon.tech/docs)
- Support : [neon.tech/support](https://neon.tech/support)

