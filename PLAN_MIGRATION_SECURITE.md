# Plan de Migration — CRIT-02 & HIGH-03

Date : 2026-07-03

---

## Migration CRIT-02 : Refresh token localStorage → HttpOnly Cookie

### Vulnérabilité

Le refresh token est stocké dans `localStorage`, le rendant accessible à toute attaque XSS réussie.

### Pourquoi ne pas corriger immédiatement

Modifier le transport du refresh token (JSON body → HttpOnly cookie) impacterait :

- **Frontend Vite/React** : Toutes les fonctions `refreshTokens()`, `handleTokenExpired()`, `localStorage.getItem('refreshToken')`
- **Mobile Flutter** : L'application mobile utilise probablement le même endpoint `/auth/refresh` avec le refresh token dans le body JSON
- **Session management** : Déconnexion, expiration, renewal

### Compatibilité actuelle

Le système fonctionne avec :

- Access token → stocké en mémoire uniquement (`inMemoryAccessToken`) ✅
- Refresh token → stocké dans `localStorage` ❌
- Échange via POST `/auth/refresh` avec `{ refresh_token: "..." }` dans le body

### Plan de migration en 3 phases

#### Phase 1 (J+0 à J+14) : Backend dual-support

```typescript
// auth.controller.ts — supporter les deux modes simultanément
async refresh(@Body() body: { refresh_token?: string }, @Req() req, @Res() res) {
  let refreshToken = body.refresh_token || req.cookies?.refreshToken;

  if (!refreshToken) {
    throw new UnauthorizedException('Refresh token manquant');
  }

  const tokens = await this.auth.refreshTokens(refreshToken);

  // TOUJOURS définir le cookie HttpOnly (nouveau mode)
  res.cookie('refreshToken', tokens.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/auth/refresh',
  });

  // Retourner aussi le refresh_token dans le body (rétrocompatibilité)
  res.json({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken, // ← pour les anciens clients
    token_type: 'Bearer',
    expires_in: 3600,
  });
}
```

#### Phase 2 (J+14 à J+30) : Migration frontend

```typescript
// authUtils.ts — NE PLUS stocker le refresh token en localStorage
export async function refreshTokens(): Promise<boolean> {
  try {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include', // ← envoie le cookie automatiquement
    });

    if (!response.ok) {
      handleTokenExpired();
      return false;
    }

    const data = await response.json();
    setAccessToken(data.access_token);
    // ✅ Le refresh token est maintenant dans un cookie HttpOnly
    // Plus besoin de localStorage.setItem('refreshToken', ...)
    return true;
  } catch (error) {
    handleTokenExpired();
    return false;
  }
}

// Nettoyer le localStorage des anciens refresh tokens
export function migrateFromLocalStorage(): void {
  try {
    localStorage.removeItem('refreshToken');
  } catch {}
}
```

#### Phase 3 (J+30 à J+60) : Suppression mode legacy

- Supprimer `refresh_token` du body de réponse JSON
- Supprimer toute référence à `localStorage.getItem('refreshToken')`
- Mettre à jour la documentation mobile

### Rollback

```bash
git revert <commit-hash>
# Le mode dual-support permet un rollback immédiat
```

---

## Migration HIGH-03 : ACL public-read R2 → Signed URLs

### Vulnérabilité

Les fichiers uploadés sur Cloudflare R2 utilisent ACL `public-read`, rendant les documents médicaux accessibles à toute personne connaissant l'URL.

### Pourquoi ne pas corriger immédiatement

- Les URLs publiques existantes sont déjà stockées en base de données et référencées dans le frontend
- Changer l'ACL rendrait toutes les photos de profil et documents existants inaccessibles
- Nécessite de générer des signed URLs à chaque affichage

### Plan de migration en 2 phases

#### Phase 1 (J+0 à J+14) : Nouveaux uploads en privé

```typescript
// cloudflare-r2.service.ts
async uploadFile(file: Express.Multer.File, folder: string, customFilename?: string): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: this.bucketName,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
    // ✅ Ne plus utiliser ACL: 'public-read'
    // Les nouveaux fichiers sont privés par défaut
  });

  await this.s3Client.send(command);
  return key; // ← stocker la clé en DB, pas l'URL publique
}

// Nouvelle méthode pour générer des signed URLs à la demande
async getSignedUrl(key: string, expiresInSeconds: number = 3600): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: this.bucketName,
    Key: key,
  });
  return await getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
}
```

#### Phase 2 (J+14 à J+30) : Migration des fichiers existants

```bash
# Script de migration (à exécuter une fois)
# 1. Lister tous les objets R2 avec ACL public-read
# 2. Pour chaque objet, retirer l'ACL public-read
# 3. Mettre à jour les références en base de données (stocker la clé au lieu de l'URL)
```

### Impact frontend

```typescript
// Avant : URL publique directe
<img src={profilePhotoUrl} />

// Après : appeler l'API pour obtenir une signed URL temporaire
const { data: { signedUrl } } = await getSignedUrl(photoKey);
<img src={signedUrl} />
```
