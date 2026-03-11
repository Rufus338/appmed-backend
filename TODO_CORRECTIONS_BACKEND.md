# 🔧 TODO: Corrections Nécessaires Backend

## 🔴 PRIORITÉ CRITIQUE

### 1. Ajouter `membershipId` à `UserInfoDto`

**Fichier**: [src/auth/dto/auth-response.dto.ts](src/auth/dto/auth-response.dto.ts)

```typescript
export class UserInfoDto {
  id!: number;
  email!: string;
  role!: string;
  type!: 'user' | 'staff';
  staffId?: number;
  staffRole?: string;

  // ✅ AJOUTER:
  membershipId?: string; // UUID du membership (si type=staff)
  structureId?: string; // UUID de la structure (si type=staff)
}
```

**Pourquoi**: Le frontend a besoin de `membershipId` pour remplir les DTOs de création (consultation, hospitalisation).

**Impact**: Critique - Sans cela, le frontend ne peut pas envoyer les bons IDs.

---

### 2. Ajouter `staffMembershipId` à `CreateFollowUpDto`

**Fichier**: [src/hospitalization/dto/create-followup.dto.ts](src/hospitalization/dto/create-followup.dto.ts)

```typescript
export class CreateFollowUpDto {
  hospitalizationId!: number;
  dateTime?: Date;
  type?: FollowUpType;
  notes!: string;

  // ✅ AJOUTER (OPTIONNEL):
  staffMembershipId?: string; // UUID - Si absent, utiliser depuis JWT

  // ... autres champs vitaux
}
```

**Pourquoi**: Permet explicitement au frontend de spécifier qui a créé le suivi. Sinon, inféré automatiquement du JWT.

**Impact**: Moyen - Fonctionne sans, mais meilleure traçabilité avec.

---

## 🟡 PRIORITÉ HAUTE

### 3. Normaliser le Nommage des IDs Staff

**Fichiers affectés**:

- [src/consultation/dto/create-consultation.dto.ts](src/consultation/dto/create-consultation.dto.ts) → `medecinMembershipId`
- [src/hospitalization/dto/create-hospitalization.dto.ts](src/hospitalization/dto/create-hospitalization.dto.ts) → `responsibleDoctorMembershipId`
- [src/hospitalization/hospitalization-followup.entity.ts](src/hospitalization/hospitalization-followup.entity.ts) → `staffMembershipId`

**Proposition**:

- Utiliser `staffMembershipId` comme champ standard dans tous les DTOs
- Ou créer des aliases/mappers pour convertir les noms

**Exemple harmonisé**:

```typescript
// CreateConsultationDto
medecinMembershipId!: string;     // ✅ Garder pour lecture facile
// Mapper vers: staffMembershipId dans l'entity

// CreateHospitalizationDto
responsibleDoctorMembershipId!: string;  // ✅ Garder pour clarté
// Mapper vers: staffMembershipId dans l'entity

// HospitalizationFollowUp Entity
staffMembershipId!: string;       // ✅ Standard interne
createdByMembershipId?: string;   // ✅ Audit trail
```

---

### 4. Mettre à Jour le Logique d'Assignation dans les Services

**Fichiers concernés**:

- [src/consultation/consultation.service.ts](src/consultation/consultation.service.ts) (hypothétique)
- [src/hospitalization/hospitalization.service.ts](src/hospitalization/hospitalization.service.ts) (hypothétique)

**Pattern à Implémenter**:

```typescript
// Dans le Service
async createFollowup(dto: CreateFollowUpDto, user: any) {
  // Récupérer membershipId du JWT
  const staffMembershipId = dto.staffMembershipId || user.membershipId;

  if (!staffMembershipId) {
    throw new BadRequestException('staffMembershipId requis');
  }

  const followup = new HospitalizationFollowUp();
  followup.hospitalizationId = dto.hospitalizationId;
  followup.staffMembershipId = staffMembershipId;
  followup.createdByMembershipId = user.membershipId;  // Audit
  followup.notes = dto.notes;
  // ... autres champs

  return this.repository.save(followup);
}
```

---

## 🟢 PRIORITÉ MOYENNE

### 5. Documenter les Conventions de Nommage

**Fichier à créer**: `src/common/conventions/NAMING_CONVENTIONS.md`

```markdown
# Conventions de Nommage - IDs et Références

## Types d'IDs

### ID Numérique (Ancien Système)

- **Format**: Entier positif
- **Usage**: Structures legacy, patients, départements
- **Exemple**: `patientId: 42`
- **Exceptions**: `User.id: 1` (table Users)

### UUID (Nouveau Système)

- **Format**: `550e8400-e29b-41d4-a716-446655440000`
- **Usage**: Identity, Membership, Structures modernes
- **Exemples**:
  - `Identity.id` → Identité professionnelle unique
  - `StaffMembership.id` → Contexte de travail
  - `Structure.publicId` → Hôpital/Clinique

## Conventions par Contexte

### Consultation

- `patientId: number` - Patient
- `medecinMembershipId: string` - Médecin (UUID)

### Hospitalisation

- `patientId: number` - Patient
- `responsibleDoctorMembershipId: string` - Médecin responsable (UUID)
- `departmentId: number` - Département

### HospitalizationFollowUp

- `hospitalizationId: number` - Référence hospitalisation
- `staffMembershipId: string` - Staff qui crée le suivi (UUID)
- `createdByMembershipId: string` - Audit trail (UUID)

## Règle d'Or

**Si c'est un Staff → Utiliser UUID du Membership**
**Si c'est un Patient → Utiliser ID Numérique**
```

