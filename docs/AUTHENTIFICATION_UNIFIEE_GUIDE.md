# 🔄 Guide d'Authentification Unifiée

## Vue d'Ensemble

Le système d'authentification unifiée permet à **un membre du staff de se connecter directement avec ses identifiants** sans avoir besoin d'une double connexion (auth/login puis staff/login). Le système **détecte automatiquement** si l'utilisateur est un User ou un Staff et génère le token approprié.

## ✅ Avantages du Système Unifié

### 🎯 **Connexion Unique**
- **Avant** : Double connexion requise (`/auth/login` → `/staff/login`)
- **Maintenant** : Connexion unique (`/auth/unified/login`)

### 🔍 **Détection Automatique**
- Le système cherche d'abord dans la table `staff`
- Si non trouvé, cherche dans la table `user`
- Génère automatiquement le bon type de token

### 🏷️ **Tokens Différenciés**
- **Token Staff** : `{ type: 'staff', sub: staffId, staffRole: '...', structureId: ... }`
- **Token User** : `{ type: 'user', sub: userId, role: '...', ... }`

## 🚀 Utilisation Pratique

### 1. Connexion Unifiée

```bash
# Un seul endpoint pour tous les types d'utilisateurs
POST /auth/unified/login
Content-Type: application/json

{
  "email": "marie.dubois@hopital-central.com",
  "password": "motdepasse123"
}
```

### 2. Réponse Automatique selon le Type

#### Si c'est un Staff :
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 28800,
  "user_type": "staff",
  "staff": {
    "id": 1,
    "nom": "Dr. Marie Dubois",
    "email": "marie.dubois@hopital-central.com",
    "role": "MEDECIN",
    "structure": {
      "id": 100,
      "name": "Hôpital Central",
      "email": "admin@hopital-central.com"
    }
  }
}
```

#### Si c'est un User :
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer", 
  "expires_in": 3600,
  "user_type": "user",
  "user": {
    "id": 100,
    "email": "admin@hopital-central.com",
    "role": "USER",
    "name": "Hôpital Central"
  }
}
```

## 🔧 Intégration dans le Code

### Frontend - Connexion Simplifiée

```typescript
// Connexion unifiée - plus besoin de savoir si c'est user ou staff
async function login(email: string, password: string) {
  const response = await fetch('/auth/unified/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  
  const data = await response.json();
  
  // Stocker le token (même format pour user et staff)
  localStorage.setItem('access_token', data.access_token);
  
  // Adapter l'interface selon le type
  if (data.user_type === 'staff') {
    // Interface staff avec permissions par rôle
    setupStaffInterface(data.staff);
  } else {
    // Interface user standard
    setupUserInterface(data.user);
  }
}
```

### Backend - Guards Compatibles

```typescript
// Les guards existants continuent de fonctionner
@Controller('consultations')
export class ConsultationsController {
  
  // Compatible avec les tokens unifiés
  @Get()
  @UseGuards(UnifiedStaffGuard) // Accepte les tokens staff unifiés
  async getConsultations(@GetStaffUnified() staff: StaffContext) {
    return this.consultationsService.findByStructure(staff.structureId);
  }
  
  @Get('admin-only')
  @UseGuards(JwtAuthGuard) // Accepte les tokens user unifiés
  async getAdminData(@Request() req: any) {
    return this.adminService.getData(req.user.userId);
  }
}
```

## 🔍 Endpoints Utilitaires

### Vérifier le Type de Token Actuel

```bash
GET /auth/unified/token/type
Authorization: Bearer your-jwt-token

# Réponse
{
  "token_type": "staff",
  "can_upgrade_to_staff": false
}
```

### Informations du Compte Connecté

```bash
GET /auth/unified/me
Authorization: Bearer your-jwt-token

# Réponse pour un staff
{
  "type": "staff",
  "id": 1,
  "email": "marie.dubois@hopital-central.com",
  "role": "MEDECIN",
  "structure": {
    "id": 100,
    "name": "Hôpital Central",
    "email": "admin@hopital-central.com"
  }
}
```

### Upgrade Token User vers Staff

```bash
# Si un user a aussi un compte staff, peut upgrader son token
POST /auth/unified/upgrade-to-staff
Authorization: Bearer user-jwt-token

# Réponse : nouveau token staff
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user_type": "staff",
  "staff": { ... }
}
```

## 🎯 Cas d'Usage Concrets

### Scénario 1 : Médecin se connecte
```bash
# Dr. Marie Dubois tape ses identifiants
POST /auth/unified/login
{
  "email": "marie.dubois@hopital-central.com",
  "password": "medecin123"
}

# ✅ Système détecte automatiquement : STAFF
# ✅ Génère token staff avec rôle MEDECIN
# ✅ Accès direct aux endpoints staff
# ✅ Permissions : consultations, prescriptions, examens
```

