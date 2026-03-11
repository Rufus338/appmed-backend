# 🔒 Audit de Sécurité - Backend AppMed

**Date**: 24/11/2025  
**Version**: 1.0  
**Statut**: ⚠️ **FAILLES CRITIQUES DÉTECTÉES**

---

## 📊 Résumé Exécutif

### ✅ Points Positifs
- ✅ Helmet configuré avec politiques de sécurité
- ✅ CORS strict en production
- ✅ Validation des entrées avec ValidationPipe
- ✅ Hashage des mots de passe avec bcrypt
- ✅ JWT avec secrets vérifiés
- ✅ Rate limiting partiellement implémenté
- ✅ Protection contre les injections SQL (TypeORM QueryBuilder)

### ❌ Failles Critiques Détectées

| Sévérité | Nombre | Statut |
|----------|--------|--------|
| 🔴 **CRITIQUE** | 3 | ⚠️ **À CORRIGER IMMÉDIATEMENT** |
| 🟠 **ÉLEVÉE** | 5 | ⚠️ **À CORRIGER RAPIDEMENT** |
| 🟡 **MOYENNE** | 4 | 📋 **À PLANIFIER** |
| 🟢 **FAIBLE** | 2 | 📝 **À AMÉLIORER** |

---

## 🔴 CRITIQUE - À Corriger Immédiatement

### 1. **Endpoint de Diagnostic Exposé en Production**
**Fichier**: `src/auth/auth.controller.ts:378-434`

**Problème**:
```typescript
@Post('test-find-email')
async testFindEmail(@Body() body: { email: string }) {
  // Expose des informations sensibles sur les utilisateurs/staff
}
```

**Risque**: 
- 🔴 Exposition d'informations sensibles (IDs, emails, statuts)
- 🔴 Enumération d'utilisateurs
- 🔴 Fuite de données

**Solution**:
```typescript
// ✅ SUPPRIMER EN PRODUCTION ou protéger avec NODE_ENV
@Post('test-find-email')
@UseGuards(JwtAuthGuard, StaffGuard) // Au minimum
async testFindEmail(@Body() body: { email: string }) {
  // OU mieux : supprimer complètement en production
  if (process.env.NODE_ENV === 'production') {
    throw new NotFoundException();
  }
  // ...
}
```

**Priorité**: 🔴 **IMMÉDIATE**

---

### 2. **ThrottlerGuard Désactivé sur AuthController**
**Fichier**: `src/auth/auth.controller.ts:24-25`

**Problème**:
```typescript
// ✅ DIAGNOSTIC: ThrottlerGuard temporairement désactivé pour debug
// @UseGuards(ThrottlerGuard)
```

**Risque**:
- 🔴 Attaques par force brute sur `/api/auth/login` et `/api/auth/unified-login`
- 🔴 Pas de protection contre les tentatives répétées
- 🔴 Exposition aux attaques DDoS

**Solution**:
```typescript
@Controller('auth')
@UseGuards(ThrottlerGuard) // ✅ RÉACTIVER IMMÉDIATEMENT
export class AuthController {
  // ...
}
```

**Priorité**: 🔴 **IMMÉDIATE**

---

### 3. **CSP avec 'unsafe-inline' pour les Styles**
**Fichier**: `src/main.ts:86`

**Problème**:
```typescript
styleSrc: ["'self'", "'unsafe-inline'"], // ⚠️ DANGEREUX
```

**Risque**:
- 🔴 Permet l'injection XSS via les styles inline
- 🔴 Contournement des protections CSP

**Solution**:
```typescript
styleSrc: ["'self'"], // ✅ Supprimer 'unsafe-inline'
// OU utiliser des nonces pour les styles inline légitimes
styleSrc: ["'self'", (req, res) => `'nonce-${res.locals.nonce}'`],
```

**Priorité**: 🔴 **IMMÉDIATE**

---

## 🟠 ÉLEVÉE - À Corriger Rapidement

### 4. **Endpoint de Debug Staff Exposé**
**Fichier**: `src/staff/staff.service.ts:656-682`

**Problème**:
```typescript
async debugAllStaff() {
  // Expose tous les staff de toutes les structures
}
```

