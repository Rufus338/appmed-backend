# 📋 PLAN D'IMPLÉMENTATION - STAFF MODULE REFACTORING

## 🎯 Objectifs
1. **Séparation des responsabilités** : Identity vs Membership
2. **Permissions correctes** : Utilisateur modifie son Identity, Admins modifient Membership
3. **Audit complet** : CREATE, UPDATE, DELETE staff avec permissions
4. **Architecture claire** : Frontend et Backend alignés

---

## 📊 ARCHITECTURE CLARIFIÉE

### Modèle de données

```
┌─────────────────────────────────────────────────────────────────┐
│ Identity (⊕ IMMUABLE sauf par utilisateur lui-même)             │
├─────────────────────────────────────────────────────────────────┤
│ - id (UUID)                                                      │
│ - fullName ✏️ (USER MODIFIABLE)                                  │
│ - email (SYSTÈME ONLY)                                          │
│ - phone ✏️ (USER MODIFIABLE)                                     │
│ - photoUrl ✏️ (USER MODIFIABLE)                                  │
│ - profession                                                     │
│ - specialities                                                   │
│ - verified, dataProcessingConsent                               │
└─────────────────────────────────────────────────────────────────┘
              ↓ (1:N - une Identity peut avoir plusieurs)
┌─────────────────────────────────────────────────────────────────┐
│ StaffMembership (⊕ MODIFIABLE par ADMINS)                       │
├─────────────────────────────────────────────────────────────────┤
│ - id (UUID)                                                      │
│ - identityId ←─── READONLY relation                             │
│ - structureId                                                    │
│ - positionTitle ✏️ (ADMIN MODIFIABLE)                            │
│ - matricule ✏️ (ADMIN MODIFIABLE)                                │
│ - departmentId ✏️ (ADMIN MODIFIABLE)                             │
│ - status ✏️ (ADMIN MODIFIABLE)                                   │
│ - startDate, endDate ✏️ (ADMIN MODIFIABLE)                       │
│ - createdAt, updatedAt                                          │
└─────────────────────────────────────────────────────────────────┘
              ↓ (1:N - un Membership peut avoir plusieurs)
┌─────────────────────────────────────────────────────────────────┐
│ MembershipRole (⊕ GÉRÉS par assign-role ENDPOINT)               │
├─────────────────────────────────────────────────────────────────┤
│ - id (UUID)                                                      │
│ - membershipId                                                   │
│ - role (MEDECIN_SIMPLE, etc.)                                  │
│ - scope (GLOBAL, DEPARTMENT, TEMPORARY, PROJECT)               │
│ - validFrom, validTo (TEMPORALITÉ)                             │
│ - assignedBy, revokedBy (AUDIT)                                │
└─────────────────────────────────────────────────────────────────┘
```

---

## ✅ CHANGEMENTS IMPLANTÉS

### Backend DTOs
- ✅ `UpdateIdentityDto` (nouveau) - nom, téléphone, photo, profession
- ✅ `UpdateMembershipDto` (nouveau) - poste, matricule, département, statut, dates

### Audit
- ✅ `AuditService` existe déjà
- ✅ `AuditResourceType.STAFF` existe
- ✅ Supports: CREATE, UPDATE, DELETE avec oldValues/newValues

---

## 🔴 À FAIRE

### PHASE 1: Backend Endpoints (PRIORITAIRE)

#### 1.1 StaffController: Séparer les endpoints

**AVANT** (Actuel - WRONG):
```typescript
PUT /api/staff/:id      // Mélange Identity + Membership
```

**APRÈS** (À FAIRE):
```typescript
// UTILISATEUR modifie son propre profil
PATCH /api/staff/me/identity       
  → UpdateIdentityDto
  → Permission: SELF ONLY
  → Appelle: staffService.updateMyIdentity(identityId, dto)

// ADMIN modifie le membership d'un staff
PATCH /api/staff/:membershipId/membership  
  → UpdateMembershipDto
  → Permission: ADMIN_HOPITAL, MEDECIN_DIRECTEUR
  → Appelle: staffService.updateMembership(membershipId, dto)
  → Audit: CREATE, UPDATE opérations

// Endpoint existant (garder)
GET /api/staff/memberships?page=1&limit=10
```

