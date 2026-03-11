# 🔄 MIGRATION DES FLOWS: ACTUEL vs NOUVEAU

## 📊 **VUE GLOBALE**

### **ACTUEL (Problématique)**
```
INSCRIPTION HOPITAL → User créé → ADMIN_LOCAL implicite
         ↓
CRÉER STAFF → Staff créé + lié à User (problématique si multi-hôpitaux)
         ↓
LOGIN UNIFIÉ → Cherche Staff OU User → Token ambigu (pas de contexte)
         ↓
❌ RÉSULTAT: Conflit si staff dans 2 hôpitaux
```

### **NOUVEAU (Sécurisé)**
```
INSCRIPTION STRUCTURE → Structure créée + Identity + AuthAccount + Membership
         ↓
CRÉATION STAFF (OPTION A) → Ajouter membership à Identity existante
         OPTION B → Créer Identity + AuthAccount + membership
         ↓
LOGIN ÉTAPE 1 → Email + Password → Retourne structures disponibles
         ↓
LOGIN ÉTAPE 2 → Choisir structure → Token contextualisé
         ↓
✅ RÉSULTAT: Multi-hôpital élégant et sécurisé
```

---

## 🔐 **FLUX INSCRIPTION**

### **ACTUEL: Hopital**
```typescript
POST /auth/register
{
  "username": "hopital_central",
  "email": "admin@hopital.com",
  "password": "...",
  "legalName": "Hôpital Central",
  // ... autres champs
}

// Backend
async register() {
  const user = new User();
  user.role = UserRole.ADMIN;  // ← Implicite, confus
  await userRepository.save(user);
  
  // ❌ Pas de Staff = incomplétude
  // ❌ Token sans contexte
  return token;
}
```

### **NOUVEAU: Structure**
```typescript
POST /structures/register
{
  "email": "admin@hopital.com",
  "password": "...",
  "legalName": "Hôpital Central",
  "contactName": "Dr. Jean Dupont"
}

// Backend
async registerStructure() {
  // ÉTAPE 1: Créer Identity (identité humaine)
  const identity = new Identity({
    fullName: "Dr. Jean Dupont",
    email: "admin@hopital.com"  // ← GLOBAL unique
  });
  
  // ÉTAPE 2: Créer AuthAccount (authentification)
  const authAccount = new AuthAccount({
    email: "admin@hopital.com",  // ← GLOBAL unique
    passwordHash: hash(password),
    identity: identity
  });
  
  // ÉTAPE 3: Créer Structure
  const structure = new Structure({
    name: "Hôpital Central",
    email: "admin@hopital.com"  // ← Email STRUCTURE, peut être différent
  });
  
  // ÉTAPE 4: Créer Membership
  const membership = new StaffMembership({
    identity: identity,
    structure: structure,
    role: StaffRole.ADMIN_HOPITAL  // ← Explicite
  });
  
  // ✅ Tous les éléments sont clairs et séparés
}
```

---

## 🔑 **FLUX CONNEXION (CRITICAL)**

### **ACTUEL: 1 Étape (Problématique)**
```typescript
POST /auth/login
{
  "email": "dr.martin@hopital.com",
  "password": "..."
}

// Backend
async login() {
  // Cherche STAFF
  const staff = await staffRepository.findOne({ email });
  
  if (staff) {
    // ❌ PROBLÈME: Si staff travaille dans 2 hôpitaux?
    // ❌ Quel hôpital utiliser? staff.user existe partout
    return generateStaffTokens(staff);
  }
  
  // Cherche USER
  const user = await userRepository.findOne({ email });
  if (user) return generateUserTokens(user);
}

// ❌ RÉSULTAT: Token sans contexte de structure
```

### **NOUVEAU: 2 Étapes (Sécurisé)**

