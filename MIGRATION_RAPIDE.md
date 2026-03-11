# 🚀 Guide Rapide : Migration PostgreSQL vers Neon

## Méthode la plus simple (Recommandée)

### Windows PowerShell

```powershell
# 1. Exporter depuis PostgreSQL local
pg_dump -h localhost -U postgres -d appmed_db > backup.sql

# 2. Importer dans Neon (remplacez par votre URL Neon)
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" < backup.sql
```

### Linux/Mac

```bash
# 1. Exporter depuis PostgreSQL local
pg_dump -h localhost -U postgres -d appmed_db > backup.sql

# 2. Importer dans Neon
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" < backup.sql
```

## Utiliser le script automatique

### Windows PowerShell

```powershell
.\scripts\migrate-to-neon.ps1 -NeonUrl "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require"
```

### Linux/Mac

```bash
chmod +x scripts/migrate-to-neon.sh
./scripts/migrate-to-neon.sh "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require"
```

## Étapes détaillées

### 1. Obtenir votre URL Neon

1. Connectez-vous sur [neon.tech](https://neon.tech)
2. Allez dans votre projet → **Connection Details**
3. Copiez l'URL qui ressemble à :
   ```
   postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require
   ```

### 2. Exporter vos données

```bash
# Format SQL (recommandé)
pg_dump -h localhost -U postgres -d appmed_db > backup.sql

# Avec compression (pour grandes bases de données)
pg_dump -h localhost -U postgres -d appmed_db -F c -Z 9 -f backup.dump
```

**Note** : Vous serez invité à entrer le mot de passe PostgreSQL.

### 3. Importer dans Neon

```bash
# Format SQL
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" < backup.sql

# Format dump compressé
pg_restore -d "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" backup.dump
```

### 4. Vérifier la migration

Connectez-vous à Neon et vérifiez que vos tables et données sont présentes :

```sql
-- Lister toutes les tables
SELECT tablename FROM pg_tables WHERE schemaname = 'public';

-- Compter les lignes dans une table
SELECT COUNT(*) FROM votre_table;
```

### 5. Mettre à jour votre .env

```env
DATABASE_URL=postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require
```

### 6. Tester la connexion

```bash
npm run start:dev
```

## ⚠️ Problèmes courants

### "connection refused"
- Vérifiez que votre IP n'est pas bloquée par le firewall Neon
- Vérifiez l'URL de connexion

### "SSL required"
- Assurez-vous que `?sslmode=require` est dans l'URL

### "relation already exists"
- La structure existe déjà, utilisez `--data-only` pour copier uniquement les données :
```bash
pg_dump -h localhost -U postgres -d appmed_db --data-only > data_only.sql
psql "postgresql://user:password@ep-xxx-xxx.region.neon.tech/dbname?sslmode=require" < data_only.sql
```

## 📚 Pour plus de détails

Consultez `NEON_SETUP.md` pour un guide complet avec toutes les options disponibles.

