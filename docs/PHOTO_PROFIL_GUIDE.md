# 📸 Guide - Gestion Photo de Profil Staff

## Résumé

Les membres du staff peuvent maintenant uploader et gérer leur photo de profil via l'API. Le système utilise Multer pour gérer l'upload de fichiers avec validation stricte des formats et tailles.

## ✅ Fonctionnalités Implémentées

### 1. Upload de Photo
- **Endpoint**: `POST /staff/:id/photo`
- **Règle d'accès**: **Self-only** (chaque staff ne peut uploader que sa propre photo)
- **Formats acceptés**: JPEG, JPG, PNG, WebP
- **Taille maximale**: 5 MB
- **Stockage**: `./uploads/staff-photos/`
- **Nom du fichier**: `staff-{timestamp}-{random}.{ext}`

### 2. Suppression de Photo
- **Endpoint**: `DELETE /staff/:id/photo`
- **Règle d'accès**: **Self-only**
- **Action**: Met `photoUrl` à `null` dans la base de données

### 3. Affichage de Photo
- Le champ `photoUrl` est exposé dans `StaffResponseDto`
- Format: `/uploads/staff-photos/{filename}`

## 📋 Utilisation via Swagger

### Test complet via `http://localhost:3000/api/docs`

#### Scénario 1: Upload de Photo

1. **Login en tant que staff**
   ```
   POST /staff/login
   Body: { "email": "staff@example.com", "password": "..." }
   → Récupérer le token JWT
   ```

2. **Upload de photo**
   ```
   POST /staff/{id}/photo
   Headers: { "Authorization": "Bearer {token}" }
   Body: form-data
     - photo: [sélectionner un fichier image]
   
   ✅ Réponse 200:
   {
     "message": "Photo de profil uploadée avec succès",
     "data": {
       "id": 1,
       "nom": "Martin",
       "email": "staff@example.com",
       "photoUrl": "/uploads/staff-photos/staff-1699876543210-987654321.jpg",
       ...
     }
   }
   ```

3. **Vérifier le profil**
   ```
   GET /staff/me
   → Le champ photoUrl contient l'URL de la photo
   ```

#### Scénario 2: Essayer d'uploader pour un autre staff (Doit échouer)

```
POST /staff/{autre_id}/photo
Headers: { "Authorization": "Bearer {token_staff_A}" }

❌ Réponse 403:
{
  "statusCode": 403,
  "message": "Vous ne pouvez modifier que votre propre photo de profil"
}
```

#### Scénario 3: Suppression de Photo

```
DELETE /staff/{id}/photo
Headers: { "Authorization": "Bearer {token}" }

✅ Réponse 200:
{
  "message": "Photo de profil supprimée avec succès",
  "data": {
    "id": 1,
    "nom": "Martin",
    "photoUrl": null,
    ...
  }
}
```

## 🛡️ Règles de Sécurité

### Validation des Fichiers
- **Types MIME autorisés**: 
  - `image/jpeg`
  - `image/jpg`
  - `image/png`
  - `image/webp`
- **Taille max**: 5 MB (5 × 1024 × 1024 bytes)
- **Validation**: Côté serveur via Multer fileFilter

### Contrôle d'Accès
- ✅ **Self-only**: Un staff ne peut modifier que sa propre photo
- ❌ **Autre staff**: Retourne 403 Forbidden
- ❌ **Non authentifié**: Retourne 401 Unauthorized
- ✅ **Vérification**: Le service compare `staffId` avec `requestingStaffId`

## 📁 Structure des Fichiers

```
appmed-backend/
├── uploads/
│   └── staff-photos/
│       ├── .gitkeep
│       ├── staff-1699876543210-987654321.jpg
│       └── staff-1699876588432-123456789.png
├── src/
│   └── staff/
│       ├── staff.controller.ts (endpoints photo)
│       ├── staff.service.ts (logique métier)
│       ├── staff.entity.ts (champ photoUrl)
│       └── dto/
│           └── staff-response.dto.ts (expose photoUrl)
```

## 🔧 Configuration Technique

### Multer Configuration

```typescript
FileInterceptor('photo', {
  storage: diskStorage({
    destination: './uploads/staff-photos',
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      const ext = path.extname(file.originalname);
      cb(null, `staff-${uniqueSuffix}${ext}`);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowedMimeTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new BadRequestException('...'), false);
    }
  },
})
```

### Service Methods

#### `updatePhoto(staffId, photoUrl, requestingStaffId)`
- Vérifie self-only: `staffId === requestingStaffId`
- Met à jour `staff.photoUrl`
- Retourne `StaffResponseDto`

