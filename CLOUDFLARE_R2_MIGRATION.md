# Migration vers Cloudflare R2 - Gestion des fichiers

Ce guide explique comment migrer la gestion des fichiers (photos de profil et fichiers d'examens) vers Cloudflare R2 au lieu du stockage local.

## 📋 Prérequis

### 1. Configuration Cloudflare R2

1. **Créer un compte Cloudflare** (si pas déjà fait)
2. **Activer R2** dans le dashboard Cloudflare
3. **Créer un bucket** :
   - Nom suggéré : `mediqora-files`
   - Région : Auto (recommandé pour R2)
4. **Créer un token API** :
   - Aller dans "R2" > "Manage API tokens"
   - Créer un token avec permissions "Object Read & Write"
   - Noter :
     - Account ID
     - Access Key ID
     - Secret Access Key

### 2. Configuration CORS (si nécessaire)

Dans le dashboard R2 > bucket > Settings > CORS Policy :

```json
[
  {
    "AllowedOrigins": ["https://votredomaine.com", "http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3000
  }
]
```

## ⚙️ Configuration

### Variables d'environnement

Ajouter dans votre `.env` (ou variables Railway/Render) :

```env
# Cloudflare R2
CLOUDFLARE_ACCOUNT_ID=votre_account_id
CLOUDFLARE_ACCESS_KEY_ID=votre_access_key_id
CLOUDFLARE_SECRET_ACCESS_KEY=votre_secret_access_key
CLOUDFLARE_R2_BUCKET_NAME=mediqora-files
```

### Installation des dépendances

```bash
npm install @aws-sdk/client-s3 multer-s3
```

## 🚀 Migration

### Étape 1 : Configuration

1. Ajouter les variables d'environnement
2. Redémarrer l'application pour valider la configuration

### Étape 2 : Migration des fichiers existants

⚠️ **IMPORTANT** : Faire une sauvegarde complète de la base de données avant la migration.

```bash
# Migrer tous les fichiers vers R2
npm run migrate:files
```

Ce script va :
- Uploader tous les fichiers locaux vers R2
- Mettre à jour les URLs en base de données
- Supprimer les fichiers locaux

### Étape 3 : Vérification

Après migration :
1. Vérifier que les photos de profil s'affichent correctement
2. Tester l'upload de nouveaux fichiers
3. Vérifier les fichiers d'examens

## 📁 Structure R2

Les fichiers seront organisés ainsi dans le bucket :

```
mediqora-files/
├── staff-photos/          # Photos de profil staff
│   ├── 1640995200000-abc123.jpg
│   └── 1640995300000-def456.png
├── profile-photos/        # Photos de profil structures
│   ├── 1640995400000-ghi789.jpg
│   └── 1640995500000-jkl012.webp
└── examens/               # Fichiers d'examens
    ├── 1640995600000-mno345.pdf
    ├── 1640995700000-pqr678.jpg
    └── 1640995800000-stu901.png
```

## 🔧 Utilisation

### Upload de photos de profil (Staff)

```typescript
// Via API
POST /staff/me/photo
Content-Type: multipart/form-data

{
  photo: <fichier>
}
```

### Upload de photos de profil (Structure)

```typescript
// Via API
POST /users/:id/profile-photo
Content-Type: multipart/form-data

{
  photo: <fichier>
}
```

### Upload de fichiers d'examens

```typescript
// Via API
POST /examens/:id/fichiers
Content-Type: multipart/form-data

{
  fichier: <fichier>,
  description: "Optionnel"
}
```

## 🔒 Sécurité

- **Validation stricte** des types MIME et tailles de fichiers
- **ACL publique** pour les fichiers (nécessaire pour l'accès direct)
- **URLs signées** possibles pour contenu sensible (optionnel)
- **Audit trail** pour tous les uploads/suppressions

## 🛠️ Dépannage

### Erreur "Configuration Cloudflare R2 manquante"

Vérifier que toutes les variables d'environnement sont définies.

### Erreur "Access Denied"

Vérifier les permissions du token API R2.

### Erreur "Bucket does not exist"

Vérifier le nom du bucket dans la configuration.

### Fichiers ne s'affichent pas

1. Vérifier l'ACL des objets (doivent être public-read)
2. Vérifier la configuration CORS
3. Vérifier les URLs dans la base de données

## 📊 Avantages de R2

- **Performances** : CDN intégré Cloudflare
- **Coût** : 0.015$/GB/mois (très compétitif)
- **Fiabilité** : Haute disponibilité
- **Évolutivité** : Pas de limite de stockage
- **Sécurité** : Chiffrement au repos et en transit

## 🔄 Rollback (si nécessaire)

Si problème après migration :

1. Restaurer la sauvegarde de base de données
2. Remettre les fichiers dans `uploads/` local
3. Désactiver temporairement le module R2 dans `app.module.ts`

## 📞 Support

En cas de problème, vérifier :
1. Logs de l'application (`npm run start:dev`)
2. Dashboard Cloudflare R2
3. Variables d'environnement