# 🚀 QUICK START: Comprendre & Implémenter en 30 Minutes

**Si vous n'avez que 30 min, lisez CELA**

---

## ⏱️ Timeline

```
Minute 1-5:   Lire cette page (QUICK START)
Minute 5-15:  Lire SYNTHESE_EXECUTIVE.md
Minute 15-25: Lire section pertinente:
              - Frontend? → GUIDE_FRONTEND_MEMBERSHIPID.md #1-2
              - Backend? → RAPPORT_ANALYSE_BACKEND_LOGIN_STAFF.md #1-4
              - Arch?    → ARCHITECTURE_MEMBERSHIPID_FLOW.md
Minute 25-30: Poser questions / Planifier implémentation
```

---

## 💡 Les 3 Concepts Clés

### 1. JWT a un membershipId (UUID)

**Après login + sélection structure, le JWT contient**:

```json
{
  "membershipId": "660e8400-e29b-41d4-a716-446655440001",
  "type": "staff",
  "roles": ["MEDECIN"],
  ...
}
```

### 2. Frontend extrait membershipId et l'utilise

```javascript
const decoded = jwt_decode(localStorage.getItem('access_token'));
const medecinMembershipId = decoded.membershipId; // UUID ← À UTILISER
```

### 3. Backend valide et sauvegarde

```typescript
// Créer consultation avec membershipId du DTO
consultation.medecinMembershipId = dto.medecinMembershipId;
// Audit avec membershipId du JWT
consultation.createdByMembershipId = req.user.membershipId;
```

---

## 🎯 Points Critiques (Fix Immediately)

| Prob                                  | Status      | Fix                               | File                   |
| ------------------------------------- | ----------- | --------------------------------- | ---------------------- |
| UserInfoDto n'a pas membershipId      | ❌ Manquant | Ajouter: `membershipId?: string;` | `auth-response.dto.ts` |
| Frontend ne reçoit pas membershipId   | ❌ Manquant | Retourner dans UserInfoDto ou JWT | `auth.controller.ts`   |
| Services ne valident pas membershipId | ⚠️ Partiel  | Ajouter validation UUID           | Tous services          |

---

## 📝 Implémentation Minimale (Frontend)

### 1. Récupérer le Token

```typescript
const token = localStorage.getItem('access_token');
const decoded = jwt_decode(token);
console.log(decoded.membershipId); // "660e8400-..."
```

### 2. Remplir les DTOs

```typescript
// Consultation
const consultation = {
  patientId: 42,
  medecinMembershipId: decoded.membershipId, // ← CLÉE
  motifEtPlaintes: 'Fièvre',
};

// Hospitalisation
const hospitalization = {
  patientId: 42,
  responsibleDoctorMembershipId: decoded.membershipId, // ← CLÉE
  departmentId: 3,
  admissionReason: 'Pneumonie',
};

// Followup (NE PAS inclure staffMembershipId)
const followup = {
  hospitalizationId: 1,
  notes: 'Patient stable',
  // Backend le récupère du JWT
};
```

### 3. Envoyer avec Token

```typescript
const response = await fetch('/api/consultation/create', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(consultation),
});
```

---

## 📝 Implémentation Minimale (Backend)

### 1. Valider DTO

```typescript
// Dans ConsultationService.create()
if (!dto.medecinMembershipId) {
  throw new BadRequestException('medecinMembershipId required');
}

// Vérifier format UUID (optionnel mais bon)
const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (!uuidRegex.test(dto.medecinMembershipId)) {
  throw new BadRequestException('Invalid UUID format');
}
```

### 2. Charger & Vérifier Membership

```typescript
const membership = await this.membershipRepository.findOne({
  where: { id: dto.medecinMembershipId },
});

if (!membership) {
  throw new NotFoundException('Membership not found');
}

// Optionnel: Vérifier permissions
const canCreate =
  user.membershipId === dto.medecinMembershipId ||
  user.roles.includes('MEDECIN_CHEF_SERVICE');
if (!canCreate) {
  throw new BadRequestException('Permission denied');
}
```

### 3. Créer avec Audit

```typescript
const consultation = new Consultation();
consultation.patientId = dto.patientId;
consultation.medecinMembershipId = dto.medecinMembershipId; // ← Du DTO
consultation.createdByMembershipId = user.membershipId; // ← Du JWT (audit)
consultation.createdAt = new Date();

return this.repository.save(consultation);
```

