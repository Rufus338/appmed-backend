# 🔐 Sécurité de l'Authentification Unifiée

## 📋 RÉSUMÉ

Le système AppMed utilise une **authentification unifiée** qui détecte automatiquement si l'utilisateur est un **User** standard ou un **Staff** médical. Ce document explique comment les corrections de sécurité s'appliquent à ce système.

---

## 🔄 SYSTÈME D'AUTHENTIFICATION UNIFIÉE

### Endpoints Disponibles

1. **`POST /api/auth/login`** (Standard)
   - Utilise `AuthService` (standard)
   - Rate limiting: **3 tentatives / 15 minutes** ✅
   - Logging IP activé ✅

2. **`POST /api/auth/unified-login`** (Unifié Enhanced)
   - Utilise `EnhancedAuthService.unifiedLogin()`
   - Détection automatique User/Staff
   - **⚠️ Rate limiting à ajouter**

3. **`POST /api/auth/login`** (Unifié - Controller unifié)
   - Utilise `AuthService` (unified)
   - Détection automatique User/Staff
   - **⚠️ Rate limiting à ajouter**

### Flux d'Authentification

```
┌─────────────────┐
│  POST /auth/login │
└────────┬─────────┘
         │
         ├─→ AuthService.login() (standard)
         │   └─→ Génère token User ou Staff
         │
         └─→ EnhancedAuthService.unifiedLogin() (unifié)
             ├─→ Cherche dans Staff d'abord
             └─→ Si non trouvé, cherche dans User
                 └─→ Génère token approprié
```

---

## ✅ CORRECTIONS APPLIQUÉES

### 🔴 CRITIQUE #2: JWT_SECRET - ✅ APPLIQUÉ

**Endpoints concernés:**
- ✅ `/api/auth/login` (standard) - Vérification stricte dans `staff.guard.ts`
- ✅ `/api/auth/unified-login` - Utilise `jwt.strategy.unified.ts` (vérification stricte ligne 19-22)
- ✅ `/api/auth/login` (unifié) - Utilise `auth.service.unified.ts`

**Vérification:**
```typescript
// jwt.strategy.unified.ts (ligne 19-22)
const jwtSecret = configService.get<string>('JWT_SECRET');
if (!jwtSecret) {
  throw new Error('JWT_SECRET is required but not configured');
}
```

✅ **Tous les endpoints vérifient JWT_SECRET strictement**

---

### 🔴 CRITIQUE #4: Rate Limiting - ⚠️ PARTIELLEMENT APPLIQUÉ

**Endpoints protégés:**
- ✅ `/api/auth/login` (standard) - **3 tentatives / 15 minutes** ✅
- ⚠️ `/api/auth/unified-login` - **Rate limiting à ajouter**
- ⚠️ `/api/auth/login` (controller unifié) - **Rate limiting à ajouter**

**Action requise:**
```typescript
// À ajouter dans auth.controller.unified.ts
@Throttle({ default: { limit: 3, ttl: 900000 } }) // 3 tentatives / 15 min
@Post('login')
async login(@Body() loginDto: LoginDto, @Req() request: any) {
  const ip = request.ip || request.socket.remoteAddress;
  this.logger.warn(`Login attempt from IP: ${ip} for email: ${loginDto.email}`);
  // ...
}
```

---

### 🔴 CRITIQUE #8: Token Revocation - ⚠️ À VÉRIFIER

**Guards concernés:**
- ✅ `StaffGuard` - Vérification révocation à ajouter (patch disponible)
- ✅ `JwtAuthGuard` (unifié) - Utilise `jwt.strategy.unified.ts`
- ⚠️ `JwtAuthGuard.unified` - **Vérification révocation à ajouter**

**Action requise:**
Ajouter la vérification de révocation dans `jwt.strategy.unified.ts` après la validation du token.

---

## 🔧 COMPATIBILITÉ

### ✅ Compatibilité Maintenue

Les corrections de sécurité **n'ont pas cassé** le système unifié :

1. **Détection User/Staff:** ✅ Fonctionne toujours
   - Le système cherche d'abord dans Staff
   - Si non trouvé, cherche dans User
   - Génère le token approprié

2. **Tokens JWT:** ✅ Compatibles
   - Tokens Staff: `{ sub: staffId, userId: structureId, type: 'staff' }`
   - Tokens User: `{ sub: userId, type: 'user' }`
   - Les deux sont validés correctement

3. **Guards:** ✅ Compatibles
   - `StaffGuard` - Gère les tokens staff et user
   - `JwtAuthGuard.unified` - Gère les deux types
   - Les deux vérifient JWT_SECRET strictement

---

## 📝 RECOMMANDATIONS

### 1. Standardiser sur un seul endpoint

**Option recommandée:** Utiliser uniquement `/api/auth/unified-login` et déprécier les autres.

**Avantages:**
- Un seul point d'entrée
- Maintenance simplifiée
- Sécurité centralisée

### 2. Ajouter Rate Limiting sur tous les endpoints

```typescript
// auth.controller.unified.ts
@Throttle({ default: { limit: 3, ttl: 900000 } })
@Post('login')
async login(@Body() loginDto: LoginDto, @Req() request: any) {
  const ip = request.ip || request.socket.remoteAddress;
  this.logger.warn(`Login attempt from IP: ${ip} for email: ${loginDto.email}`);
  // ...
}
```

### 3. Ajouter vérification révocation dans strategy unifiée

```typescript
// jwt.strategy.unified.ts
async validate(payload: JwtPayload) {
  // ✅ CRITIQUE #8: Vérifier révocation
  if (payload.jti) {
    const isRevoked = await this.userService.isTokenRevoked(
      payload.userId || payload.sub,
      payload.jti,
    );
    if (isRevoked) {
      throw new UnauthorizedException('Token révoqué');
    }
  }
  
  const entity = await this.authService.validateToken(payload);
  // ...
}
```

---

## 🧪 TESTS DE COMPATIBILITÉ

### Test: Connexion Staff Unifiée

```typescript
it('should login staff via unified endpoint', async () => {
  const response = await request(app.getHttpServer())
    .post('/api/auth/unified-login')
    .send({
      email: 'medecin@example.com',
      password: 'password123',
    })
    .expect(200);

  expect(response.body.user_type).toBe('staff');
  expect(response.body.staff).toBeDefined();
  expect(response.body.access_token).toBeDefined();
});
```

### Test: Connexion User Unifiée

```typescript
it('should login user via unified endpoint', async () => {
  const response = await request(app.getHttpServer())
    .post('/api/auth/unified-login')
    .send({
      email: 'user@example.com',
      password: 'password123',
    })
    .expect(200);

  expect(response.body.user_type).toBe('user');
  expect(response.body.user).toBeDefined();
  expect(response.body.access_token).toBeDefined();
});
```

---

## ✅ CONCLUSION

**Statut:** ✅ **Le système unifié fonctionne toujours**

**Corrections appliquées:**
- ✅ JWT_SECRET vérifié partout
- ✅ Rate limiting sur endpoint standard
- ⚠️ Rate limiting à ajouter sur endpoints unifiés
- ⚠️ Vérification révocation à ajouter dans strategy unifiée

**Recommandation:** Ajouter les corrections manquantes sur les endpoints unifiés pour une sécurité complète.

---

**Fin du Document**