#### **ÉTAPE 1: Authentication**
```typescript
POST /auth/login
{
  "email": "dr.martin@gmail.com",
  "password": "..."
}

// Backend
async authenticate() {
  // Trouver l'AuthAccount (GLOBAL unique)
  const authAccount = await authAccountRepository.findOne({
    where: { email },
    relations: ['identity.memberships.structure']
  });
  
  // Vérifier password
  if (!compare(password, authAccount.passwordHash)) {
    throw UnauthorizedException();
  }
  
  // Récupérer les structures disponibles
  const availableStructures = authAccount.identity.memberships
    .filter(m => m.status === ACTIVE)
    .map(m => ({
      membershipId: m.id,
      structureName: m.structure.name,
      role: m.role
    }));
  
  // Générer tempToken (5 min)
  const tempToken = jwtService.sign(
    { sub: authAccount.identity.id, type: 'temp' },
    { expiresIn: '5m' }
  );
  
  return {
    tempToken,
    availableStructures
  };
}

// ✅ RÉSULTAT:
// {
//   "availableStructures": [
//     { "membershipId": "uuid1", "structureName": "Hôpital Central", "role": "MEDECIN_CHEF" },
//     { "membershipId": "uuid2", "structureName": "Clinique Privée", "role": "MEDECIN_SIMPLE" }
//   ],
//   "tempToken": "eyJ..."
// }
```

#### **ÉTAPE 2: Structure Selection (OBLIGATOIRE)**
```typescript
POST /auth/select-structure
{
  "tempToken": "eyJ...",
  "membershipId": "uuid1"
}

// Backend
async selectStructure() {
  // Valider tempToken
  const payload = jwtService.verify(tempToken);
  
  // Récupérer membership
  const membership = await membershipRepository.findOne({
    where: {
      id: membershipId,
      identity: { id: payload.sub }
    },
    relations: ['identity', 'structure', 'department']
  });
  
  // Créer ACCESS TOKEN contextualisé
  const accessToken = jwtService.sign({
    sub: membership.identity.id,        // Identity
    membershipId: membership.id,        // Membership
    structureId: membership.structure.id, // Structure
    departmentId: membership.department?.id,
    role: membership.role,              // Rôle DANS CETTE STRUCTURE
    exp: Date.now() + 3600  // 1h
  });
  
  return {
    accessToken,
    context: {
      structureName: membership.structure.name,
      role: membership.role
    }
  };
}

// ✅ RÉSULTAT: Token contextualisé et sécurisé
```

---

## 👤 **CRÉER UN STAFF**

### **ACTUEL: Admin doit créer**
```typescript
POST /staff/register (Requires StaffGuard + ADMIN_LOCAL)
{
  "email": "dr.marie@hopital.com",
  "nom": "Dr. Marie",
  "role": "MEDECIN_CHEF_SERVICE"
}

// ❌ PROBLÈME: Si Dr. Marie veut travailler dans 2 hôpitaux
// ❌ Besoin de 2 emails différents = fragmentation
```

### **NOUVEAU: Option A - Existing Identity**
```typescript
POST /staff/invite (Requires Admin token + structure context)
{
  "email": "dr.marie@gmail.com",  // ← MÊME EMAIL GLOBAL
  "role": "MEDECIN_CHEF_SERVICE",
  "department": "Cardiologie"
}

// Backend
async inviteStaff() {
  // Vérifier que l'email correspond à une Identity existante
  const authAccount = await authAccountRepository.findOne({
    where: { email },
    relations: ['identity']
  });
  
  if (!authAccount) {
    throw NotFoundException('Cette personne n\'existe pas');
  }
  
  // Vérifier pas déjà dans cette structure
  const existing = await membershipRepository.findOne({
    where: {
      identity: { id: authAccount.identity.id },
      structure: { id: contextStructureId }
    }
  });
  
  if (existing) {
    throw ConflictException('Déjà dans cette structure');
  }
  
  // Créer membership
  const membership = new StaffMembership({
    identity: authAccount.identity,
    structure: currentStructure,
    role: dto.role,
    status: ACTIVE  // ✅ Actif immédiatement
  });
  
  await membershipRepository.save(membership);
  
  return {
    message: 'Staff invité',
    staffName: authAccount.identity.fullName
  };
}

// ✅ RÉSULTAT: Dr. Marie travaille maintenant dans 2 hôpitaux
```

