# 🔒 Plan de Correction Sécurité - Backend AppMed

**Date**: 24/11/2025  
**Expert**: Senior Cybersecurity (30 ans d'expérience)  
**Objectif**: Correction 100% des failles - Hardening complet

---

## 📋 Liste Exhaustive des Fichiers à Modifier

### 🔴 PHASE 1 - CRITIQUE (Immédiat)

#### 1. `src/auth/auth.controller.ts`
- ✅ Supprimer/protéger `test-find-email` en production
- ✅ Réactiver `ThrottlerGuard` globalement
- ✅ Masquer emails dans logs (hashing)
- ✅ Réduire rate limiting (3/15min)

#### 2. `src/main.ts`
- ✅ Supprimer `'unsafe-inline'` de CSP
- ✅ Implémenter nonces pour CSP
- ✅ Ajouter headers sécurité supplémentaires
- ✅ Ajouter middleware CSRF

#### 3. `src/staff/staff.service.ts`
- ✅ Protéger `debugAllStaff()` en production

---

### 🟠 PHASE 2 - ÉLEVÉE (Urgent)

#### 4. `src/auth/dto/login.dto.ts`
- ✅ Ajouter `@MaxLength(128)` sur password
- ✅ Ajouter validation complexité (optionnel, car login)

#### 5. `src/common/utils/log-sanitizer.ts` (NOUVEAU)
- ✅ Créer utilitaire pour masquer emails/IPs

#### 6. `src/common/middleware/csrf.middleware.ts` (NOUVEAU)
- ✅ Créer middleware CSRF

#### 7. `src/common/guards/csrf.guard.ts` (NOUVEAU)
- ✅ Créer guard CSRF

#### 8. `src/app.module.ts`
- ✅ Configurer rate limiting global renforcé
- ✅ Ajouter CSRF module

#### 9. `src/security/rate-limiting-enhanced.service.ts` (NOUVEAU)
- ✅ Service de rate limiting avec ban IP suspectes

---

### 🟡 PHASE 3 - MOYENNE (Court Terme)

#### 10. `src/security/jwt-rotation.service.ts` (NOUVEAU)
- ✅ Implémenter rotation secrets JWT

#### 11. `src/auth/auth.service.enhanced.ts`
- ✅ Protection contre timing attacks

#### 12. `src/common/pipes/max-length.pipe.ts` (NOUVEAU)
- ✅ Pipe global MaxLength

#### 13. `src/common/interceptors/relation-depth.interceptor.ts` (NOUVEAU)
- ✅ Limiter profondeur relations TypeORM

---

### 🟢 PHASE 4 - FAIBLE (Amélioration)

#### 14. `src/security/intrusion-detection.service.ts` (NOUVEAU)
- ✅ Détection d'intrusion + alertes

#### 15. Tous les DTOs
- ✅ Ajouter `@MaxLength()` partout

---

## 🛠️ Implémentation Détaillée

### 🔴 CRITIQUE #1: Endpoint test-find-email

**Fichier**: `src/auth/auth.controller.ts`

**Code Actuel** (lignes 378-434):
```typescript
@Post('test-find-email')
async testFindEmail(@Body() body: { email: string }) {
  // Expose des informations sensibles
}
```

**Code Corrigé**:
```typescript
@Post('test-find-email')
@UseGuards(JwtAuthGuard, StaffGuard) // Protection stricte
async testFindEmail(@Body() body: { email: string }, @Req() req: any) {
  // ✅ BLOQUER EN PRODUCTION
  if (process.env.NODE_ENV === 'production') {
    throw new NotFoundException('Endpoint non disponible en production');
  }
  
  // ✅ Vérifier que l'utilisateur est admin
  const userRole = req.user?.role;
  if (userRole !== 'ADMIN' && userRole !== 'ADMIN_LOCAL') {
    throw new UnauthorizedException('Accès réservé aux administrateurs');
  }
  
  // ✅ Isolation tenant stricte
  const tenantId = req.user?.userId ?? req.user?.sub;
  if (!tenantId) {
    throw new UnauthorizedException('Tenant ID manquant');
  }
  
  // ... reste du code avec isolation tenant
}
```

---

### 🔴 CRITIQUE #2: ThrottlerGuard Désactivé

**Fichier**: `src/auth/auth.controller.ts`

**Code Actuel** (ligne 24-25):
```typescript
// ✅ DIAGNOSTIC: ThrottlerGuard temporairement désactivé pour debug
// @UseGuards(ThrottlerGuard)
```

**Code Corrigé**:
```typescript
@Controller('auth')
@UseGuards(ThrottlerGuard) // ✅ RÉACTIVÉ
export class AuthController {
  // ...
  
  // Rate limiting renforcé
  @Throttle({ default: { limit: 3, ttl: 900000 } }) // 3 tentatives / 15 minutes
  @Post('login')
  async login(...) { ... }
  
  @Throttle({ default: { limit: 3, ttl: 900000 } }) // 3 tentatives / 15 minutes
  @Post('unified-login')
  async unifiedLogin(...) { ... }
}
```

---

### 🔴 CRITIQUE #3: CSP unsafe-inline

**Fichier**: `src/main.ts`

**Code Actuel** (ligne 86):
```typescript
styleSrc: ["'self'", "'unsafe-inline'"], // ⚠️ DANGEREUX
```

**Code Corrigé**:
```typescript
// Middleware pour générer nonces
app.use((req: any, res: any, next: any) => {
  res.locals.nonce = crypto.randomBytes(16).toString('base64');
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", (req: any, res: any) => `'nonce-${res.locals.nonce}'`],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        mediaSrc: ["'self'"],
        frameSrc: ["'none'"],
      },
    },
    // ...
  }),
);
```

---

## 🚀 DÉBUT DE L'IMPLÉMENTATION

Je vais maintenant implémenter chaque correctif un par un, en respectant strictement l'architecture AppMed.

