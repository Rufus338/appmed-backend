# Backlog sécurité — Passation pour la prochaine session

> Dernière mise à jour : 2026-09-23
> Périmètre : **backend uniquement** — `C:\Users\Dell\Documents\Mediqora-backend`
> Objectif final : **0 faille connue exploitable**, **0 régression**, API figée.

---

## 1. État actuel (ce qui est déjà fait)

| Commit | Contenu |
|---|---|
| `c67b2a3` | Durcissement backend : isolation tenant/BOLA, 2FA, onboarding, WebSocket, secrets, logs, dépendances (majeures) |
| `4afb3d5` | Gestionnaire de secrets (env/file), script `security:check`, durcissement infra, TLS vérifié |
| `2cfab86` | Puppeteer 25, geoip-lite 2, `file-type` déclaré, NestJS 12 évalué/écarté (ESM), `console.*` → `Logger` |

Branche de travail : `security/deps-hardening` (poussée). `main` est à jour.

### Résultat d'audit courant
- **Production : 0 critique, 2 élevées (1 seule faille réelle : `multer`), 18 modérées.**
- **Toutes dépendances : 6 élevées restantes, dev-only** (`@typescript-eslint/*`, `minimatch`).
- `npm run security:check` → **14 PASS, 1 WARN (multer), 0 FAIL**.
- `npx tsc --noEmit` → 0 erreur. `npm run build` → OK.
- Suite unitaire : **141 suites passent / 26 échecs préexistants** (voir §7).

---

## 2. Contraintes NON NÉGOCIABLES

1. **Backend uniquement.** Ne pas modifier le frontend / Tauri / Android.
2. **Aucun changement de contrat d'API** (mêmes routes, mêmes champs, mêmes réponses).
   Les nouvelles protections se font côté serveur, sur des signaux déjà envoyés par le client.
3. **Aucune régression** : le flux applicatif doit fonctionner à l'identique, juste plus sécurisé.
4. Caractéristiques techniques à préserver :
   - Node **20** en production, **CommonJS** (`tsconfig` module commonjs), Jest en CJS.
   - Docker `node:20-alpine`, conteneur non-root `nestjs`.
5. **Ne jamais** exécuter `npm audit fix` seul (supprime 44 paquets) ni `--force`.
6. **Ne jamais** lancer les tests d'intégration contre la base de **production**.
   Utiliser une **branche Neon dédiée** de test.

---

## 3. Tâches restantes (par priorité)

### T1 — `multer` (élevée, runtime) : trancher Nest 12 vs mitigation
**Contexte** : la correction de `multer`/`@nestjs/platform-express` exige **NestJS 12**, qui est **ESM-only** (`"type":"module"`). Testé : 166 suites Jest cassées + incompatibilité Docker CJS. Reverté.

Deux options exclusives :

- **Option A (chantier dédié) — migration ESM complète**
  1. `package.json` → `"type": "module"`.
  2. `tsconfig.json` → `"module": "NodeNext"`, `"moduleResolution": "NodeNext"` ; corriger les imports/`require`.
  3. Jest → `--experimental-vm-modules`, `ts-jest` ESM ou `babel-jest`, `extensionsToTreatAsEsm`.
  4. Dockerfile → `node:22-alpine` (require(ESM) + support).
  5. Passer `@nestjs/*` en `^12`, `@nestjs/testing` 12.
  6. Valider : `tsc`, `build`, suite complète, canary.
  - **Critère de done** : 0 élevée, tests ≥ baseline, conteneur démarre.

- **Option B (recommandée court terme) — mitigation sans migration**
  - Vérifier/renforcer : limite de taille (`express.json` déjà 10 Mo), `multer` limits (`fileSize`, `files`, `fields`, `fieldNameSize`), validation magic-bytes déjà en place.
  - Ajouter un test de charge léger sur les routes d'upload (chemins concernés : `src/auth` photo, `src/staff`, `src/user`).
  - Documenter le risque résiduel (DoS upload, non exploitable sans authentification).

### T2 — Élevées **dev-only** (`@typescript-eslint/*`, `minimatch`)
- Monter `eslint` (9.x) + `@typescript-eslint/*` (8.x). Nécessite de migrer `.eslintrc` → **flat config** (`eslint.config.mjs`).
- Alternative : `overrides` imbriqués par parent (`minimatch@10` → `brace-expansion@5`, `minimatch@3` → `brace-expansion@1.1.21`) — attention : un override global `brace-expansion` **casse le build ESM** (déjà constaté).
- Ne pas bloquer le runtime : ces failles sont dans l'outillage.