---

## ⚠️ Erreurs Fréquentes à Éviter

### ❌ Mauvais

```javascript
// Frontend: Oublier le JWT
{
  patientId: 42,
  medecinMembershipId: null  // ❌ ERREUR!
}

// Backend: Ne pas valider
async create(dto) {
  consultation.medecinMembershipId = dto.medecinMembershipId;  // ❌ Pas de vérification
}

// Service: Oublier l'audit
consultation.createdByMembershipId = undefined;  // ❌ Audit perdu!
```

### ✅ Correct

```javascript
// Frontend: Extraire du JWT
const decoded = jwt_decode(token);
{
  patientId: 42,
  medecinMembershipId: decoded.membershipId  // ✅ UUID du JWT
}

// Backend: Valider UUID
if (!uuidRegex.test(dto.medecinMembershipId)) throw new Error();

// Service: Ajouter audit
consultation.createdByMembershipId = user.membershipId;  // ✅ Du JWT
```

---

## 🧪 Tests Rapides (Validation)

### Test 1: JWT contient membershipId

```bash
TOKEN="eyJh..."
echo $TOKEN | cut -d'.' -f2 | base64 -d | jq '.membershipId'
# Doit retourner: "660e8400-e29b-41d4-a716-446655440001"
```

### Test 2: Frontend peut créer consultation

```javascript
const consultation = {
  patientId: 42,
  medecinMembershipId: '660e8400-e29b-41d4-a716-446655440001',
  motifEtPlaintes: 'Test',
};

const response = await fetch('/api/consultation/create', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(consultation),
});

console.log(response.ok ? '✅ Succès' : '❌ Erreur');
```

### Test 3: BD contient les IDs

```sql
SELECT id, patientId, medecinMembershipId, createdByMembershipId
FROM consultations
ORDER BY id DESC LIMIT 1;
-- Doit montrer: medecinMembershipId et createdByMembershipId remplis
```

---

## 📚 Documentation à Consulter

| Besoin                  | Document                               | Sections   |
| ----------------------- | -------------------------------------- | ---------- |
| Vue d'ensemble          | SYNTHESE_EXECUTIVE.md                  | Tout       |
| Frontend implémentation | GUIDE_FRONTEND_MEMBERSHIPID.md         | #1-3       |
| Backend détails         | RAPPORT_ANALYSE_BACKEND_LOGIN_STAFF.md | #1-4       |
| Code prêt à copier      | EXEMPLES_CODE_IMPLEMENTATION.md        | #1-3       |
| Architecture visuelle   | ARCHITECTURE_MEMBERSHIPID_FLOW.md      | Diagrammes |
| Quoi corriger           | TODO_CORRECTIONS_BACKEND.md            | Tous       |
| Référence rapide        | REFERENCE_RAPIDE_TABLEAUX.md           | Tableaux   |
| Navigation globale      | INDEX_DOCUMENTATION.md                 | Tout       |

---

## ✅ Checklist: Avant Commit

- [ ] JWT de test contient membershipId
- [ ] Frontend extrait membershipId correctement
- [ ] DTO reçoit medecinMembershipId non-null
- [ ] Backend valide format UUID
- [ ] Membership existe en BD
- [ ] Permissions vérifiées (user peut créer pour ce membership)
- [ ] createdByMembershipId sauvegardé (audit)
- [ ] Tests passent
- [ ] Logs montrent les IDs corrects
- [ ] Response API retourne l'ID créé

---

## 🎬 Workflow Complet (5 minutes)

```
1. User login avec email/password
   ↓
2. POST /auth/unified-login
   ← Response: {tempToken, availableStructures[]}
   ↓
3. User sélectionne structure (qui a membershipId)
   ↓
4. POST /auth/select-structure {tempToken, membershipId}
   ← Response: {accessToken, refreshToken, membership}
   ↓
5. Frontend: Décoder JWT
   const decoded = jwt_decode(accessToken)
   const membershipId = decoded.membershipId  // "660e8400-..."
   ↓
6. Frontend: Créer consultation
   POST /consultation/create {
     patientId: 42,
     medecinMembershipId: membershipId,  // ← Utiliser JWT
     motifEtPlaintes: "..."
   }
   ↓
7. Backend: Valider & Créer
   - Vérifier medecinMembershipId format UUID
   - Charger Membership en BD
   - Vérifier permissions
   - Créer Consultation:
     medecinMembershipId = dto.medecinMembershipId
     createdByMembershipId = req.user.membershipId  (du JWT)
   ↓
8. Response: {id: 1, ...}
   ↓
SUCCÈS ✅
```