### **NOUVEAU: Option B - New Person**
```typescript
POST /staff/register (Requires Admin token)
{
  "email": "dr.pierre@gmail.com",  // ← Email non existant
  "fullName": "Dr. Pierre",
  "phone": "+243...",
  "role": "MEDECIN_SIMPLE"
}

// Backend
async registerNewStaff() {
  // Vérifier que l'email n'existe pas
  const existing = await authAccountRepository.findOne({
    where: { email: dto.email }
  });
  
  if (existing) {
    // Email existe déjà = utiliser Option A (invite)
    throw BadRequestException('Use POST /staff/invite instead');
  }
  
  // Créer nouvelle Identity
  const identity = new Identity({
    fullName: dto.fullName,
    phone: dto.phone,
    email: dto.email
  });
  
  // Créer AuthAccount (password généré + envoyé par email)
  const tempPassword = generateRandomPassword();
  const authAccount = new AuthAccount({
    email: dto.email,
    passwordHash: hash(tempPassword),
    identity: identity
  });
  
  // Créer Membership
  const membership = new StaffMembership({
    identity: identity,
    structure: currentStructure,
    role: dto.role
  });
  
  // Envoyer email avec credentials temporaires
  await emailService.sendStaffInvitation({
    email: dto.email,
    password: tempPassword,
    structureName: currentStructure.name
  });
  
  return { message: 'Staff créé et email envoyé' };
}

// ✅ RÉSULTAT: Nouveau staff avec credentials auto-générés
```

---

## 📋 **ENDPOINTS COMPARAISON**

| **Situation** | **ACTUEL** | **NOUVEAU** |
|--------------|-----------|-----------|
| **Inscription Hopital** | `POST /auth/register` | `POST /structures/register` |
| **Login Step 1** | `POST /auth/login` | `POST /auth/login` |
| **Login Step 2** | ❌ N'existe pas | `POST /auth/select-structure` |
| **Inviter staff existing** | ❌ Impossible | `POST /staff/invite` |
| **Créer staff nouveau** | `POST /staff/register` | `POST /staff/register` |

---

## 🎯 **EXEMPLE: Dr. Martin Multi-Hôpitaux**

### **Jour 1: Hôpital Central**
```
1. S'inscrit: email=dr.martin@gmail.com (crée Identity + AuthAccount)
2. Hôpital Central le crée staff OR l'invite
3. Crée membership dans Hôpital Central

À la connexion:
POST /auth/login → {"availableStructures": [{"Hôpital Central"}]}
POST /auth/select-structure → Token pour Hôpital Central
```

### **Jour 100: Clinique Privée**
```
1. Clinique Privée l'invite: dr.martin@gmail.com
2. Système reconnaît l'email (MÊME IDENTITY)
3. Ajoute membership à Clinique Privée

À la connexion:
POST /auth/login → {"availableStructures": 
  [{"Hôpital Central", "MEDECIN_CHEF"}, 
   {"Clinique Privée", "MEDECIN_SIMPLE"}]}
POST /auth/select-structure → Choisir l'hôpital
```

### **Jour 200: Reset Password**
```
ANCIEN: 
  - Email dr.martin@hopital.com → reset HOPITAL seulement
  - Email dr.martin@clinique.com → reset CLINIQUE seulement
  - IMPOSSIBLE de reset globalement

NOUVEAU:
  - Email dr.martin@gmail.com → reset GLOBAL
  - Affecte tous les hôpitaux automatiquement
  - UNE demande, affectue TOUS les accès
```

---

## ✅ **BENEFITS DU NOUVEAU MODÈLE**

| **Aspect** | **Avant** | **Après** |
|-----------|---------|---------|
| **Email** | Dupliqué ❌ | Unique global ✅ |
| **Password** | Multiples ❌ | UN seul ✅ |
| **Identité** | Fragmentée ❌ | Centralisée ✅ |
| **Contexte** | Implicite ❌ | Explicite ✅ |
| **Reset** | Impossible ❌ | Trivial ✅ |
| **Audit** | Impossible ❌ | Complet ✅ |
| **Sécurité** | Faible ❌ | Fort ✅ |

Production-ready et conforme aux standards SIH modernes! 🚀
