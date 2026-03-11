# Migration Manuelle vers Neon

Voici les commandes simples à exécuter pour migrer vos données vers Neon.

## Prérequis

Assurez-vous que PostgreSQL est installé et que `pg_dump` et `psql` sont dans votre PATH.

## Commandes à exécuter

### 1. Exporter depuis PostgreSQL local

Ouvrez PowerShell ou CMD et exécutez :

```powershell
# Définir le mot de passe (remplacez par votre mot de passe)
$env:PGPASSWORD = "votre_mot_de_passe"

# Exporter la base de données
pg_dump -h localhost -U postgres -d appmed_db > backup.sql
```

**Ou si vous préférez entrer le mot de passe manuellement :**

```powershell
pg_dump -h localhost -U postgres -d appmed_db > backup.sql
# Vous serez invité à entrer le mot de passe
```

### 2. Importer dans Neon

```powershell
# Importer dans Neon (remplacez par votre URL Neon)
Get-Content backup.sql | psql "postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require"
```

**Alternative avec cmd.exe :**

```cmd
psql "postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require" < backup.sql
```

## Commandes complètes (copier-coller)

### PowerShell

```powershell
# Étape 1: Export
pg_dump -h localhost -U postgres -d appmed_db > backup.sql

# Étape 2: Import (attendez que l'export soit terminé)
Get-Content backup.sql | psql "postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require"
```

### CMD (Invite de commandes)

```cmd
REM Étape 1: Export
pg_dump -h localhost -U postgres -d appmed_db > backup.sql

REM Étape 2: Import
psql "postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require" < backup.sql
```

## Vérification

Après l'import, connectez-vous à Neon et vérifiez :

```sql
-- Lister les tables
SELECT tablename FROM pg_tables WHERE schemaname = 'public';

-- Compter les lignes dans une table
SELECT COUNT(*) FROM votre_table;
```

## Mise à jour du .env

Après la migration réussie, mettez à jour votre fichier `.env` :

```env
DATABASE_URL=postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require
```

## Problèmes courants

### "pg_dump n'est pas reconnu"
- Installez PostgreSQL depuis [postgresql.org](https://www.postgresql.org/download/windows/)
- Ou ajoutez le chemin PostgreSQL au PATH :
  - Généralement : `C:\Program Files\PostgreSQL\15\bin` (remplacez 15 par votre version)

### "connection refused"
- Vérifiez que PostgreSQL local est démarré
- Vérifiez le port (par défaut 5432)

### "SSL required"
- Assurez-vous que `?sslmode=require` est dans l'URL Neon

