# AUDIT SÉCURITÉ MEDIQORA BACKEND — Avril 2026

> Périmètre : `src/` — NestJS / TypeORM / PostgreSQL  
> Norme de référence : OWASP Top 10, HIPAA (données médicales), CWE

---

## RÉSUMÉ EXÉCUTIF

| Sévérité | Nombre | Statut |
|----------|--------|--------|
| 🔴 CRITIQUE | 3 | À corriger immédiatement |
| 🟠 ÉLEVÉE | 4 | À corriger dans la sprint suivante |
| 🟡 MOYENNE | 4 | À planifier |
| 🟢 BONNE PRATIQUE | 9 | Confirmées ✅ |

---

## 🔴 VULNÉRABILITÉS CRITIQUES

---

### CRIT-01 — CORS : Tous les réseaux privés autorisés en production
**Fichier :** `src/config/cors.util.ts`  
**CWE :** CWE-942 (Permissive Cross-domain Policy)

**Problème :**  
`isAllowedCorsOrigin()` appelle `isPrivateLanOrigin()` sans condition `NODE_ENV`.  
En production (Railway/Cloudflare), cela accepte les requêtes cross-origin depuis **n'importe quelle IP** `10.x.x.x`, `192.168.x.x`, `172.16-31.x.x`.  
Dans un contexte cloud, d'autres tenants ou conteneurs sur le même réseau interne peuvent appeler l'API sans restriction CORS.

```ts
// ❌ ACTUEL — cors.util.ts
export function isAllowedCorsOrigin(...): boolean {
  return (
    allowedOrigins.includes(origin) ||
    devOrigins.includes(origin) ||
    isPrivateLanOrigin(origin)  // ← AUTORISÉ MÊME EN PRODUCTION
  );
}
```

**Correction :**
```ts
// ✅ CORRIGÉ — passer nodeEnv en paramètre
export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedOrigins: string[],
  devOrigins: string[],
  nodeEnv: string = 'production',
): boolean {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (nodeEnv !== 'production' && (devOrigins.includes(origin) || isPrivateLanOrigin(origin))) {
    return true;
  }
  return false;
}
```
Et dans `main.ts`, passer `nodeEnv` lors de l'appel.

---

### CRIT-02 — Secret JWT de développement codé en dur (fallback)
**Fichier :** `src/security/jwt-rotation.service.ts` (ligne ~35)  
**CWE :** CWE-798 (Use of Hard-coded Credentials)

**Problème :**  
Si `JWT_SECRET` est absent en développement, le service utilise le fallback :
```ts
active: 'dev-secret-temporary-change-in-production'
```
Si la variable d'environnement n'est pas correctement définie en production (erreur de déploiement, rotation des secrets), ce secret prévisible est utilisé. Un attaquant connaissant ce secret peut forger des tokens JWT valides.

**Correction :**
```ts
// ✅ Générer un secret aléatoire en dev au lieu d'utiliser un fallback fixe
this.secrets = {
  active: crypto.randomBytes(64).toString('hex'), // aléatoire, non prévisible
  rotatedAt: new Date(),
};
this.logger.warn('⚠️ JWT_SECRET non défini - secret aléatoire généré (redémarrage = déconnexion)');
```

---

### CRIT-03 — Sel KDF codé en dur dans le service de chiffrement
**Fichier :** `src/security/encryption/encryption.service.ts` (ligne ~24)  
**CWE :** CWE-760 (Use of a One-Way Hash with a Predictable Salt)

**Problème :**
```ts
this.key = crypto.scryptSync(
  encryptionKey,
  'mediqora-salt',  // ← SEL STATIQUE CONNU
  this.keyLength,
);
```
scrypt est conçu pour être lent et utiliser un sel unique. Avec un sel statique connu, si `ENCRYPTION_KEY` est compromis, les tables de correspondance peuvent être précalculées. Un sel aléatoire par déploiement doit être utilisé.

**Correction :**
```ts
// Ajouter dans .env : ENCRYPTION_SALT=<valeur hex aléatoire de 32 bytes>
const encryptionSalt = this.configService.get<string>('ENCRYPTION_SALT');
if (!encryptionSalt) throw new Error('ENCRYPTION_SALT must be set in environment variables');

this.key = crypto.scryptSync(encryptionKey, encryptionSalt, this.keyLength);
```

---

## 🟠 VULNÉRABILITÉS ÉLEVÉES

---

### HIGH-01 — `forbidNonWhitelisted` désactivé globalement (mass assignment)
**Fichier :** `src/main.ts` (ligne ~429)  
**CWE :** CWE-915 (Improperly Controlled Modification of Dynamically-Determined Object Attributes)

