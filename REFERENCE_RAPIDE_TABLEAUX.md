# 📋 REFERENCE RAPIDE: Tableaux & Données

**Pour consultation rapide sans lire les documents complets**

---

## 1️⃣ Réponse aux Questions Clés

| Question                                                    | Réponse Courte                                                               | Document Détaillé                                                                                            |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Comment la réponse de login retourne les données staff?** | 2 étapes: (1) tempToken + structures, (2) accessToken + tokens               | [RAPPORT #1-2](RAPPORT_ANALYSE_BACKEND_LOGIN_STAFF.md#1️⃣-réponse-de-login---structure-complète)              |
| **membershipId ou staffMembershipId est retourné?**         | ✅ membershipId dans JWT, ❌ pas dans UserInfoDto                            | [SYNTHESE p2](SYNTHESE_EXECUTIVE.md#2️⃣-est-ce-que-membershipid-ou-staffmembershipid-est-retourné)            |
| **Comment envoyer staffMembershipId dans formulaires?**     | Extraire du JWT: `decoded.membershipId` → `medecinMembershipId`              | [GUIDE #2](GUIDE_FRONTEND_MEMBERSHIPID.md#2-remplissage-des-formulaires)                                     |
| **Quels DTOs et controllers?**                              | AuthController (3 endpoints), 5 DTOs (auth + consultation + hospitalisation) | [RAPPORT #4-5](RAPPORT_ANALYSE_BACKEND_LOGIN_STAFF.md#4️⃣-comment-les-formulaires-envoient-staffmembershipid) |

---

## 2️⃣ Structure JWT (Access Token - Staff)

```
Claim                    | Type   | Valeur Exemple              | Usage
─────────────────────────┼────────┼─────────────────────────────┼──────────────────
sub                      | UUID   | 550e8400-e29b-41d4-a716-... | Identity globale
type                     | string | "staff"                     | Identifier token type
membershipId ✅          | UUID   | 660e8400-e29b-41d4-a716-... | Contexte travail (CLÉE!)
structureId              | UUID   | 550e8400-e29b-41d4-a716-... | Structure/hôpital
departmentId             | UUID   | 770e8400-e29b-41d4-a716-... | Département optionnel
userId                   | number | 1                           | ID numérique backend
roles                    | array  | ["MEDECIN", "CHEF_SERVICE"]| Permissions
sessionId                | string | "sess-123456"              | Token binding
deviceFingerprint        | string | "abc123..."                | Token binding
userAgentHash            | string | "hash123"                  | Token binding
ipAddressHash            | string | "hash456"                  | Token binding
jti                      | string | UUID                        | JWT ID unique
iat                      | number | 1706745600                 | Timestamp émission
exp                      | number | 1706749200                 | Timestamp expiration (+3600s)
```

---

## 3️⃣ DTOs: Où Utiliser membershipId?

### Consultation

```
CreateConsultationDto {
  patientId: number,                  # 42 (numérique)
  medecinMembershipId: string,        # "660e8400-..." ← JWT decoded.membershipId
  motifEtPlaintes: string,
  ...
}
```

### Hospitalisation

```
CreateHospitalizationDto {
  patientId: number,                  # 42 (numérique)
  responsibleDoctorMembershipId: string,  # "660e8400-..." ← JWT decoded.membershipId
  departmentId: number,               # 3 (numérique)
  admissionReason: string,
  ...
}
```

### Followup (Special: sans membershipId)

```
CreateFollowUpDto {
  hospitalizationId: number,          # 1 (numérique)
  notes: string,
  temperature: number,
  bloodPressure: string,
  # ❌ PAS DE staffMembershipId ici
  # Backend récupère: user.membershipId (du JWT)
}

# Stocké en BD:
HospitalizationFollowUp {
  staffMembershipId: "660e8400-...",      # ← Auto-assigné du JWT
  createdByMembershipId: "660e8400-...",  # ← Audit
}
```

---

## 4️⃣ Endpoints Login

| Endpoint                 | Méthode | Requête                 | Réponse                                            | Étape         |
| ------------------------ | ------- | ----------------------- | -------------------------------------------------- | ------------- |
| `/auth/unified-login`    | POST    | email, password         | tempToken, identity, availableStructures[]         | 1/2           |
| `/auth/select-structure` | POST    | tempToken, membershipId | accessToken, refreshToken, membership, permissions | 2/2           |
| `/auth/refresh`          | POST    | refreshToken            | accessToken, refreshToken                          | Token refresh |

---

## 5️⃣ IDs: Types et Formats

| Nom                   | Type   | Format         | Exemple                                | Usage                           |
| --------------------- | ------ | -------------- | -------------------------------------- | ------------------------------- |
| `sub` / Identity ID   | UUID   | 8-4-4-4-12 hex | `550e8400-e29b-41d4-a716-446655440000` | Identification globale personne |
| `membershipId` ✅     | UUID   | 8-4-4-4-12 hex | `660e8400-e29b-41d4-a716-446655440001` | **Contexte travail (CLÉE!)**    |
| `structureId`         | UUID   | 8-4-4-4-12 hex | `550e8400-e29b-41d4-a716-446655551111` | Structure/hôpital               |
| `departmentId`        | UUID   | 8-4-4-4-12 hex | `770e8400-e29b-41d4-a716-446655440002` | Département                     |
| `patientId`           | Entier | Numérique      | `42`                                   | Patient (ancien système)        |
| `departmentId` (hosp) | Entier | Numérique      | `3`                                    | Département (legacy)            |
| `staffId` (legacy)    | Entier | Numérique      | `15`                                   | Staff ancien système            |

---

## 6️⃣ Récapitulatif: Quoi Envoyer Depuis le Frontend

```javascript
// STEP 1: Après Login + Sélection Structure
const token = localStorage.getItem('access_token');
const decoded = jwt_decode(token);

console.log('membershipId:', decoded.membershipId);      // UUID ← À UTILISER
console.log('structureId:', decoded.structureId);        // UUID (info)
console.log('roles:', decoded.roles);                    // Array

// STEP 2: Créer Consultation
{
  patientId: 42,                                          // Sélection patient
  medecinMembershipId: decoded.membershipId,              // ← ICI (UUID)
  motifEtPlaintes: "Fièvre",                              // Form input
}

// STEP 3: Créer Hospitalisation
{
  patientId: 42,                                          // Sélection
  responsibleDoctorMembershipId: decoded.membershipId,    // ← ICI (UUID)
  departmentId: 3,                                        // Sélection dept
  admissionReason: "Pneumonie",                           // Form input
}

// STEP 4: Créer Followup
{
  hospitalizationId: 1,                                   // FK
  notes: "Patient stable",                                // Form input
  temperature: 37.2,                                      // Vital
  // ❌ PAS DE membershipId ici - Backend le récupère du JWT
}
```

---

## 7️⃣ Fichiers à Modifier (Backend)

| Priorité    | Fichier                                          | Modification                                            | Impact                            |
| ----------- | ------------------------------------------------ | ------------------------------------------------------- | --------------------------------- |
| 🔴 IMMÉDIAT | `src/auth/dto/auth-response.dto.ts`              | Ajouter `membershipId?`, `structureId?` à `UserInfoDto` | Frontend peut accéder directement |
| 🔴 IMMÉDIAT | `src/consultation/consultation.service.ts`       | Valider & utiliser `medecinMembershipId` du DTO         | Sauvegarde correcte               |
| 🔴 IMMÉDIAT | `src/hospitalization/hospitalization.service.ts` | Valider & utiliser `responsibleDoctorMembershipId`      | Sauvegarde correcte               |
| 🟡 HAUTE    | `src/hospitalization/dto/create-followup.dto.ts` | Ajouter `staffMembershipId?: string` optionnel          | Traçabilité explicite             |
| 🟡 HAUTE    | Services (consultation, hosp)                    | Utiliser `staffMembershipId` depuis DTO ou JWT          | Cohérence                         |
| 🟢 MOYENNE  | Tous les DTOs                                    | Ajouter `@ApiProperty` documentation                    | Swagger claire                    |

---

## 8️⃣ Checklist: Avant d'Envoyer les Requêtes

### Frontend

- [ ] JWT stocké dans localStorage
- [ ] Décoder JWT avec `jwt_decode()`
- [ ] Vérifier `decoded.membershipId` existe et est UUID
- [ ] Vérifier `decoded.type === 'staff'`
- [ ] Utiliser `decoded.membershipId` comme `medecinMembershipId` ou `responsibleDoctorMembershipId`
- [ ] NE PAS envoyer `staffMembershipId` dans FollowUp DTO
- [ ] Ajouter `Authorization: Bearer {token}` header

### Backend

- [ ] Valider `medecinMembershipId` format UUID
- [ ] Vérifier membership existe en BD
- [ ] Vérifier permissions utilisateur vs membership fourni
- [ ] Sauvegarder `medecinMembershipId` comme fourni dans DTO
- [ ] Sauvegarder `createdByMembershipId` = `req.user.membershipId` (audit)
- [ ] Logger les erreurs de validation
- [ ] Retourner ID créé dans réponse

---

## 9️⃣ Problèmes Identifiés vs Solutions

| Problème                                                            | Severité    | Solution Rapide                                                     |
| ------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------- |
| `UserInfoDto` n'a pas `membershipId`                                | 🔴 CRITIQUE | Ajouter: `membershipId?: string;`                                   |
| Nommage incohérent (`medecin...` vs `responsible...` vs `staff...`) | 🔴 CRITIQUE | Normaliser sur `staffMembershipId` partout                          |
| `CreateFollowUpDto` sans `staffMembershipId`                        | 🟡 HAUTE    | Ajouter optionnel: `staffMembershipId?: string;`                    |
| Frontend ne sait pas extraire membershipId                          | 🟡 HAUTE    | Documenter: `jwt_decode(token).membershipId`                        |
| Pas de validation membershipId format UUID                          | 🟡 HAUTE    | Ajouter regex validation dans DTO                                   |
| Permissions non vérifiées (qui peut créer pour qui)                 | 🟡 HAUTE    | Checker: `user.membershipId === dto.membershipId` ou `CHEF_SERVICE` |
| Pas de tests d'intégration                                          | 🟢 MOYENNE  | Créer Jest tests (voir EXEMPLES_CODE_IMPLEMENTATION.md)             |

---

## 🔟 Timing Implémentation

```
Correction                           | Effort | Complet? | Validé?
─────────────────────────────────────┼────────┼──────────┼─────────
1. UserInfoDto + membershipId        | 15 min | 2024-02-01 | À tester
2. Service consultation validation   | 30 min | À faire | À tester
3. Service hosp validation          | 30 min | À faire | À tester
4. CreateFollowUpDto staffMembershipId | 20 min | À faire | À tester
5. Normaliser nommage               | 1h     | À faire | À tester
6. Documenter conventions           | 30 min | À faire | Review
7. Tests d'intégration              | 2h     | À faire | CI/CD
─────────────────────────────────────┼────────┼──────────┼─────────
TOTAL                               | 6.5h   | 0%       | 0%
```

---

## 1️⃣1️⃣ Erreurs Courantes Frontend

| Erreur                                 | Cause                                            | Solution                                             |
| -------------------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| "medecinMembershipId is undefined"     | Ne pas décoder JWT                               | `const decoded = jwt_decode(token)`                  |
| "Invalid UUID format"                  | membershipId mal copié/formaté                   | Vérifier: `decoded.membershipId` (pas de whitespace) |
| "Membership not found"                 | membershipId d'une autre structure               | User doit sélectionner la bonne structure au login   |
| "Permission denied"                    | Envoyer `medecinMembershipId` différent du token | Utiliser `decoded.membershipId` directement          |
| "Token invalid: membershipId manquant" | C'est un token User (ancien), pas Staff          | Connexion incorrect (doit être staff)                |
| "401 Unauthorized"                     | Token expiré                                     | Implémenter token refresh avec interceptor           |

---

## 1️⃣2️⃣ Commandes Utiles

### Décoder JWT dans Terminal

```bash
# Extraire et décoder le JWT
TOKEN="eyJh..."
echo $TOKEN | cut -d'.' -f2 | base64 -d | jq .

# Vérifier expiration
TOKEN="eyJh..."
PAYLOAD=$(echo $TOKEN | cut -d'.' -f2 | base64 -d)
echo $PAYLOAD | jq -r '.exp' | xargs -I {} date -d @{}

# Chercher membershipId
TOKEN="eyJh..."
echo $TOKEN | cut -d'.' -f2 | base64 -d | jq '.membershipId'
```

### Tests API

```bash
# Login
curl -X POST http://localhost:3000/auth/unified-login \
  -H "Content-Type: application/json" \
  -d '{"email": "dr@hopital.com", "password": "pass123"}'

# Select structure
curl -X POST http://localhost:3000/auth/select-structure \
  -H "Content-Type: application/json" \
  -d '{"tempToken": "...", "membershipId": "660e8400-..."}'

# Create consultation (avec token)
curl -X POST http://localhost:3000/consultation/create \
  -H "Authorization: Bearer eyJh..." \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": 42,
    "medecinMembershipId": "660e8400-e29b-41d4-a716-446655440001",
    "motifEtPlaintes": "Fièvre"
  }'
```

---

## 1️⃣3️⃣ Métriques de Succès

Après implémentation, vérifier:

| Métrique                                | Avant       | Après       | ✅ Critère             |
| --------------------------------------- | ----------- | ----------- | ---------------------- |
| Tests consultation avec membershipId    | 0           | ✅ 5+       | Pass 100%              |
| Tests hospitalisation avec membershipId | 0           | ✅ 5+       | Pass 100%              |
| Tests followup auto-assignation         | 0           | ✅ 3+       | Pass 100%              |
| Frontend peut créer consultation        | ❌ Échoue   | ✅ Succès   | ID retourné            |
| Frontend peut créer hospitalisation     | ❌ Échoue   | ✅ Succès   | ID retourné            |
| Frontend peut créer followup            | ❌ Échoue   | ✅ Succès   | ID retourné            |
| JWT contient membershipId               | ✅ Oui      | ✅ Confirmé | `decoded.membershipId` |
| Audit trail avec createdByMembershipId  | ❌ Manquant | ✅ Présent  | Logs vérifiés          |
| Validation permissions membershipId     | ❌ Non      | ✅ Oui      | Permission test        |
| Couverture tests                        | ~20%        | ~80%        | Cible >80%             |

---

## 🎯 Version Courte: Les 3 Règles Essentielles

```
RÈGLE #1: JWT contient membershipId
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const decoded = jwt_decode(token);
const membershipId = decoded.membershipId;  // UUID string


RÈGLE #2: Utiliser membershipId pour identifiants staff
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
{
  patientId: 42,                  // Numérique ← Ancien système
  medecinMembershipId: membershipId,  // UUID ← Nouveau système
}


RÈGLE #3: Backend récupère membershipId du JWT pour audit
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
async create(dto, req) {
  const createdByMembershipId = req.user.membershipId;  // Du JWT

  consultation.medecinMembershipId = dto.medecinMembershipId;  // Du DTO
  consultation.createdByMembershipId = createdByMembershipId;  // Du JWT (audit)
}
```

---

## 📞 Support Rapide

**"Je ne sais pas par où commencer"**  
→ Lire SYNTHESE_EXECUTIVE.md (5 min), puis GUIDE_FRONTEND_MEMBERSHIPID.md ou RAPPORT_ANALYSE_BACKEND_LOGIN_STAFF.md selon rôle

**"Le JWT ne contient pas membershipId"**  
→ Vérifier que l'utilisateur a complété /auth/select-structure (étape 2 du login)

**"Frontend dit membershipId undefined"**  
→ Vérifier: `const decoded = jwt_decode(token); console.log(decoded);`

**"Backend dit Membership not found"**  
→ Vérifier: Le membershipId envoyé correspond au JWT, format UUID, sans espaces

**"Permission denied"**  
→ Vérifier: `req.user.membershipId === dto.medecinMembershipId` ou user a rôle CHEF_SERVICE