**Risque**:
- 🟠 Fuite de données sensibles
- 🟠 Violation de l'isolation tenant

**Solution**:
```typescript
// Supprimer ou protéger avec NODE_ENV !== 'production'
if (process.env.NODE_ENV === 'production') {
  throw new NotFoundException();
}
```

**Priorité**: 🟠 **URGENTE**

---

### 5. **Validation des Mots de Passe Insuffisante**
**Fichier**: `src/auth/dto/login.dto.ts`, `src/user/dto/create-user.dto.ts`

**Problème**:
- Pas de validation de complexité des mots de passe
- Pas de vérification contre les dictionnaires
- Pas de limite de longueur maximale

**Risque**:
- 🟠 Mots de passe faibles acceptés
- 🟠 Vulnérabilité aux attaques par dictionnaire

**Solution**:
```typescript
@IsString()
@MinLength(8)
@MaxLength(128) // ✅ Limiter la longueur
@Matches(
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
  { message: 'Password must contain uppercase, lowercase, number and special character' }
)
password!: string;
```

**Priorité**: 🟠 **URGENTE**

---

### 6. **Logs Exposant des Informations Sensibles**
**Fichier**: `src/auth/auth.controller.ts:92-93, 131-132`

**Problème**:
```typescript
this.logger.warn(`Login attempt from IP: ${ip} for email: ${dto.email}`);
```

**Risque**:
- 🟠 Exposition des emails dans les logs
- 🟠 Fuite d'informations si les logs sont compromis

**Solution**:
```typescript
// Hasher ou masquer l'email dans les logs
const emailHash = crypto.createHash('sha256').update(dto.email).digest('hex').substring(0, 8);
this.logger.warn(`Login attempt from IP: ${ip} for email: ${emailHash}...`);
```

**Priorité**: 🟠 **URGENTE**

---

### 7. **Pas de Protection CSRF sur les Endpoints Modifiants**
**Problème**:
- Pas de tokens CSRF pour les requêtes POST/PUT/PATCH/DELETE
- CORS permet les requêtes cross-origin

**Risque**:
- 🟠 Attaques CSRF possibles
- 🟠 Actions non autorisées depuis des sites malveillants

**Solution**:
```typescript
// Ajouter un middleware CSRF
import csrf from 'csurf';
app.use(csrf({ cookie: true }));
```

**Priorité**: 🟠 **URGENTE**

---

### 8. **Rate Limiting Insuffisant sur Certains Endpoints**
**Fichier**: `src/auth/auth.controller.ts`

**Problème**:
- Rate limiting seulement sur certains endpoints
- Pas de rate limiting global
- Limites trop élevées (5 tentatives/minute)

**Risque**:
- 🟠 Attaques par force brute encore possibles
- 🟠 Pas de protection contre les attaques distribuées

**Solution**:
```typescript
// Réduire les limites
@Throttle({ default: { limit: 3, ttl: 900000 } }) // 3 tentatives / 15 minutes

// Ajouter rate limiting global dans app.module.ts
ThrottlerModule.forRoot({
  ttl: 60,
  limit: 100, // Limite globale
}),
```

**Priorité**: 🟠 **URGENTE**

---

## 🟡 MOYENNE - À Planifier

### 9. **Pas de Rotation des Secrets JWT**
**Problème**:
- Secrets JWT statiques
- Pas de mécanisme de rotation automatique

**Risque**:
- 🟡 Si un secret est compromis, tous les tokens sont vulnérables

**Solution**:
- Implémenter une rotation périodique des secrets
- Utiliser un système de secrets multiples (old + new)

**Priorité**: 🟡 **MOYENNE**

---

### 10. **Pas de Protection contre les Attaques de Timing**
**Problème**:
- Comparaison des mots de passe peut révéler des informations via timing attacks

**Risque**:
- 🟡 Enumération d'utilisateurs possible

**Solution**:
```typescript
// Utiliser bcrypt.compare qui est déjà constant-time
// Mais toujours retourner la même réponse (succès/échec) même si l'utilisateur n'existe pas
```

**Priorité**: 🟡 **MOYENNE**

---

### 11. **Pas de Validation de Longueur Maximale sur Tous les Champs**
**Problème**:
- Certains DTOs n'ont pas de `@MaxLength()`

