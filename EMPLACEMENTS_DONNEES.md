# 📍 Emplacements de vos anciennes données

## 🎯 Fichiers de sauvegarde principaux

### 1. **backup_neon.sql** (2.1 MB) ⭐ RECOMMANDÉ
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\backup_neon.sql`
- **Type**: Dump PostgreSQL complet
- **Contenu**: Toutes vos données (schémas, tables, données)
- **Utilisation**: Restaurez avec `.\restore-database.ps1`

### 2. **appmed-backend03.zip**
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\appmed-backend03.zip`
- **Type**: Archive ZIP
- **Action**: Extrayez pour voir le contenu

### 3. **appmed-backend03\12\25.zip**
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\appmed-backend03\12\25.zip`
- **Type**: Archive ZIP (probablement une sauvegarde datée)
- **Action**: Extrayez pour voir le contenu

### 4. **Roaming.zip** (pgAdmin)
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\Roaming.zip`
- **Type**: Configuration pgAdmin (déjà extrait dans `Roaming_extracted`)
- **Contenu**: 
  - `Roaming_extracted\pgAdmin\pgadmin4.db` (192 KB) - Base de données SQLite de pgAdmin
  - Logs et sessions pgAdmin
- **Note**: Ce fichier contient les configurations pgAdmin, pas vos données directement

### 5. **appmed.db** (SQLite)
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\appmed.db`
- **Type**: Base de données SQLite
- **Action**: Vérifiez si cette base contient vos données

## 📂 Dossiers à vérifier

### 1. **appmed-backend03/**
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\appmed-backend03\`
- **Contenu**: Archive extraite du ZIP
- **Action**: Explorez ce dossier pour trouver d'autres sauvegardes

### 2. **Roaming_extracted/**
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\Roaming_extracted\`
- **Contenu**: pgAdmin extrait
- **Action**: Vérifiez `pgAdmin\storage\` pour des sauvegardes

### 3. **exports/**
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\exports\`
- **Contenu**: Fichiers d'export potentiels
- **Action**: Vérifiez ce dossier

### 4. **data/**
- **Emplacement**: `C:\Users\Rufus Mutombo\Downloads\Telegram Desktop\appmed-backend\data\`
- **Contenu**: Données potentielles
- **Action**: Explorez ce dossier

## 🔍 Comment chercher vous-même

### Méthode 1: Recherche par extension
```powershell
# Dans PowerShell, depuis le dossier du projet:
Get-ChildItem -Recurse -File | Where-Object { 
    $_.Extension -in @('.sql', '.dump', '.backup', '.bak', '.db', '.sqlite') 
} | Select-Object FullName, Length, LastWriteTime
```

### Méthode 2: Recherche par nom
```powershell
# Chercher les fichiers contenant "backup", "dump", "export"
Get-ChildItem -Recurse -File | Where-Object { 
    $_.Name -like "*backup*" -or 
    $_.Name -like "*dump*" -or 
    $_.Name -like "*export*" 
} | Select-Object FullName, Length
```

### Méthode 3: Recherche par taille (fichiers volumineux)
```powershell
# Fichiers de plus de 1 MB
Get-ChildItem -Recurse -File | Where-Object { 
    $_.Length -gt 1MB 
} | Select-Object FullName, @{Name="Size(MB)";Expression={[math]::Round($_.Length/1MB,2)}} | Sort-Object "Size(MB)" -Descending
```

## ✅ Actions recommandées

1. **Commencez par**: `backup_neon.sql` (le plus probable)
2. **Vérifiez**: Les fichiers ZIP (`appmed-backend03.zip`, `appmed-backend03\12\25.zip`)
3. **Explorez**: Le dossier `appmed-backend03\` si extrait
4. **Vérifiez**: `appmed.db` (SQLite) si vous avez utilisé SQLite avant

## 🚀 Restauration

Une fois que vous avez trouvé votre fichier de sauvegarde:

1. Si c'est un fichier `.sql`:
   ```powershell
   .\restore-database.ps1
   ```

2. Si c'est un fichier `.dump`:
   ```powershell
   $env:PGPASSWORD = "votre_mot_de_passe"
   & "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" -h localhost -p 5432 -U postgres -d appmed_db -v "chemin\vers\fichier.dump"
   ```

3. Si c'est un fichier ZIP:
   - Extrayez-le d'abord
   - Cherchez les fichiers `.sql` ou `.dump` à l'intérieur
   - Utilisez la méthode appropriée ci-dessus




