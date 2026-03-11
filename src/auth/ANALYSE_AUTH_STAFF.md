# 📋 Analyse de l'Authentification Staff

## ✅ État Actuel

### 1. **Endpoint `auth/unified-login`** ✅ DÉTECTION AUTOMATIQUE USER/STAFF (NOUVEAU SYSTÈME UNIQUEMENT)
- **Services utilisés** : 
  - **Staff (nouveau système)** : `AuthSecureService.login()` → `Identity` + `StaffMembership`
  - **User** : `AuthService.login()` → User standard
- **Workflow de détection** :
  1. **Tentative 1** : Essaie `AuthSecureService.login()` (nouveau système pour staff)
     - Si succès → Staff avec nouveau système (Identity + StaffMembership)
     - Retourne `tempToken` + `availableStructures` → nécessite `select-structure`
  2. **Tentative 2** : Si échec, utilise `AuthService.login()` pour les users
     - **User** : Si l'email existe dans la table `User` (mais pas dans `AuthAccount` avec `StaffMembership`)
     - Retourne directement `access_token` + `refresh_token` avec `user_type: 'user'`
- **Reconnaissance des types** :
  - ✅ **Staff (nouveau)** : Via `AuthSecureService` → Token avec `membershipId`, `identityId`
  - ✅ **User** : Via `AuthService` → Token avec `sub` (userId), `type: 'user'`
  - ❌ **Staff (legacy)** : **SUPPRIMÉ** - Plus de support pour les staff legacy
- **Status** : ✅ **CONFORME** - Reconnaît uniquement les nouveaux staffs et les users (staff legacy supprimé)

### 2. **Endpoint `auth/refresh`** ✅ MIGRÉ (Staff nouveau système + Users)
- **Avant** : Utilisait uniquement `EnhancedAuthService.refreshTokens()` (système legacy)
- **Maintenant** : ✅ **MIGRÉ** pour supporter les deux types :
  - **Staff (nouveau système)** : Si le refresh token contient `membershipId`, utilise `AuthSecureService.refreshTokens()` avec `Identity` + `StaffMembership`
  - **User** : Si le refresh token contient `sub` (userId) sans `membershipId`, utilise `AuthService.refreshTokens()`
- **Détection automatique** : Vérifie la présence de `membershipId` (staff) ou `sub` (user) dans le payload JWT
- **Status** : ✅ **MIGRÉ** - Supporte staff (nouveau système) + users (staff legacy supprimé)

### 3. **Endpoint `auth/unified-logout`** ✅ MIGRÉ (Staff nouveau système + Users)
- **Avant** : Utilisait uniquement `AuthService.revoke()` (système legacy avec `userId` numérique)
- **Maintenant** : ✅ **MIGRÉ** pour supporter les deux types :
  - **Staff (nouveau système)** : Si le token contient `membershipId`, utilise `AuthSecureService.logout()` qui blackliste le token dans Redis
  - **User** : Si le token contient `sub` (userId) sans `membershipId`, utilise `AuthService.revoke()` pour révoquer le token
- **Détection automatique** : Vérifie la présence de `membershipId` (staff) ou `sub` (user) dans le payload
- **Status** : ✅ **MIGRÉ** - Supporte staff (nouveau système) + users (staff legacy supprimé)

## 🔍 Détails Techniques

### Tokens du Nouveau Système
Les tokens générés par `unified-login` → `select-structure` contiennent :
```typescript
{
  sub: string,              // Identity ID (UUID)
  membershipId: string,     // StaffMembership ID (UUID)
  structureId: string,      // Structure ID (UUID)
  departmentId?: string,    // Department ID (optionnel)
  roles: StaffRole[],       // Rôles actifs
  sessionId: string,        // Session ID
  deviceFingerprint: string, // Device fingerprint
  userAgentHash: string,    // Hash du User-Agent
  ipAddressHash: string,    // Hash de l'IP
}
```

### Tokens Legacy
Les tokens générés par l'ancien système contiennent :
```typescript
{
  sub: number,              // Staff ID (number)
  userId: number,           // User ID (number)
  structureId: number,      // Structure ID (number)
  type: 'staff',            // Type de token
  email: string,            // Email du staff
  role: string,             // Rôle legacy
}
```

## 📊 Comparaison des Systèmes

| Fonctionnalité | Nouveau Système (SIH) | Legacy |
|---------------|----------------------|--------|
| **Login** | ✅ `AuthSecureService.login()` | ❌ `EnhancedAuthService.loginStaff()` |
| **Refresh Token** | ✅ `AuthSecureService.refreshTokens()` | ✅ `EnhancedAuthService.refreshTokens()` (fallback) |
| **Revoke Token** | ✅ `AuthSecureService.logout()` | ✅ `AuthService.revoke()` (fallback) |
| **Identity** | ✅ `Identity` (UUID) | ❌ Staff ID (number) |
| **Membership** | ✅ `StaffMembership` (UUID) | ❌ Staff direct |
| **Token Binding** | ✅ Device fingerprint, session, user-agent | ❌ Non |
| **Multi-structure** | ✅ Support natif | ❌ Un seul staff par structure |
| **MFA** | ✅ Support intégré | ❌ Non |

## ✅ Modifications Apportées

### 1. Endpoint `auth/refresh`
- ✅ Ajout de la détection automatique du système (nouveau vs legacy)
- ✅ Support du nouveau système via `AuthSecureService.refreshTokens()`
- ✅ Fallback vers le système legacy si nécessaire
- ✅ Extraction de `ClientInfo` depuis la requête pour token binding