**Risque**:
- 🟡 Attaques DoS via payloads très longs
- 🟡 Dépassement de mémoire

**Solution**:
```typescript
@IsString()
@MaxLength(255) // ✅ Ajouter partout
email!: string;
```

**Priorité**: 🟡 **MOYENNE**

---

### 12. **Pas de Protection contre les Requêtes Nested Profondes**
**Problème**:
- TypeORM permet des relations nested profondes
- Pas de limite sur la profondeur des requêtes

**Risque**:
- 🟡 Attaques DoS via requêtes complexes

**Solution**:
```typescript
// Limiter la profondeur des relations
const MAX_RELATION_DEPTH = 3;
```

**Priorité**: 🟡 **MOYENNE**

---

## 🟢 FAIBLE - À Améliorer

### 13. **Pas de Headers de Sécurité Supplémentaires**
**Problème**:
- Manque certains headers de sécurité

**Solution**:
```typescript
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
```

**Priorité**: 🟢 **FAIBLE**

---

### 14. **Pas de Monitoring des Tentatives d'Intrusion**
**Problème**:
- Pas de système d'alerte pour les tentatives suspectes

**Solution**:
- Implémenter un système de détection d'intrusion
- Alerter sur les patterns suspects (tentatives multiples, IPs suspectes)

**Priorité**: 🟢 **FAIBLE**

---

## ✅ Recommandations Générales

### 1. **Sécurité des Secrets**
- ✅ Utiliser un gestionnaire de secrets (AWS Secrets Manager, HashiCorp Vault)
- ✅ Ne jamais commiter les secrets dans le code
- ✅ Rotation automatique des secrets

### 2. **Monitoring et Logging**
- ✅ Centraliser les logs de sécurité
- ✅ Alerter sur les tentatives suspectes
- ✅ Audit régulier des accès

### 3. **Tests de Sécurité**
- ✅ Tests de pénétration réguliers
- ✅ Scans de vulnérabilités automatiques
- ✅ Code reviews de sécurité

### 4. **Documentation**
- ✅ Documenter les politiques de sécurité
- ✅ Procédures de réponse aux incidents
- ✅ Plan de continuité

---

## 📋 Plan d'Action Prioritaire

### Phase 1 - Immédiat (Aujourd'hui)
1. ✅ Supprimer/protéger l'endpoint `test-find-email`
2. ✅ Réactiver `ThrottlerGuard` sur `AuthController`
3. ✅ Supprimer `'unsafe-inline'` de CSP

### Phase 2 - Urgent (Cette Semaine)
4. ✅ Protéger/supprimer `debugAllStaff()`
5. ✅ Améliorer la validation des mots de passe
6. ✅ Masquer les emails dans les logs
7. ✅ Implémenter la protection CSRF
8. ✅ Réduire les limites de rate limiting

### Phase 3 - Court Terme (Ce Mois)
9. ✅ Implémenter la rotation des secrets JWT
10. ✅ Protection contre les timing attacks
11. ✅ Validation `@MaxLength()` sur tous les champs
12. ✅ Limiter la profondeur des relations

### Phase 4 - Moyen Terme (Prochain Trimestre)
13. ✅ Headers de sécurité supplémentaires
14. ✅ Système de détection d'intrusion
15. ✅ Tests de pénétration
16. ✅ Documentation de sécurité

---

## 🔍 Vérifications Supplémentaires Recommandées

1. **Audit de Code**
   - Scanner avec SonarQube ou Snyk
   - Vérifier les dépendances vulnérables (`npm audit`)

2. **Tests de Pénétration**
   - Tester les endpoints d'authentification
   - Tester les protections CORS
   - Tester les validations d'entrée

3. **Configuration Serveur**
   - Vérifier les configurations Nginx/Apache
   - Vérifier les certificats SSL/TLS
   - Vérifier les pare-feu

---

## 📞 Contact Sécurité

En cas de découverte d'une faille de sécurité, contactez immédiatement l'équipe de sécurité.

**⚠️ NE PAS PARTAGER CE DOCUMENT EN PUBLIC**

---

**Statut Final**: ⚠️ **FAILLES CRITIQUES DÉTECTÉES - ACTION REQUISE**