### Scénario 2 : Admin structure se connecte
```bash
# Admin de l'hôpital tape ses identifiants
POST /auth/unified/login
{
  "email": "admin@hopital-central.com", 
  "password": "admin123"
}

# ✅ Système détecte automatiquement : USER
# ✅ Génère token user standard
# ✅ Accès aux endpoints admin généraux
# ✅ Peut upgrader vers staff s'il a un compte staff
```

### Scénario 3 : Secrétaire se connecte
```bash
# Sophie Leclerc tape ses identifiants
POST /auth/unified/login
{
  "email": "sophie.leclerc@hopital-central.com",
  "password": "secretaire123"
}

# ✅ Système détecte automatiquement : STAFF
# ✅ Génère token staff avec rôle SECRETAIRE  
# ✅ Accès limité aux endpoints selon permissions
# ✅ Permissions : rendez-vous, dossiers (lecture)
```

## 🔒 Sécurité et Validation

### Ordre de Recherche (Sécurisé)
1. **Staff d'abord** : Recherche dans `staff` table
2. **User ensuite** : Si non trouvé, recherche dans `user` table
3. **Échec** : Si aucun trouvé → `401 Unauthorized`

### Validations Automatiques
- ✅ **Mot de passe** : Hash comparison obligatoire
- ✅ **Staff → Structure** : Vérification association staff ↔ user
- ✅ **User actif** : Vérification `isActive` et `!isDeleted`
- ✅ **2FA** : Redirection vers endpoint spécialisé si activé

### Messages d'Erreur Informatifs
```json
// Email non trouvé
{ "statusCode": 401, "message": "Identifiants invalides" }

// Mot de passe incorrect  
{ "statusCode": 401, "message": "Mot de passe incorrect" }

// Staff sans structure
{ "statusCode": 401, "message": "Compte non associé à une structure" }

// User inactif
{ "statusCode": 401, "message": "Compte utilisateur inactif ou supprimé" }

// 2FA requis
{ "statusCode": 401, "message": "Authentification à deux facteurs requise - utilisez /auth/login" }
```

## 🚦 Migration et Compatibilité

### Approche Progressive
```typescript
// Phase 1 : Déploiement parallèle
// Ancien : /auth/login + /staff/v2/login
// Nouveau : /auth/unified/login

// Phase 2 : Clients migrent progressivement
// Applications mobiles → /auth/unified/login
// Web admin → /auth/unified/login  

// Phase 3 : Dépréciation graduelle
// Maintenir anciens endpoints pour compatibilité
// Logs + warnings pour migration

// Phase 4 : Nettoyage final
// Suppression anciens endpoints
```

### Détection Automatique de Migration
```typescript
// Détection côté client
async function detectBestAuthEndpoint() {
  try {
    // Tester le nouveau endpoint unifié
    const response = await fetch('/auth/unified/login', { method: 'OPTIONS' });
    if (response.ok) {
      return '/auth/unified/login'; // ✅ Nouveau système
    }
  } catch {
    return '/auth/login'; // ⚠️ Ancien système
  }
}
```

## 🎉 Avantages pour l'Expérience Utilisateur

### ✅ **Simplicité**
- Un seul formulaire de connexion
- Plus de confusion "quel endpoint utiliser ?"
- Expérience fluide et intuitive

### ✅ **Performance**  
- Une seule requête de connexion
- Pas de double round-trip
- Temps de connexion réduit

### ✅ **Maintenance**
- Code client simplifié
- Moins de logique conditionnelle
- Tests plus simples

### ✅ **Évolutivité**
- Facile d'ajouter d'autres types d'utilisateurs
- Structure extensible
- Migration douce possible

## 🔧 Configuration Technique

### Variables d'Environnement
```bash
# Durée des tokens (staff = plus long car journée de travail)
JWT_EXPIRES_IN=8h          # Staff tokens : 8 heures
JWT_USER_EXPIRES_IN=1h     # User tokens : 1 heure

# Secret partagé (même pour tous les types)
JWT_SECRET=your-secret-key
```

### Module Configuration
```typescript
// app.module.ts
@Module({
  imports: [
    // Module auth unifié
    AuthModule,
    
    // Services requis
    StaffModule,
    UserModule,
    SecurityModule,
  ],
  controllers: [
    UnifiedAuthController, // Nouveau contrôleur unifié
  ],
})
export class AppModule {}
```

## 🎯 Résumé

Le système d'authentification unifiée **élimine la double connexion** en détectant automatiquement le type de compte et en générant le token approprié. Cela simplifie grandement l'expérience utilisateur tout en maintenant la sécurité et la compatibilité avec le système existant.

**Résultat** : Un membre du staff peut maintenant se connecter directement avec ses identifiants via `/auth/unified/login` et le système reconnaît automatiquement son User ID et ses permissions sans double connexion ! 🚀 