---

## 🆘 Si Vous Êtes Bloqué

### "Je ne comprends pas quoi faire"

→ Lire SYNTHESE_EXECUTIVE.md sections "Problèmes" et "Recommandations"

### "Comment extraire membershipId?"

→ GUIDE_FRONTEND_MEMBERSHIPID.md #1

### "Quel code utiliser?"

→ EXEMPLES_CODE_IMPLEMENTATION.md sections pertinentes

### "Quels fichiers modifier?"

→ TODO_CORRECTIONS_BACKEND.md

### "Je veux juste des diagrammes"

→ ARCHITECTURE_MEMBERSHIPID_FLOW.md

### "Donnez-moi les IDs à utiliser"

→ REFERENCE_RAPIDE_TABLEAUX.md #3-4

---

## 🎯 Résultat Attendu Après Implémentation

### Frontend

```javascript
✅ localStorage.getItem('access_token') contient membershipId
✅ jwt_decode(token).membershipId retourne une UUID
✅ Formulaire consultation rempli avec medecinMembershipId
✅ Formulaire hospitalisation rempli avec responsibleDoctorMembershipId
✅ Followup créé sans error sur staffMembershipId
```

### Backend

```typescript
✅ Consultation.medecinMembershipId = UUID (sauvegardé)
✅ Consultation.createdByMembershipId = UUID (audit)
✅ Hospitalization.responsibleDoctorMembershipId = UUID (sauvegardé)
✅ HospitalizationFollowUp.staffMembershipId = UUID (auto-assigné du JWT)
✅ HospitalizationFollowUp.createdByMembershipId = UUID (audit)
✅ Tous les IDs validés (format UUID)
```

### Tests

```bash
✅ POST /consultation/create retourne 200 OK
✅ POST /hospitalization/create retourne 200 OK
✅ POST /hospitalization/followup/create retourne 200 OK
✅ IDs en BD correspondent aux DTOs envoyés
✅ Audit trail complet (createdByMembershipId présent)
```

---

## 📞 Questions Fréquentes (Réponses Rapides)

**Q: Par où je commence?**  
A: Lire cette page (QUICK START) + SYNTHESE_EXECUTIVE.md = 10 min

**Q: Qu'est-ce qu'un membershipId?**  
A: UUID qui identifie "Dr. Dupont @ Hôpital A, Cardiologie"

**Q: Comment obtenir membershipId?**  
A: JWT après login: `jwt_decode(token).membershipId`

**Q: Dois-je l'envoyer dans tous les formulaires?**  
A: Oui pour Consultation & Hospitalisation. Non pour Followup (auto depuis JWT)

**Q: Et si c'est un User (ancien système)?**  
A: Pas de membershipId, utiliser `id` numérique à la place

**Q: Combien de temps pour implémenter?**  
A: 6-8h (2h fix critique + 4h tests + 2h documentation)

**Q: Y a-t-il du code prêt?**  
A: Oui! EXEMPLES_CODE_IMPLEMENTATION.md (copier-coller)

**Q: Comment tester?**  
A: REFERENCE_RAPIDE_TABLEAUX.md #12 (commandes bash)

**Q: Et les permissions?**  
A: Vérifier: `user.membershipId === dto.medecinMembershipId` ou `CHEF_SERVICE` role

**Q: Que faire si membershipId absent?**  
A: Error 400. User doit complétement login (étape 2: sélectionner structure)

---

## 🚀 Prochains Pas

1. **Lire** SYNTHESE_EXECUTIVE.md (5 min)
2. **Lire** document pertinent à votre rôle (15 min)
3. **Consulter** TODO_CORRECTIONS_BACKEND.md (5 min)
4. **Implémenter** en utilisant EXEMPLES_CODE_IMPLEMENTATION.md
5. **Tester** avec REFERENCE_RAPIDE_TABLEAUX.md #12
6. **Valider** avec checklist ci-dessus ✅

**Vous êtes prêt! 🎉**