### 2. Endpoint `auth/unified-logout`
- ✅ Ajout de la détection automatique du système (nouveau vs legacy)
- ✅ Support du nouveau système via `AuthSecureService.logout()`
- ✅ Fallback vers le système legacy si nécessaire
- ✅ Extraction du token depuis les headers pour blacklist

## ⚠️ Points d'Attention

### 1. **Implémentation Blacklist Tokens**
Les méthodes `blacklistToken()` et `invalidatePreviousTokens()` dans `AuthSecureService` sont actuellement vides (TODO). En production, elles devraient utiliser Redis avec TTL.

```typescript
// TODO dans auth-secure.service.ts
private async blacklistToken(token: string): Promise<void> {
  // Implémentation blacklist token
  // En production: utiliser Redis avec TTL
}
```

### 2. **Migration Progressive**
Le système supporte actuellement les deux systèmes en parallèle pour permettre une migration progressive. Une fois tous les clients migrés vers le nouveau système, on pourra supprimer le support legacy.

### 3. **Token Binding**
Le nouveau système vérifie le token binding (device fingerprint, session ID, user-agent hash). Si ces informations ne correspondent pas, le refresh token sera rejeté. Cela améliore la sécurité mais peut causer des problèmes si le client change de device/session.

## 🎯 Recommandations

1. **Implémenter la blacklist Redis** : Compléter les méthodes `blacklistToken()` et `invalidatePreviousTokens()` dans `AuthSecureService`
2. **Tests** : Ajouter des tests pour vérifier la détection automatique du système dans `refresh` et `unified-logout`
3. **Documentation** : Documenter le format des tokens pour les clients frontend
4. **Migration** : Planifier la migration complète vers le nouveau système une fois tous les clients prêts

## 📝 Résumé

✅ **`unified-login`** : ✅ **DÉTECTION AUTOMATIQUE USER/STAFF (NOUVEAU SYSTÈME UNIQUEMENT)** - Essaie d'abord le nouveau système (Staff), puis fallback vers `AuthService` pour les Users. **Staff legacy supprimé**.
✅ **`refresh`** : ✅ **MIGRÉ** - Supporte staff (nouveau système avec `membershipId`) et users (avec `sub`). Vérification de blacklist Redis pour staff.
✅ **`unified-logout`** : ✅ **MIGRÉ** - Supporte staff (nouveau système avec blacklist Redis) et users (avec révocation standard). **Staff legacy supprimé**.

**Status global** : ✅ **NOUVEAU SYSTÈME + USERS** - Le système reconnaît uniquement les nouveaux staffs (Identity + StaffMembership) et les users. Le support des staff legacy a été complètement supprimé.

## 🔍 Détection Automatique User vs Staff (Nouveau Système Uniquement)

### Comment ça fonctionne :

1. **Tentative avec nouveau système (Staff)** :
   - `AuthSecureService.login()` cherche un `AuthAccount` avec `Identity` + `StaffMembership`
   - Si trouvé → Staff avec nouveau système
   - Retourne `tempToken` + `availableStructures` (nécessite `select-structure`)

2. **Fallback vers AuthService (Users uniquement)** :
   - Si le nouveau système échoue, utilise `AuthService.login()` pour les users
   - **User** : Si l'email existe dans la table `User` (mais pas dans `AuthAccount` avec `StaffMembership`)
   - Retourne directement `access_token` + `refresh_token` avec `user_type: 'user'`
   - ❌ **Staff legacy supprimé** : Plus de détection des staff legacy

### Exemples de réponses :

**Staff (nouveau système)** :
```json
{
  "tempToken": "eyJ...",
  "availableStructures": [...],
  "requiresStructureSelection": true
}
```

**User (legacy)** :
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user_type": "user",
  "user": { "id": 1, "email": "user@example.com", "role": "USER" }
}
```

**Staff (legacy)** :
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user_type": "staff",
  "staff": { "id": 1, "email": "staff@example.com", "role": "MEDECIN" }
}
```

## ✅ Implémentation Blacklist Redis

### Méthodes implémentées dans `AuthSecureService` :

1. **`blacklistToken(token: string)`** : 
   - Blackliste un token dans Redis avec TTL basé sur l'expiration du token
   - Utilise le JTI du token ou un hash SHA256 si JTI absent
   - Préfixe Redis : `auth:blacklist:token:{tokenId}`

2. **`isTokenBlacklisted(token: string)`** : 
   - Vérifie si un token est blacklisté dans Redis
   - Fail-open : retourne `false` si Redis est indisponible (pour éviter de bloquer les requêtes)

3. **`invalidatePreviousTokens(identityId: string)`** : 
   - Invalide tous les tokens précédents d'une identity lors de la sélection d'une nouvelle structure
   - Pattern Redis : `auth:blacklist:identity:{identityId}:*`

4. **`invalidateAllTokensForIdentity(identityId: string)`** : 
   - Invalide tous les tokens d'une identity (utilisé lors du reset password)
   - Marqueur global : `auth:blacklist:identity:{identityId}:all` avec TTL de 30 jours

### Intégration dans le workflow :

- **Refresh Token** : Vérifie la blacklist avant de rafraîchir, puis blackliste l'ancien refresh token
- **Logout** : Blackliste le token d'accès lors de la déconnexion
- **Select Structure** : Invalide les tokens précédents lors du changement de structure
- **Reset Password** : Invalide tous les tokens de l'identity

## ✅ Tests Unitaires

Des tests unitaires complets ont été créés pour :
- `AuthSecureService` : Tests pour refreshTokens, logout, isTokenBlacklisted, blacklistToken
- `AuthController` : Tests pour refresh, unifiedLogout, unifiedLogin, selectStructure

**Fichiers de tests créés** :
- `src/auth/services/auth-secure.service.spec.ts`
- `src/auth/auth.controller.spec.ts`
