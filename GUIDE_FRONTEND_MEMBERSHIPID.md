# 🚀 GUIDE FRONTEND: Comment Utiliser membershipId Après Login

## 1. Réception du JWT et Extraction du membershipId

### Pour Staff (Nouveau Système):

```javascript
// Après login et sélection de structure
const token = localStorage.getItem('access_token');
const decoded = jwt_decode(token);

console.log(decoded.membershipId); // "550e8400-e29b-41d4-a716-446655440000"
console.log(decoded.sub); // Identity ID (UUID)
console.log(decoded.type); // "staff"
console.log(decoded.roles); // ["MEDECIN", "MEDECIN_CHEF_SERVICE"]
```

**Structure du JWT Staff**:

```typescript
{
  sub: "550e8400-e29b-41d4-a716-446655440000",      // Identity UUID
  type: "staff",
  membershipId: "660e8400-e29b-41d4-a716-446655440001", // ✅ À UTILISER
  structureId: "550e8400-e29b-41d4-a716-446655551111",
  departmentId: "770e8400-e29b-41d4-a716-446655440002",
  userId: 1,
  roles: ["MEDECIN"],
  ...
}
```

---

## 2. Remplissage des Formulaires

### A. Création Consultation

```typescript
// DTOs à remplir
class CreateConsultationDto {
  patientId!: number; // ID numérique du patient (de la sélection)
  medecinMembershipId!: string; // ✅ Depuis JWT decoded.membershipId
  motifEtPlaintes?: string;
  // ... autres champs
}

// Code Frontend
const consultation = {
  patientId: selectedPatient.id, // Numérique: 42
  medecinMembershipId: decoded.membershipId, // UUID: "660e8400-..."
  motifEtPlaintes: 'Fièvre persistante',
};

await api.post('/consultation/create', consultation);
```

---

### B. Création Hospitalisation

```typescript
// DTOs à remplir
class CreateHospitalizationDto {
  patientId!: number;
  responsibleDoctorMembershipId!: string; // ✅ Depuis JWT decoded.membershipId
  departmentId!: number; // ID numérique
  admissionReason!: string;
  admissionDate!: Date;
}

// Code Frontend
const hospitalization = {
  patientId: selectedPatient.id,
  responsibleDoctorMembershipId: decoded.membershipId, // UUID
  departmentId: 3, // Numérique (sélectionné par user)
  admissionReason: 'Pneumonie sévère',
  admissionDate: new Date(),
};

await api.post('/hospitalization/create', hospitalization);
```

---

### C. Création Suivi d'Hospitalisation (Followup)

```typescript
// ⚠️ ATTENTION: CreateFollowUpDto N'a PAS de champ staffMembershipId
// → Le backend le récupère automatiquement du JWT

class CreateFollowUpDto {
  hospitalizationId!: number;
  dateTime?: Date;
  type?: FollowUpType;
  notes!: string;
  temperature?: number;
  bloodPressure?: string;
  // ... autres champs
  // ❌ PAS de staffMembershipId ici
}

// Code Frontend
const followup = {
  hospitalizationId: 123,
  dateTime: new Date(),
  notes: 'Patient stable',
  temperature: 37.2,
  bloodPressure: '120/80',
  // Le backend récupère staffMembershipId depuis req.user.membershipId
};

await api.post('/hospitalization/followup/create', followup);
```

---

## 3. Stockage et Récupération Recommandés

### Option A: Stocker membershipId dans le localStorage

```javascript
// Après login réussi
const decoded = jwt_decode(token);
localStorage.setItem('membershipId', decoded.membershipId);
localStorage.setItem('structureId', decoded.structureId);
localStorage.setItem('userRole', decoded.roles[0]);

// Utilisation dans les formulaires
const membershipId = localStorage.getItem('membershipId');
```

### Option B: Context/Store (React, Vue, Vuex)

```javascript
// React Context example
const authContext = useAuth();
const membershipId = authContext.membershipId; // Récupéré du JWT au login
```

### Option C: Décoder à chaque usage (Plus sûr)

```javascript
function getMembershipIdFromToken() {
  const token = localStorage.getItem('access_token');
  if (!token) return null;

  try {
    const decoded = jwt_decode(token);
    return decoded.membershipId;
  } catch (error) {
    console.error('Token invalide');
    return null;
  }
}

// Utilisation
const medecinMembershipId = getMembershipIdFromToken();
```

---

## 4. Validation Frontend