---

## 🔵 PRIORITÉ BASSE (Nice-to-Have)

### 6. Créer un Mapper/DTO Base pour Staff

**Suggestion**: Classe parent pour tous les DTOs avec `staffMembershipId`

```typescript
// src/common/dto/staff-context.dto.ts
export abstract class StaffContextDto {
  /**
   * UUID du membership du staff qui effectue l'action
   * Si absent, sera récupéré depuis le JWT req.user.membershipId
   */
  staffMembershipId?: string;
}

// Usage:
export class CreateFollowUpDto extends StaffContextDto {
  hospitalizationId!: number;
  notes!: string;
  // ... autres champs
  // ✅ Hérite staffMembershipId?
}
```

### 7. Ajouter des Tests d'Intégration

**Scénarios à couvrir**:

1. Login Staff → Sélection Structure → JWT avec membershipId
2. Créer Consultation avec membershipId depuis JWT
3. Créer Hospitalisation avec membershipId depuis JWT
4. Créer FollowUp sans membershipId → Auto-assigné du JWT
5. Vérifier que createdByMembershipId est bien audité

---

## 📊 Matrice d'Impact

| Correctif                               | Criticité   | Effort | Impact Frontend | Impact Backend |
| --------------------------------------- | ----------- | ------ | --------------- | -------------- |
| #1: UserInfoDto membershipId            | 🔴 Critique | 5 min  | ✅ Haut         | ✅ Très bas    |
| #2: CreateFollowUpDto staffMembershipId | 🟡 Haute    | 10 min | ✅ Moyen        | ✅ Très bas    |
| #3: Normaliser nommage                  | 🟡 Haute    | 1 h    | ✅ Moyen        | ✅ Moyen       |
| #4: Logique assignation                 | 🟡 Haute    | 2 h    | ✅ Haut         | ✅ Haut        |
| #5: Documentation                       | 🟢 Moyenne  | 30 min | -               | ✅ Bas         |
| #6: Mapper base                         | 🔵 Basse    | 1 h    | ✅ Bas          | ✅ Bas         |
| #7: Tests intégration                   | 🔵 Basse    | 3 h    | ✅ Haut         | ✅ Haut        |

---

## ✅ Ordre de Priorité Recommandé

1. **IMMÉDIAT** (1-2h):
   - [ ] #1: Ajouter membershipId à UserInfoDto
   - [ ] #4: Corriger logique assignation dans services

2. **AUJOURD'HUI** (2-4h):
   - [ ] #2: Ajouter staffMembershipId à CreateFollowUpDto
   - [ ] #3: Normaliser nommage
   - [ ] #5: Documenter conventions

3. **CETTE SEMAINE** (4-6h):
   - [ ] #6: Créer mapper/DTO base
   - [ ] #7: Tests d'intégration

---

## 🧪 Tests de Validation Post-Correction

```bash
# Test 1: JWT contient membershipId
curl -X POST http://localhost:3000/auth/select-structure \
  -H "Content-Type: application/json" \
  -d '{
    "tempToken": "...",
    "membershipId": "660e8400-e29b-41d4-a716-446655440001"
  }' | jq '.accessToken | @base64d | jq .membershipId'

# Test 2: UserInfoDto contient membershipId (si applicable)
# Décoder le JWT et vérifier:
jq -R 'split(".")[1] | @base64d | fromjson | .membershipId' <<< "$token"

# Test 3: Créer Consultation avec membershipId
curl -X POST http://localhost:3000/consultation/create \
  -H "Authorization: Bearer $token" \
  -H "Content-Type: application/json" \
  -d '{
    "patientId": 42,
    "medecinMembershipId": "660e8400-e29b-41d4-a716-446655440001",
    "motifEtPlaintes": "Test"
  }' | jq '.id'

# Test 4: Créer FollowUp sans staffMembershipId
curl -X POST http://localhost:3000/hospitalization/followup/create \
  -H "Authorization: Bearer $token" \
  -H "Content-Type: application/json" \
  -d '{
    "hospitalizationId": 1,
    "notes": "Test"
  }' | jq '.staffMembershipId'
# Devrait retourner: "660e8400-e29b-41d4-a716-446655440001"
```

---

## 📝 Notes de Développement

- Ne pas supprimer les anciens champs (backward compatibility)
- Les DTOs Input peuvent avoir des alias (ex: `medecinMembershipId` = `staffMembershipId` en interne)
- Toujours extraire `membershipId` du JWT pour l'audit (`createdByMembershipId`)
- Valider que `membershipId` suit le format UUID avant sauvegarde