**Problème :**
```ts
// ❌ ACTUEL
const validationPipe = new ValidationPipe({
  whitelist: true,
  // ❌ forbidNonWhitelisted disabled - causes issues with optional fields
  forbidNonWhitelisted: false,  // ← PROPRIÉTÉS INCONNUES IGNORÉES SILENCIEUSEMENT
});
```
`whitelist:true` retire les propriétés non déclarées du DTO, mais **ne rejette pas la requête**. Un attaquant peut envoyer des champs supplémentaires, qui passent sans erreur. Si un service accède à `req.body` directement, ou si un DTO manque un champ, une injection de données est possible.

**Correction :**
```ts
const validationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,  // ✅ Rejeter toute requête avec champs inconnus
  transform: true,
  skipUndefinedProperties: false,
});
```
Si certains DTOs posent problème, utiliser `@Allow()` sur les champs optionnels plutôt que de désactiver globalement.

---

### HIGH-02 — IDS brute-force en mémoire (contournable en multi-instances)
**Fichier :** `src/security/intrusion-detection.service.ts`  
**CWE :** CWE-307 (Improper Restriction of Excessive Authentication Attempts)

**Problème :**  
Le compteur de tentatives est un simple `Map<string, ...>` en mémoire :
```ts
private readonly ipAttempts = new Map<string, { count: number; lastAttempt: Date }>();
```
En production avec plusieurs conteneurs (Railway auto-scaling), chaque instance a sa propre Map. Un attaquant peut faire **N instances × 5 tentatives** avant d'être détecté. En pratique, l'IDS est non fonctionnel en production multi-instances.

**Correction :**  
Remplacer par Redis (déjà présent dans le projet) :
```ts
// Dans detectBruteForce :
const key = `ids:brute:${ip}`;
const count = await this.redisCacheService.increment(key);
if (count === 1) await this.redisCacheService.expire(key, 900); // 15 min TTL
if (count >= this.BRUTE_FORCE_THRESHOLD) { /* déclencher alerte */ }
```

---

### HIGH-03 — Vérification email non obligatoire à la connexion
**Fichier :** `src/auth/auth.service.ts` (méthode `login`)  
**CWE :** CWE-840 (Business Logic Errors)

**Problème :**
```ts
if (!user.emailVerified) {
  this.logger.warn(`⚠️ Connexion autorisée pour email non vérifié: ${dto.email}`);
  // Connexion quand même autorisée ← RISQUE
}
```
Pour une application médicale traitant des données RGPD/HIPAA, permettre la connexion sans vérification email :  
- Facilite la création de comptes jetables pour attaques  
- Contrevient aux bonnes pratiques RGPD (confirmation identité)

**Correction (recommandée) :**
```ts
if (!user.emailVerified) {
  throw new UnauthorizedException(
    'Veuillez vérifier votre email avant de vous connecter. Vérifiez votre boîte mail.'
  );
}
```
Ou a minima, bloquer les actions sensibles (création patients, prescriptions) pour les comptes non vérifiés.

---

### HIGH-04 — Access token et refresh token partagent le même JTI
**Fichier :** `src/auth/auth.service.ts` (méthode `issueTokens`)  
**CWE :** CWE-330 (Use of Insufficiently Random Values)

**Problème :**
```ts
const newJti = uuidv4();
const accessPayload  = { ..., jti: newJti };  // ← MÊME JTI
const refreshPayload = { ..., jti: newJti };  // ← MÊME JTI
```
Les deux tokens doivent avoir des JTIs distincts. Partager un JTI peut provoquer :
- Une révocation involontaire si les JTIs sont vérifiés de manière croisée
- Ambiguïté dans les logs d'audit (impossible de distinguer quel token a été utilisé)

**Correction :**
```ts
const accessJti  = uuidv4();
const refreshJti = uuidv4();
const accessPayload  = { ..., jti: accessJti };
const refreshPayload = { ..., jti: refreshJti };
user.currentRefreshTokenJti = refreshJti; // Stocker le JTI du refresh uniquement
```

---

## 🟡 VULNÉRABILITÉS MOYENNES

---

### MED-01 — Politique de mot de passe incohérente (signup vs reset)
**Fichier :** `src/user/dto/create-user.dto.ts` vs `src/auth/dto/reset-password.dto.ts`

**Problème :**
```ts
// create-user.dto.ts — SIGNUP : minimum 8 caractères ❌
@MinLength(8)

// reset-password.dto.ts — RESET : minimum 12 caractères ✅
@MinLength(12)
```
Un compte peut être créé avec un mot de passe de 8 caractères, mais le reset en exige 12. La politique doit être identique. Pour des données médicales, 12 caractères minimum est recommandé.

**Correction :** Harmoniser `CreateUserDto` à `@MinLength(12)` et étendre le `@Matches` regex de signup pour être identique à celui de reset.

---

### MED-02 — Aucune limite de longueur sur `username` dans `CreateUserDto`
**Fichier :** `src/user/dto/create-user.dto.ts`