### T3 — Validation runtime sur base de TEST (obligatoire avant prod)
1. Créer une **branche Neon** de test (pas la prod) + une base Redis de test.
2. Renseigner `DATABASE_URL`, `REDIS_URL` (test) via variables d'environnement uniquement.
3. Lancer :
   ```
   npm run test:integration
   npm run test:security
   npm run test:e2e
   ```
4. Objectif : confirmer que les protections ajoutées refusent bien l'inter-tenant et laissent passer les flux légitimes (transferts, AVIS, facturation, onboarding).

### T4 — Onboarding : vérifier le flux réel (routes publiques)
Fichiers : `src/staff/services/invitation.service.ts`, `src/staff/services/pending-invitation.service.ts`, `src/staff/staff.controller.ts`.
- Confirmer sur staging que `resume-invitation` + `accept-invitation` fonctionne pour un utilisateur **légitime** (le gate `origin === 'RESUME'` exige `acceptedAt` via le lien email).
- Si un client légitime dépend du token renvoyé par HTTP : prévoir un **endpoint `v2`** sécurisé (preuve email/SMS) et déprécier `v1`. **Sans casser v1.**
- `complete-identity` : confirmer que le refus (`identity.verified` / membership ACTIVE) n'impacte pas le parcours nominal.

### T5 — WebSocket `clinical-context`
Fichier : `src/clinical-context/gateways/clinical-context-websocket.gateway.ts`.
- Vérifier que les clients (Tauri/Android/web) envoient bien `auth.token` au handshake (comme les autres gateways).
- Si oui : rien à faire. Si non : période d'observation (`log` des connexions non authentifiées) avant application.