#### `deletePhoto(staffId, requestingStaffId)`
- Vérifie self-only
- Met `staff.photoUrl = null`
- Retourne `StaffResponseDto`

## 📸 Exemples de Requêtes

### cURL - Upload Photo

```bash
curl -X POST http://localhost:3000/staff/1/photo \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "photo=@/path/to/photo.jpg"
```

### cURL - Supprimer Photo

```bash
curl -X DELETE http://localhost:3000/staff/1/photo \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### JavaScript/TypeScript (Fetch)

```typescript
// Upload photo
const formData = new FormData();
formData.append('photo', fileInput.files[0]);

const response = await fetch(`http://localhost:3000/staff/${staffId}/photo`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
  },
  body: formData,
});

const result = await response.json();
console.log(result.data.photoUrl); // "/uploads/staff-photos/staff-..."
```

## ⚠️ Gestion des Erreurs

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Seuls les fichiers JPEG, PNG et WebP sont autorisés"
}
```
**Causes**:
- Format de fichier non autorisé
- Fichier trop volumineux (> 5 MB)
- Aucun fichier fourni

### 403 Forbidden
```json
{
  "statusCode": 403,
  "message": "Vous ne pouvez modifier que votre propre photo de profil"
}
```
**Causes**:
- Tentative de modifier la photo d'un autre staff
- Vérification self-only échouée

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Staff non trouvé"
}
```
**Causes**:
- ID de staff invalide ou inexistant

## 🎯 Cas d'Usage Frontend

### React Example - Component Upload

```typescript
import React, { useState } from 'react';

function StaffPhotoUploader({ staffId, token }) {
  const [uploading, setUploading] = useState(false);
  const [photoUrl, setPhotoUrl] = useState(null);

  const handleUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    // Validation côté client
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Format non autorisé');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Fichier trop volumineux (max 5 MB)');
      return;
    }

    setUploading(true);

    const formData = new FormData();
    formData.append('photo', file);

    try {
      const response = await fetch(`/staff/${staffId}/photo`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message);
      }

      const result = await response.json();
      setPhotoUrl(result.data.photoUrl);
      alert('Photo uploadée avec succès !');
    } catch (error) {
      alert('Erreur: ' + error.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      {photoUrl && (
        <img 
          src={`http://localhost:3000${photoUrl}`} 
          alt="Photo de profil" 
          style={{ width: 150, height: 150, borderRadius: '50%' }}
        />
      )}
      <input 
        type="file" 
        accept="image/jpeg,image/jpg,image/png,image/webp"
        onChange={handleUpload}
        disabled={uploading}
      />
      {uploading && <span>Upload en cours...</span>}
    </div>
  );
}
```

## 📝 Notes Importantes

### Production
1. **Serveur de fichiers**: En production, servir les fichiers via Nginx ou CDN
2. **Compression**: Considérer la compression d'images côté serveur
3. **Nettoyage**: Implémenter un cron job pour supprimer les anciennes photos
4. **Backup**: Inclure le dossier uploads dans les sauvegardes

### .gitignore
Ajouter à `.gitignore`:
```
uploads/staff-photos/*
!uploads/staff-photos/.gitkeep
```

### Servir les fichiers statiques
Dans `main.ts`:
```typescript
app.useStaticAssets(join(__dirname, '..', 'uploads'), {
  prefix: '/uploads/',
});
```

## ✅ Checklist de Test

- [ ] Upload photo JPEG (< 5 MB) → Succès
- [ ] Upload photo PNG → Succès
- [ ] Upload photo WebP → Succès
- [ ] Upload fichier > 5 MB → Erreur 400
- [ ] Upload PDF ou autre format → Erreur 400
- [ ] Upload sans fichier → Erreur 400
- [ ] Upload pour son propre compte → Succès
- [ ] Upload pour un autre staff → Erreur 403
- [ ] Suppression de sa photo → Succès
- [ ] Suppression photo d'un autre → Erreur 403
- [ ] Vérifier photoUrl dans GET /staff/me
- [ ] Vérifier photoUrl dans GET /staff/:id

## 🚀 Déploiement

1. **Créer le dossier uploads** (déjà fait):
   ```bash
   mkdir -p uploads/staff-photos
   ```

2. **Permissions** (Linux/Mac):
   ```bash
   chmod 755 uploads/staff-photos
   ```

3. **Tester via Swagger**: `http://localhost:3000/api/docs`

4. **Vérifier les fichiers uploadés**:
   ```bash
   ls -lh uploads/staff-photos/
   ```

---

**Auteur**: Implémentation complète avec validation stricte et sécurité self-only  
**Date**: 2024-01-15  
**Version**: 1.0.0  
**Status**: ✅ Prêt pour production