#### 1.2 StaffService: Implémenter les services

**updateMyIdentity(identityId: string, dto: UpdateIdentityDto)**
```typescript
- Vérifie que identityId appartient au currentUser
- Appelle Identity repository.update()
- Enregistre audit (resourceType: STAFF, action: UPDATE)
- Retourne Identity mise à jour
```

**updateMembership(membershipId: string, dto: UpdateMembershipDto)**
```typescript
- Charge membership + identity
- Met à jour les champs DTO
- Enregistre audit (action: UPDATE, oldValues, newValues)
- Retourne StaffMembership + Identity
```

#### 1.3 Audit pour Staff

**Opérations à auditier** (resourceType: STAFF):
- CREATE: createStaffInvitation() → auditService.log(CREATE)
- UPDATE: updateMembership() → auditService.log(UPDATE)
- DELETE: deleteStaffMember() → auditService.log(DELETE)

**Droits d'accès à l'audit**:
- Staff peut voir son propre audit
- Admins voient tout l'audit
- Endpoint: `GET /api/staff/:membershipId/audit`

---

### PHASE 2: Frontend Forms (APRÈS backend)

#### 2.1 Scinder EditStaffForm en deux

**EditIdentityForm.tsx** (Pour utilisateur - MOD PROFIL)
```typescript
- Affiche: fullName, phone, photoUrl, profession
- Endpoint: PATCH /api/staff/me/identity
- Permissions: SELF ONLY (toujours visible pour l'user)
- Boutons: "Enregistrer profil"
```

**EditMembershipForm.tsx** (Pour admins - MOD STAFF)
```typescript
- Affiche: positionTitle, matricule, departmentId, status, dates
- Endpoint: PATCH /api/staff/:membershipId/membership
- Permissions: ADMIN_HOPITAL, MEDECIN_DIRECTEUR
- Boutons: "Enregistrer affectation"
```

#### 2.2 StaffTable mise à jour
```typescript
- "Modifier profil" → ouvre EditIdentityForm (si SELF)
- "Modifier affectation" → ouvre EditMembershipForm (si ADMIN)
- Affiche audit link (si staff peut voir son audit)
```

---

## 📝 FICHIERS À MODIFIER

### Backend
```
src/staff/
  ├── dto/
  │   ├── update-identity.dto.ts              ✅ CRÉÉ
  │   ├── update-membership.dto.ts            ✅ CRÉÉ
  │   └── update-staff.dto.ts                 (KEEP pour legacy, DEPRECATE)
  ├── staff.controller.ts                    🔴 MODIFIER (ajouter endpoints)
  ├── staff.service.ts                       🔴 MODIFIER (ajouter updateMyIdentity, updateMembership)
  └── entities/
      └── staff-membership.entity.ts          (OK - KEEP)

src/audit/
  └── audit.service.ts                       ✅ (READY - juste utiliser)
```

### Frontend
```
src/features/staff/
  ├── EditStaffForm.tsx                      🔴 SPLIT en deux
  ├── EditIdentityForm.tsx                   🔴 À créer (NEW)
  ├── EditMembershipForm.tsx                 🔴 À créer (NEW)
  ├── StaffTable.tsx                         🔴 MODIFIER (UI + permissions)
  ├── types.ts                               ✅ (OK - UpdateIdentityDto existe)
  └── staffApi.ts                            🔴 MODIFIER (ajouter endpoints)
```

---

## 🔑 CLÉS DE SUCCÈS

1. **Identity = IMMUTABLE globalement** (sauf pour l'utilisateur)
2. **Membership = MUTABLE par admins** 
3. **Séparation des endpoints** = séparation des DTOs + permissions
4. **Audit = AUTO** (via interceptor + service)
5. **StaffIdentityMapping = LEGACY** (ne pas toucher - migration progressive)

---

## ⏱️ ESTIMATION

- Backend endpoints: 30 min
- Backend services: 30 min
- Audit integration: 15 min
- Frontend forms: 45 min
- **Total: ~2h**