### T6 — RLS PostgreSQL (déploiement en 3 temps)
- Étape 1 : politiques **permissives** + interceptor qui `SET LOCAL app.current_tenant_id` par requête (s'inspirer de `src/analytics/services/analytics-data-source.service.ts:197`).
- Étape 2 : observation (requêtes hors contexte : jobs, migrations) → bypass rôle système.
- Étape 3 : resserrement. **Jamais en une seule étape.**

### T7 — Gestionnaire de secrets : providers réels
Fichier : `src/security/secrets/secret-manager.service.ts`.
- Brancher réellement Vault / AWS Secrets Manager / GCP (SDK + appels HTTP).
- Recommander `SECRET_MANAGER_BACKEND=file` (`SECRETS_DIR`) ou `<NAME>_FILE` dès maintenant.
- Activer `SECRETS_STRICT=true` en production après validation.
- **Rotation immédiate** : les identifiants Neon/Upstash ont été exposés (voir §6).

### T8 — BreakGlass multi-instances
Fichier : `src/security/break-glass.service.ts`.
- Passer les sessions d'urgence en **double-écriture** mémoire + Redis (lecture avec repli mémoire) pour cohérence multi-instances.
- Ne pas changer l'API.

### T9 — `AccessDecisionService` : finir ou retirer les contrôles factices
Fichier : `src/security/access-decision.service.ts`.
- `canAccessPatient` : vérifier réellement le lien patient ↔ département (aujourd'hui simplifié).
- `detectSuspiciousIP` : soit implémenter avec une source de télémétrie, soit supprimer et documenter.
- `checkDataClassification` : sortir du mode « lenient » pour les données CONFIDENTIAL.
- Vérifier l'usage réel de `decide()` (peu d'appelants en production aujourd'hui).

### T10 — Jeton d'impression : usage unique
Fichier : `src/print/print-token.service.ts`.
- Tester le rendu PDF sur staging, puis activer `PRINT_TOKEN_SINGLE_USE=true`.
- TTL par défaut déjà réduit à 60 s (`PRINT_TOKEN_TTL_SECONDS`).

### T11 — `trust proxy`
`src/main.ts` : aligner `TRUST_PROXY` sur le nombre **exact** de proxys réels (Cloudflare + Railway = 2 aujourd'hui).

### T12 — Pentest
- Plan de test : BOLA/IDOR multi-tenant, 2FA, onboarding, uploads, WebSocket, webhooks.
- Corriger les retours, re-tester.

### T13 — CI/CD sécurité
- `npm run security:check` en **job bloquant**.
- SAST (Semgrep/CodeQL), SCA (Dependabot), secrets scanning (gitleaks).
- Signer les artefacts, droits DB minimaux, sauvegardes chiffrées.

---

## 4. Commandes de référence

```bash
# Contrôle de posture (lecture seule)
npm run security:check

# Qualité
npx tsc --noEmit -p tsconfig.json
npm run build

# Tests ciblés sans base
npx jest src/auth/auth.service.spec.ts --runInBand --forceExit

# Audit ciblé
npm audit --omit=dev

# Tests nécessitant une base de TEST (jamais la prod)
npm run test:integration
npm run test:security
```

---

## 5. Fichiers clés modifiés (repères)

| Domaine | Fichiers |
|---|---|
| 2FA | `src/auth/auth.service.ts`, `src/auth/auth.controller.ts`, `src/user/user.entity.ts`, `src/auth/entities/auth-account.entity.ts` |
| Isolation tenant | `src/ia/ia.service.ts`, `src/staff/staff.service.ts`, `src/staff/services/*`, `src/appointment/appointment.service.ts`, `src/ordonnance/ordonnance.service.ts`, `src/message-interstructure/*`, `src/pharmacie/services/dispensation.service.ts` |
| Onboarding | `src/staff/services/invitation.service.ts`, `redis-invitation.store.ts`, `staff-onboarding.service.ts` |
| WebSocket | `src/clinical-context/gateways/clinical-context-websocket.gateway.ts` |
| Secrets/TLS | `src/security/secrets/secret-manager.service.ts`, `src/config/typeorm.config.ts`, `redis.config.ts`, `src/cache/redis-cache.service.ts`, `src/email/email.service.ts` |
| Erreurs/logs | `src/common/filters/all-exceptions.filter.ts`, `src/audit/audit.interceptor.ts`, `src/modules/developer/services/api-logging.interceptor.ts` |
| CORS/Infra | `src/config/cors.util.ts`, `src/main.ts`, `.dockerignore`, `.gitignore`, `docker-compose.security.yml` |
| Outils | `scripts/security-check.js`, `src/print/print-token.service.ts` |

---

## 6. ⚠️ Sécurité opérationnelle immédiate

- Les identifiants **Neon** et **Upstash** ont été exposés en clair : **rotation obligatoire**
  (mot de passe Postgres + token Redis) avant toute mise en production.
- Ne jamais écrire ces secrets dans un fichier versionné (`.env` est ignoré, `.dockerignore` exclut `.env*`).
- Migrations : exécuter `npm run migration:run` **avant/avec** le déploiement
  (la migration `1785000000000-WidenMfaSecretColumns` élargit `mfa_secret`/`twoFactorSecret` en `text`).
- Ordre de déploiement : **migration → code**.

---

## 7. Échecs de tests PRÉEXISTANTS (ne pas chercher à les corriger ici)

Ces suites échouent **avant** le durcissement ; elles ne sont pas des régressions :

- `src/staff/staff.controller.spec.ts` — providers DI manquants dans le module de test.
- `src/security/__tests__/access-decision.service.spec.ts` — erreur de typage `Record<StaffRole, number>`.
- `src/appointment/appointment.permissions.spec.ts`, `src/schedule/controllers/schedule.permissions.spec.ts`, autres `*.permissions.spec.ts` — attentes `ADMIN_HOPITAL` vs `SUPER_ADMIN`.
- `src/ia/ia.service.spec.ts` — test constructeur `GROQ_API_KEY` (environnement).
- `src/audit/audit.service.spec.ts` — erreur TS ligne ~154.
- `src/auth/services/auth-secure.service.spec.ts` — test « refreshTokens token binding » (mock membership).
- `src/config/database.config.spec.ts` — `connectionTimeoutMs` 15s vs 60s.
- `src/staff/tests/invitation-hierarchy.spec.ts` — import `staff-role.enum` inexistant.
- Tests d'**intégration** (`src/test/**`, `*.integration.spec.ts`, `rls-integration`, `performance`) — nécessitent une base.

---

## 8. Definition of Done (fin du chantier sécurité)

- [ ] 0 critique **et** 0 élevée en production (`npm audit --omit=dev`).
- [ ] `npm run security:check` : 0 FAIL.
- [ ] `test:integration` / `test:security` verts sur base de test.
- [ ] Pentest sans critique/élevée.
- [ ] Migration ESM NestJS 12 **ou** risque multer formellement accepté et documenté.
- [ ] Secrets rotés ; `SECRETS_STRICT=true` ; provider réel branché.
- [ ] RLS active sur les tables multi-tenant.
- [ ] CI : security-check bloquant + SAST/SCA/secrets scan.
- [ ] Aucune régression fonctionnelle constatée en canary.