**Problème :**
```ts
@IsNotEmpty()
@IsString()
readonly username!: string;  // ← Pas de @MaxLength
```
Sans limite, un attaquant peut envoyer un username de taille arbitraire, consommant mémoire/DB.

**Correction :**
```ts
@IsString()
@IsNotEmpty()
@MaxLength(50)
@MinLength(3)
readonly username!: string;
```

---

### MED-03 — `trust proxy: 1` potentiellement insuffisant
**Fichier :** `src/main.ts` (ligne ~103)

**Problème :**
```ts
expressApp.set('trust proxy', 1);
```
Avec une architecture Cloudflare → Railway → App, il peut y avoir 2 sauts de proxy. Si `trust proxy` est trop bas, `req.ip` peut renvoyer l'IP du proxy Railway au lieu de l'IP cliente, ce qui invalide le rate-limiting par IP.

**Vérifier** le nombre exact de proxies en production et ajuster la valeur :
```ts
// Pour Cloudflare + Railway : potentiellement 2
expressApp.set('trust proxy', 2);
// Ou utiliser une liste d'IPs de confiance
expressApp.set('trust proxy', ['loopback', 'linklocal', 'uniquelocal']);
```

---

### MED-04 — Swagger accessible en développement sans authentification
**Fichier :** `src/main.ts`

**Problème :**
```ts
if (nodeEnv !== 'production') {
  SwaggerModule.setup('api/docs', app, document);  // ← Pas d'auth
}
```
En environnement de staging/preprod, la documentation Swagger expose toute la surface d'attaque. Un attaquant qui accède à staging peut cartographier tous les endpoints.

**Correction :**
```ts
if (nodeEnv !== 'production') {
  const user = configService.get('SWAGGER_USER', 'admin');
  const pass = configService.get('SWAGGER_PASS');
  if (pass) {
    app.use('/api/docs', require('express-basic-auth')({
      users: { [user]: pass },
      challenge: true,
    }));
  }
  SwaggerModule.setup('api/docs', app, document);
}
```

---

## ✅ BONNES PRATIQUES CONFIRMÉES

| # | Pratique | Fichier |
|---|----------|---------|
| 1 | **bcrypt avec 12 rounds** (>=10 obligatoire) | `src/security/hash.service.ts` |
| 2 | **AES-256-GCM** avec IV aléatoire + auth tag | `src/security/encryption/encryption.service.ts` |
| 3 | **UUIDs publics** masquant les IDs numériques en DB | `src/user/user.entity.ts` |
| 4 | **Messages d'erreur génériques** en production | `src/common/filters/all-exceptions.filter.ts` |
| 5 | **Stack traces absentes** en production | `src/common/filters/all-exceptions.filter.ts` |
| 6 | **Helmet** avec HSTS, CSP nonces, frameguard, noSniff | `src/main.ts` |
| 7 | **JTI rotation** + liste de révocation sur refresh | `src/auth/auth.service.ts` |
| 8 | **Secret refresh séparé** du secret access token | `src/auth/strategies/refresh-token.strategy.ts` |
| 9 | **Logs avec hash de l'email/IP** (pas en clair) | `src/auth/auth.controller.ts` |

---

## PLAN D'ACTION PRIORISÉ

```
Semaine 1 (Critique) :
  ✅ CRIT-01 : Restreindre CORS LAN en production
  ✅ CRIT-02 : Supprimer le fallback secret JWT codé en dur
  ✅ CRIT-03 : Externaliser le sel KDF dans ENCRYPTION_SALT (.env)

Semaine 2 (Élevée) :
  ✅ HIGH-01 : Activer forbidNonWhitelisted: true
  ✅ HIGH-04 : JTI distincts access / refresh token

Sprint suivante (Élevée + Moyenne) :
  ✅ HIGH-02 : IDS brute-force sur Redis
  ✅ HIGH-03 : Bloquer connexion si email non vérifié
  ✅ MED-01 : Harmoniser minLength à 12 au signup
  ✅ MED-02 : MaxLength sur username (50)
  ✅ MED-03 : Vérifier trust proxy count
  ✅ MED-04 : Basic-auth sur Swagger en staging
```

---

## VARIABLES D'ENVIRONNEMENT MANQUANTES (à ajouter)

```env
# ✅ Nouveau — sel KDF unique par déploiement (openssl rand -hex 32)
ENCRYPTION_SALT=<générer avec: openssl rand -hex 32>

# ✅ Optionnel — protection Swagger en staging
SWAGGER_USER=admin
SWAGGER_PASS=<mot de passe fort>

# ✅ Vérifier que ces valeurs sont présentes ET >= 64 chars en prod
JWT_SECRET=<min 64 chars>
JWT_REFRESH_SECRET=<min 64 chars, différent de JWT_SECRET>
SESSION_SECRET=<min 64 chars>
ENCRYPTION_KEY=<min 32 chars>
```

---

*Audit réalisé le 30 Avril 2026 — GitHub Copilot Security Analysis*