```typescript
// Vérifier que membershipId est présent et valide
function validateMembershipId(token: string): boolean {
  try {
    const decoded = jwt_decode(token);

    // Vérifier que c'est un token staff
    if (decoded.type !== 'staff') {
      console.error("Ce token n'est pas de type staff");
      return false;
    }

    // Vérifier que membershipId existe
    if (!decoded.membershipId || typeof decoded.membershipId !== 'string') {
      console.error('membershipId manquant ou invalide');
      return false;
    }

    // Vérifier format UUID (optionnel mais recommandé)
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(decoded.membershipId)) {
      console.error("membershipId n'a pas le format UUID");
      return false;
    }

    return true;
  } catch (error) {
    console.error('Erreur validation token:', error);
    return false;
  }
}
```

---

## 5. Gestion des Erreurs Courantes

### Erreur: "medecinMembershipId est obligatoire"

```javascript
// ❌ Mauvais
{
  patientId: 42,
  medecinMembershipId: null,  // ERREUR!
}

// ✅ Correct
{
  patientId: 42,
  medecinMembershipId: decoded.membershipId,  // UUID string
}

// Vérifier:
const memberId = decoded.membershipId;
if (!memberId) {
  console.error('membershipId not found in token');
  // Redemander login avec sélection de structure
}
```

### Erreur: "Token invalide: membershipId manquant"

```javascript
// Cela signifie que c'est un token User (ancien système), pas Staff
if (decoded.type !== 'staff') {
  console.error("Cet utilisateur n'est pas un staff");
  // Rediriger vers interface User
}
```

### Erreur: "Membership invalide ou inactif"

```javascript
// Le membership sélectionné n'est pas actif
// → Redemander la sélection de structure lors du login
// L'endpoint POST /auth/select-structure doit être utilisé
```

---

## 6. Checklist pour Frontend

- [ ] Après login staff, appeler `POST /auth/select-structure` avec un membershipId
- [ ] Vérifier que le token retourné contient `membershipId`
- [ ] Stocker `membershipId` dans localStorage ou context
- [ ] Utiliser `membershipId` comme `medecinMembershipId` dans CreateConsultationDto
- [ ] Utiliser `membershipId` comme `responsibleDoctorMembershipId` dans CreateHospitalizationDto
- [ ] Ne PAS envoyer `staffMembershipId` dans CreateFollowUpDto (backend le récupère du JWT)
- [ ] Valider que `membershipId` suit le format UUID (8-4-4-4-12 hexadécimal)
- [ ] Tester avec les endpoints et vérifier que les IDs sont bien sauvegardés en BD

---

## 7. Tableau Récapitulatif

| Champ                           | Type      | Source                     | DTO                | Exemple             |
| ------------------------------- | --------- | -------------------------- | ------------------ | ------------------- |
| `membershipId`                  | UUID      | JWT `decoded.membershipId` | ✅ Consultation    | `660e8400-...`      |
| `medecinMembershipId`           | UUID      | JWT `decoded.membershipId` | ✅ Consultation    | `660e8400-...`      |
| `responsibleDoctorMembershipId` | UUID      | JWT `decoded.membershipId` | ✅ Hospitalization | `660e8400-...`      |
| `staffMembershipId`             | UUID      | Automatique du JWT         | ❌ FollowUp        | Le backend l'ajoute |
| `patientId`                     | Numérique | Sélection patient          | ✅ All             | `42`                |
| `departmentId`                  | Numérique | Sélection/dropdown         | ✅ Hospitalization | `3`                 |
| `sub` (Identity)                | UUID      | JWT `decoded.sub`          | ℹ️ Info seulement  | `550e8400-...`      |

---

## 8. Exemple Complet: Créer une Consultation

```typescript
import jwtDecode from 'jwt-decode';

async function createConsultation(patientId: number) {
  // 1. Récupérer le token
  const token = localStorage.getItem('access_token');
  if (!token) {
    console.error('Pas de token, redirection login');
    window.location.href = '/login';
    return;
  }

  // 2. Décoder et extraire membershipId
  let decoded;
  try {
    decoded = jwtDecode(token);
  } catch (error) {
    console.error('Token invalide:', error);
    window.location.href = '/login';
    return;
  }

  const medecinMembershipId = decoded.membershipId;
  if (!medecinMembershipId) {
    console.error('membershipId absent du token. Type:', decoded.type);
    alert('Vous devez sélectionner une structure pour continuer');
    return;
  }

  // 3. Préparer le DTO
  const dto = {
    patientId,
    medecinMembershipId,
    motifEtPlaintes: document.getElementById('motif').value,
    histoireMaladie: document.getElementById('histoire').value,
    // ... autres champs du formulaire
  };

  // 4. Envoyer
  try {
    const response = await fetch('/api/consultation/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Erreur création consultation');
    }

    const consultation = await response.json();
    console.log('Consultation créée:', consultation.id);
    // Redirection ou notification succès
  } catch (error) {
    console.error('Erreur:', error.message);
    alert('Erreur: ' + error.message);
  }
}
```
