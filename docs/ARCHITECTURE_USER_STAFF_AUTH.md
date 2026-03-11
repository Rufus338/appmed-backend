# 🏗️ ARCHITECTURE - RELATION USER / STAFF / AUTH

**Comprendre l'architecture multi-tenant d'AppMed**

---

## 🎯 CONCEPT FONDAMENTAL

### **La Règle d'Or d'AppMed**

```
1 USER = 1 STRUCTURE DE SANTÉ (Tenant)
1 USER peut avoir PLUSIEURS STAFF (Employés)
```

---

## 🏥 QU'EST-CE QU'UN USER ?

### **Définition**

Un **User** représente une **structure de santé complète** (hôpital, clinique, pharmacie, etc.).

### **Entité User**

```typescript
@Entity('user')
export class User {
  id: number;                    // ID numérique interne
  publicId: string;              // UUID public (masque l'ID)
  
  // Authentification
  email: string;                 // Email de la structure
  username: string;              // Nom d'utilisateur
  hashedPassword: string;        // Mot de passe hashé (bcrypt)
  emailVerified: boolean;        // Email vérifié ?
  
  // Informations Structure
  legalName: string;             // Ex: "Hôpital Central de Kinshasa"
  registrationNumber: string;    // Ex: "REG-2024-HCK-001"
  structureType: StructureType;  // HOSPITAL, CLINIC, etc.
  legalForm: LegalForm;          // ASSOCIATION, SARL, etc.
  address: string;
  phone: string;
  country: string;               // Code ISO (CD, FR, etc.)
  city: string;
  
  // Relations
  staff: Staff[];                // Liste des employés
  patients: Patient[];           // Liste des patients
  consultations: Consultation[]; // Toutes les consultations
  // ... et toutes les autres ressources
  
  // Sécurité
  role: UserRole;                // 'admin' ou 'user'
  isActive: boolean;
  isDeleted: boolean;
}
```

### **Exemples Concrets**

```
User #1 (Hôpital Central de Kinshasa)
├─ email: hopital.central@kinshasa.cd
├─ legalName: "Hôpital Central de Kinshasa"
├─ structureType: HOSPITAL
└─ staff: [Dr. Rufus, Infirmière Marie, Secrétaire Jean]

User #2 (Clinique Sainte-Anne)
├─ email: contact@clinique-sainte-anne.cd
├─ legalName: "Clinique Sainte-Anne"
├─ structureType: CLINIC
└─ staff: [Dr. Paul, Infirmière Sophie]
```

---

## 👨‍⚕️ QU'EST-CE QU'UN STAFF ?

### **Définition**

Un **Staff** représente un **employé** d'une structure de santé (médecin, infirmier, secrétaire, etc.).

### **Entité Staff**

```typescript
@Entity('staff')
export class Staff {
  id: number;                    // ID numérique interne
  publicId: string;              // UUID public
  
  // Identité
  nom: string;                   // Nom de famille
  prenom: string;                // Prénom
  email: string;                 // Email personnel du staff
  password: string;              // Mot de passe hashé (bcrypt)
  
  // Professionnel
  role: StaffRole;               // MEDECIN, INFIRMIER, SECRETAIRE, etc.
  positionTitle: string;         // Ex: "Chirurgien Cardiologue"
  matricule: string;             // Matricule unique dans la structure
  numeroOrdre: string;           // Numéro d'ordre professionnel
  speciality: string;            // Spécialité médicale
  telephone: string;
  
  // Relation avec la Structure (CLEF!)
  user: User;                    // ← Structure à laquelle il appartient
  
  // Département
  department: Department;        // Service/département
  
  // Sécurité
  isActive: boolean;
  isDeleted: boolean;
}
```

### **Exemples Concrets**

```
Staff #1 (Dr. Rufus Mutombo)
├─ email: dr.rufus@gmail.com
├─ role: MEDECIN
├─ user: User #1 (Hôpital Central) ← APPARTIENT À
└─ peut accéder aux données de User #1 uniquement

Staff #2 (Infirmière Marie)
├─ email: marie.infirmiere@gmail.com
├─ role: INFIRMIER
├─ user: User #1 (Hôpital Central) ← APPARTIENT À
└─ peut accéder aux données de User #1 uniquement

Staff #3 (Dr. Paul)
├─ email: dr.paul@gmail.com
├─ role: MEDECIN
├─ user: User #2 (Clinique Sainte-Anne) ← APPARTIENT À
└─ peut accéder aux données de User #2 uniquement
```

---

## 🔐 RELATION USER ↔ STAFF

### **Schéma de Base de Données**

```sql
┌─────────────────────────────────┐
│           TABLE: user           │
│  (Structure de Santé / Tenant)  │
├─────────────────────────────────┤
│ id (PK)                         │
│ email (UNIQUE)                  │
│ hashedPassword                  │
│ legalName                       │
│ structureType                   │
│ ...                             │
└─────────────────┬───────────────┘
                  │ 1
                  │
                  │ OneToMany
                  │
                  │ N
┌─────────────────▼───────────────┐
│          TABLE: staff           │
│    (Employés de la Structure)   │
├─────────────────────────────────┤
│ id (PK)                         │
│ email (UNIQUE par structure)    │
│ password                        │
│ role (MEDECIN, INFIRMIER, etc.) │
│ userId (FK) ← CLEF!             │
│ ...                             │
└─────────────────────────────────┘
```

### **Relation TypeORM**

```typescript
// Dans User
@OneToMany(() => Staff, (s) => s.user)
staff!: Staff[];

// Dans Staff
@ManyToOne(() => User, (user) => user.staff, {
  onDelete: 'CASCADE',
  nullable: false,
})
user!: User;
```

**Signification :**
- 1 User (structure) peut avoir **plusieurs** Staff (employés)
- 1 Staff appartient à **un seul** User (structure)
- Si User supprimé → tous ses Staff sont supprimés (CASCADE)

---

## 🔑 AUTHENTIFICATION - DEUX TYPES DE CONNEXION

### **TYPE 1 : Connexion USER (Propriétaire de Structure)**

#### **Qui se connecte ?**
Le **propriétaire** ou **administrateur principal** de la structure de santé.

#### **Endpoint**
```
POST /auth/login
```

#### **Credentials**
```json
{
  "email": "hopital.central@kinshasa.cd",  // Email de la STRUCTURE
  "password": "SecurePass123@"              // Password de la STRUCTURE
}
```

#### **Token JWT Généré**

```json
{
  "sub": 5,              // User ID (ID de la structure)
  "role": "user",        // Rôle: 'user' ou 'admin'
  "jti": "uuid-v4",
  "iat": 1703678400,
  "exp": 1703682000
}
```

#### **Accès**
- ✅ **Toutes les données** de sa structure
- ✅ **Gestion des staff** (créer, modifier, supprimer)
- ✅ **Configuration** de la structure
- ✅ **Facturation, statistiques globales**

---

### **TYPE 2 : Connexion STAFF (Employé)**

#### **Qui se connecte ?**
Un **employé** de la structure (médecin, infirmier, secrétaire, etc.).

#### **Endpoint**
```
POST /auth/unified-login
```

#### **Credentials**
```json
{
  "email": "dr.rufus@gmail.com",  // Email PERSONNEL du staff
  "password": "StaffPass123@"      // Password PERSONNEL du staff
}
```

#### **Token JWT Généré**

```json
{
  "sub": 15,                    // Staff ID (ID de l'employé)
  "staffRole": "MEDECIN",       // Rôle du staff
  "role": "MEDECIN",            // Alias
  "userId": 5,                  // User ID (structure à laquelle il appartient)
  "structureId": 5,             // Alias
  "type": "staff",              // Type de token
  "email": "dr.rufus@gmail.com",
  "jti": "uuid-v4",
  "iat": 1703678400,
  "exp": 1703682000
}
```

#### **Accès**
- ✅ **Données de sa structure** uniquement (userId = 5)
- ✅ **Actions selon son rôle** :
  - MEDECIN : Créer consultations, prescriptions
  - INFIRMIER : Soins, observations
  - PHARMACIEN : Dispensation, stock
  - SECRETAIRE : Enregistrement patients
  - ADMIN_LOCAL : Gestion complète de la structure

---

## 🔄 FLUX D'AUTHENTIFICATION UNIFIÉE

### **Mécanisme de Détection Automatique**

```typescript
async unifiedLogin(dto: LoginDto) {
  const email = dto.email.toLowerCase().trim();
  
  // 1. Chercher d'abord dans STAFF
  const staff = await this.findStaffByEmail(email);
  if (staff) {
    // ✅ C'est un STAFF
    return await this.loginAsStaff(staff, dto.password);
  }
  
  // 2. Sinon, chercher dans USER
  const user = await this.findUserByEmail(email);
  if (user) {
    // ✅ C'est un USER
    return await this.loginAsUser(user, dto.password);
  }
  
  // 3. Aucun compte trouvé
  throw new UnauthorizedException('Identifiants invalides');
}
```

### **Exemple Concret**

```
Connexion avec: dr.rufus@gmail.com
  ↓
1. Recherche dans Staff → TROUVÉ ✅
  ↓
2. Vérifier password du Staff
  ↓
3. Générer token STAFF avec:
   - sub = Staff ID (15)
   - userId = Structure ID (5)
   - role = MEDECIN
  ↓
4. Retourner token + infos staff + infos structure
```

```
Connexion avec: hopital.central@kinshasa.cd
  ↓
1. Recherche dans Staff → NON TROUVÉ
  ↓
2. Recherche dans User → TROUVÉ ✅
  ↓
3. Vérifier password du User
  ↓
4. Générer token USER avec:
   - sub = User ID (5)
   - role = user
  ↓
5. Retourner token + infos user
```

---

## 🛡️ GUARDS ET SÉCURITÉ

### **StaffGuard - Vérification des Tokens**

```typescript
@Injectable()
export class StaffGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const token = extractToken(request);
    const payload = await this.jwtService.verifyAsync(token);
    
    // Déterminer le type de token
    const isStaffToken = payload.type === 'staff' || payload.staffRole;
    
    if (isStaffToken) {
      // Token STAFF
      const staff = await this.staffService.findById(payload.sub);
      
      // ✅ CRITIQUE: Vérifier l'isolation tenant
      if (staff.user.id !== payload.userId) {
        throw new UnauthorizedException('Isolation tenant violée');
      }
      
      request.user = {
        staffId: staff.id,
        userId: staff.user.id,  // ID de la structure
        role: staff.role,
        ...
      };
    } else {
      // Token USER
      request.user = {
        userId: payload.sub,
        role: payload.role,
        ...
      };
    }
    
    return true;
  }
}
```

---

## 🔐 ISOLATION MULTI-TENANT

### **Principe Fondamental**

**Chaque requête est TOUJOURS filtrée par `userId`** (ID de la structure).

### **Exemples de Requêtes**

#### **Consultation - Créée par un STAFF**

```typescript
// Le staff crée une consultation
const consultation = await this.consultationRepo.save({
  patientId: 123,
  medecinId: 15,           // Staff ID (Dr. Rufus)
  userId: 5,               // ← CLEF! Structure ID (Hôpital Central)
  createdByStaffId: 15,    // Staff qui a créé
  // ...
});
```

**Résultat :**
- ✅ Consultation appartient à la structure (userId = 5)
- ✅ Seuls les staff de cette structure peuvent y accéder
- ✅ Isolation garantie

---

#### **Patient - Récupération par un STAFF**

```typescript
// Le staff veut voir un patient
const patient = await this.patientRepo
  .createQueryBuilder('patient')
  .where('patient.id = :patientId', { patientId })
  .andWhere('patient.userId = :userId', { userId: staff.user.id }) // ← CLEF!
  .getOne();
```

**Résultat :**
- ✅ Le staff ne peut voir QUE les patients de sa structure
- ✅ Impossible d'accéder aux patients d'une autre structure
- ✅ Isolation garantie

---

### **Schéma d'Isolation**

```
┌─────────────────────────────────────────────────┐
│         USER #1 (Hôpital Central)               │
│         userId = 1                              │
├─────────────────────────────────────────────────┤
│  Staff:                                         │
│  ├─ Dr. Rufus (staffId=1, userId=1)            │
│  └─ Infirmière Marie (staffId=2, userId=1)     │
│                                                 │
│  Patients:                                      │
│  ├─ Patient A (patientId=1, userId=1)          │
│  └─ Patient B (patientId=2, userId=1)          │
│                                                 │
│  Consultations:                                 │
│  ├─ Consultation #1 (userId=1, medecinId=1)    │
│  └─ Consultation #2 (userId=1, medecinId=1)    │
└─────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────┐
│         USER #2 (Clinique Sainte-Anne)          │
│         userId = 2                              │
├─────────────────────────────────────────────────┤
│  Staff:                                         │
│  └─ Dr. Paul (staffId=3, userId=2)             │
│                                                 │
│  Patients:                                      │
│  └─ Patient C (patientId=3, userId=2)          │
│                                                 │
│  Consultations:                                 │
│  └─ Consultation #3 (userId=2, medecinId=3)    │
└─────────────────────────────────────────────────┘

❌ Dr. Rufus (userId=1) NE PEUT PAS accéder à Patient C (userId=2)
❌ Dr. Paul (userId=2) NE PEUT PAS accéder à Patient A (userId=1)
✅ Isolation stricte garantie par les requêtes filtrées
```

---

## 🔀 MODULE AUTH - ORCHESTRATEUR

### **Rôle du Module Auth**

Le module **Auth** est l'**orchestrateur** qui :
1. ✅ Gère l'inscription des **Users** (structures)
2. ✅ Gère la connexion **User** ET **Staff**
3. ✅ Génère les tokens JWT appropriés
4. ✅ Valide les tokens
5. ✅ Gère les refresh tokens

### **Services Utilisés**

```typescript
@Module({
  imports: [
    UserModule,           // Pour gérer les Users
    StaffModule,          // Pour gérer les Staff
    EmailModule,          // Pour envoyer les emails
    NotificationModule,   // Pour les notifications
    AuditModule,          // Pour les logs
  ],
  providers: [
    AuthService,          // Auth basique (User uniquement)
    EnhancedAuthService,  // Auth unifiée (User + Staff)
  ],
  controllers: [
    AuthController,       // Endpoints auth
  ],
})
export class AuthModule {}
```

### **Deux Services d'Authentification**

#### **1. AuthService (Basique)**

```typescript
class AuthService {
  // Pour les USERS uniquement
  async signup(dto: CreateUserDto): Promise<User>
  async login(dto: LoginDto): Promise<{ accessToken, refreshToken }>
  async validateUser(email: string, password: string): Promise<User>
  async changePassword(userId, oldPass, newPass): Promise<void>
  async forgotPassword(email: string): Promise<void>
  async resetPassword(token: string, newPass: string): Promise<boolean>
}
```

**Utilisé pour :**
- Inscription de nouvelles structures
- Connexion des propriétaires de structure
- Gestion des mots de passe USER

---

#### **2. EnhancedAuthService (Unifié)**

```typescript
class EnhancedAuthService {
  // Pour USER ET STAFF
  async unifiedLogin(dto: LoginDto): Promise<UnifiedAuthResponse>
  async findStaffByEmail(email: string): Promise<Staff | null>
  async findUserByEmail(email: string): Promise<User | null>
  async loginAsStaff(staff: Staff, password: string): Promise<UnifiedAuthResponse>
  async loginAsUser(user: User, password: string): Promise<UnifiedAuthResponse>
  async refreshTokens(refreshToken: string): Promise<UnifiedAuthResponse>
}
```

**Utilisé pour :**
- Connexion unifiée (détection automatique User/Staff)
- Génération de tokens appropriés selon le type
- Refresh tokens pour User ET Staff

---

## 🎭 CAS D'USAGE CONCRETS

### **CAS 1 : Création d'une Nouvelle Structure**

```
1. Propriétaire remplit formulaire d'inscription
   ↓
2. POST /auth/signup
   {
     email: "hopital.central@kinshasa.cd",
     password: "SecurePass123@",
     legalName: "Hôpital Central de Kinshasa",
     structureType: "HOSPITAL",
     ...
   }
   ↓
3. USER créé en base (userId = 1)
   ↓
4. Email de vérification envoyé
   ↓
5. Propriétaire vérifie son email
   ↓
6. Propriétaire se connecte avec POST /auth/login
   ↓
7. Token USER généré:
   {
     sub: 1,           // User ID
     role: "user",
     ...
   }
   ↓
8. Propriétaire accède au dashboard
   ↓
9. Propriétaire crée des STAFF (employés)
```

---

### **CAS 2 : Ajout d'un Médecin (Staff)**

```
1. Propriétaire (connecté avec token USER) crée un staff
   ↓
2. POST /staff
   Authorization: Bearer <USER_TOKEN>
   {
     email: "dr.rufus@gmail.com",
     password: "StaffPass123@",
     nom: "Mutombo",
     prenom: "Rufus",
     role: "MEDECIN",
     matricule: "MED-001",
     ...
   }
   ↓
3. STAFF créé en base:
   {
     id: 15,
     email: "dr.rufus@gmail.com",
     role: "MEDECIN",
     userId: 1,  // ← Appartient à User #1
     ...
   }
   ↓
4. Dr. Rufus peut maintenant se connecter avec son propre email
```

---

### **CAS 3 : Médecin Se Connecte**

```
1. Dr. Rufus va sur la page de connexion
   ↓
2. POST /auth/unified-login
   {
     email: "dr.rufus@gmail.com",
     password: "StaffPass123@"
   }
   ↓
3. Système détecte automatiquement que c'est un STAFF
   ↓
4. Token STAFF généré:
   {
     sub: 15,              // Staff ID
     staffRole: "MEDECIN",
     userId: 1,            // Structure à laquelle il appartient
     type: "staff",
     ...
   }
   ↓
5. Dr. Rufus accède au dashboard STAFF
   ↓
6. Toutes ses requêtes sont filtrées par userId = 1
   ↓
7. Il ne peut voir QUE les données de sa structure
```

---

### **CAS 4 : Médecin Crée une Consultation**

```
1. Dr. Rufus (connecté avec token STAFF) crée une consultation
   ↓
2. POST /consultations
   Authorization: Bearer <STAFF_TOKEN>
   {
     patientId: 123,
     motif: "Fièvre",
     ...
   }
   ↓
3. StaffGuard extrait du token:
   - staffId = 15 (Dr. Rufus)
   - userId = 1 (Hôpital Central)
   ↓
4. Consultation créée avec:
   {
     id: 456,
     patientId: 123,
     medecinId: 15,        // Dr. Rufus
     userId: 1,            // ← CLEF! Hôpital Central
     createdByStaffId: 15,
     ...
   }
   ↓
5. Consultation appartient à la structure (userId = 1)
   ↓
6. Seuls les staff de userId = 1 peuvent la voir
```

---

## 🔒 SÉCURITÉ MULTI-TENANT

### **Règles d'Or**

1. ✅ **Toujours filtrer par `userId`** dans les requêtes
2. ✅ **Vérifier l'ownership** : `createdByStaffId === staffId`
3. ✅ **Jamais de cross-tenant** : Un staff ne peut pas accéder aux données d'une autre structure
4. ✅ **Guards obligatoires** : `TenantIsolationGuard` + `StaffGuard`

### **Exemple de Requête Sécurisée**

```typescript
// ❌ MAUVAIS : Pas de filtre userId
const patients = await this.patientRepo.find();

// ✅ BON : Filtré par userId
const patients = await this.patientRepo
  .createQueryBuilder('patient')
  .where('patient.userId = :userId', { userId })
  .getMany();
```

### **Vérification dans les Guards**

```typescript
// Dans StaffGuard
if (staff.user.id !== payload.userId) {
  // ❌ Le staff essaie d'accéder à une autre structure !
  throw new UnauthorizedException('Isolation tenant violée');
}
```

---

## 📊 COMPARAISON USER vs STAFF

| Critère | USER | STAFF |
|---------|------|-------|
| **Représente** | Structure de santé | Employé de la structure |
| **Email** | Email de la structure | Email personnel |
| **Password** | Password de la structure | Password personnel |
| **Inscription** | Via `/auth/signup` | Créé par le USER |
| **Connexion** | `/auth/login` | `/auth/unified-login` |
| **Token JWT** | `{ sub: userId, role: 'user' }` | `{ sub: staffId, userId, role: 'MEDECIN' }` |
| **Accès** | Toute la structure | Selon son rôle |
| **Peut créer Staff** | ✅ Oui | ❌ Non (sauf ADMIN_LOCAL) |
| **Peut gérer structure** | ✅ Oui | ❌ Non (sauf ADMIN_LOCAL) |
| **Peut créer consultations** | ❌ Non | ✅ Oui (si MEDECIN) |
| **Peut dispenser médicaments** | ❌ Non | ✅ Oui (si PHARMACIEN) |

---

## 🔄 CYCLE DE VIE COMPLET

### **Étape 1 : Création de la Structure**

```
Jour 1:
  Propriétaire s'inscrit
  ↓
  USER créé (userId = 1)
  ↓
  Email vérifié
  ↓
  Propriétaire se connecte (token USER)
```

### **Étape 2 : Ajout des Employés**

```
Jour 2:
  Propriétaire crée des STAFF
  ↓
  Staff #1: Dr. Rufus (MEDECIN, userId = 1)
  Staff #2: Infirmière Marie (INFIRMIER, userId = 1)
  Staff #3: Secrétaire Jean (SECRETAIRE, userId = 1)
```

### **Étape 3 : Utilisation Quotidienne**

```
Jour 3:
  Dr. Rufus se connecte (token STAFF)
  ↓
  Crée des consultations (userId = 1)
  ↓
  Prescrit des médicaments (userId = 1)
  ↓
  Toutes les données appartiennent à userId = 1
```

### **Étape 4 : Gestion**

```
Jour 4:
  Propriétaire se connecte (token USER)
  ↓
  Voit les statistiques globales (userId = 1)
  ↓
  Gère les staff (activer/désactiver)
  ↓
  Configure la structure
```

---

## 🎯 POURQUOI CETTE ARCHITECTURE ?

### **Avantages**

#### **1. Isolation Stricte**
- ✅ Chaque structure est complètement isolée
- ✅ Aucun risque de fuite de données entre structures
- ✅ Conformité RGPD/HIPAA

#### **2. Flexibilité**
- ✅ Plusieurs employés par structure
- ✅ Rôles différents avec permissions différentes
- ✅ Gestion fine des accès

#### **3. Scalabilité**
- ✅ Peut gérer des milliers de structures
- ✅ Chaque structure indépendante
- ✅ Performance optimisée avec index

#### **4. Sécurité**
- ✅ Double authentification (User ET Staff)
- ✅ Tokens différents selon le type
- ✅ Audit logs complets

---

## 🔑 TOKENS JWT - DÉTAILS TECHNIQUES

### **Token USER**

```json
{
  "sub": 5,              // User ID (structure)
  "role": "user",        // Rôle global
  "jti": "uuid-v4",      // Pour révocation
  "iat": 1703678400,
  "exp": 1703682000
}
```

**Utilisé pour :**
- Gestion de la structure
- Création de staff
- Configuration
- Statistiques globales

---

### **Token STAFF**

```json
{
  "sub": 15,                    // Staff ID (employé)
  "staffRole": "MEDECIN",       // Rôle professionnel
  "role": "MEDECIN",            // Alias
  "userId": 5,                  // Structure (tenant)
  "structureId": 5,             // Alias
  "type": "staff",              // Type de token
  "email": "dr.rufus@gmail.com",
  "jti": "uuid-v4",
  "iat": 1703678400,
  "exp": 1703682000
}
```

**Utilisé pour :**
- Actions métier (consultations, prescriptions, etc.)
- Accès aux données de la structure
- Actions selon le rôle (MEDECIN, INFIRMIER, etc.)

---

## 🛡️ GUARDS - PROTECTION DES ENDPOINTS

### **1. JwtAuthGuard**

**Rôle :** Vérifie que le token JWT est valide.

```typescript
@UseGuards(JwtAuthGuard)
@Get('profile')
async getProfile(@Req() req) {
  // req.user contient le payload du token
  return req.user;
}
```

---

### **2. StaffGuard**

**Rôle :** Vérifie que c'est un token STAFF ou USER valide.

```typescript
@UseGuards(JwtAuthGuard, StaffGuard)
@Get('consultations')
async getConsultations(@GetStaff() staff) {
  // staff contient les infos du staff + userId
  return this.consultationService.findAll(staff.user.id);
}
```

**Ce qu'il fait :**
1. ✅ Extrait le payload du token
2. ✅ Détermine si c'est un token USER ou STAFF
3. ✅ Charge les données complètes (staff + user)
4. ✅ Vérifie l'isolation tenant
5. ✅ Attache les données à `request.user`

---

### **3. TenantIsolationGuard**

**Rôle :** Vérifie l'isolation multi-tenant stricte.

```typescript
@UseGuards(JwtAuthGuard, StaffGuard, TenantIsolationGuard)
@Get('patients/:id')
async getPatient(@Param('id') id: number, @GetStaff() staff) {
  // TenantIsolationGuard a vérifié que le patient appartient au bon userId
  return this.patientService.findOne(id, staff.user.id);
}
```

---

### **4. RolesInternesGuard**

**Rôle :** Vérifie les rôles internes (MEDECIN, INFIRMIER, etc.).

```typescript
@UseGuards(JwtAuthGuard, StaffGuard, RolesInternesGuard)
@RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)
@Post('consultations')
async createConsultation(@Body() dto, @GetStaff() staff) {
  // Seuls MEDECIN et ADMIN_LOCAL peuvent créer des consultations
  return this.consultationService.create(dto, staff);
}
```

---

## 📋 RÉSUMÉ VISUEL

### **Architecture Simplifiée**

```
                    ┌─────────────┐
                    │   FRONTEND  │
                    └──────┬──────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
   Inscription        Connexion         Connexion
     (User)            (User)            (Staff)
        │                  │                  │
        ▼                  ▼                  ▼
  POST /signup      POST /login    POST /unified-login
        │                  │                  │
        ▼                  ▼                  ▼
  AuthService      AuthService    EnhancedAuthService
        │                  │                  │
        ▼                  ▼                  ▼
   UserService       UserService    StaffService + UserService
        │                  │                  │
        ▼                  ▼                  ▼
    User Table        User Table      Staff Table + User Table
        │                  │                  │
        └──────────────────┴──────────────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │  PostgreSQL │
                    └─────────────┘
```

---

## 🎯 POINTS CLÉS À RETENIR

### **1. Hiérarchie**

```
USER (Structure)
  └─ STAFF (Employés)
      └─ Patients, Consultations, etc.
```

### **2. Isolation**

```
userId = CLEF de l'isolation
Toutes les requêtes DOIVENT filtrer par userId
```

### **3. Authentification**

```
2 types de connexion:
  - USER: Propriétaire de structure
  - STAFF: Employé de structure
  
1 système unifié:
  - Détection automatique
  - Tokens appropriés
```

### **4. Sécurité**

```
Guards empilés:
  JwtAuthGuard → Valide le token
  StaffGuard → Charge les données + vérifie tenant
  TenantIsolationGuard → Vérifie l'isolation stricte
  RolesInternesGuard → Vérifie les permissions
```

---

## ✅ CONCLUSION

### **Architecture USER / STAFF / AUTH**

**C'est un système à 3 niveaux :**

1. **USER** = Structure de santé (tenant)
   - Propriétaire
   - Données globales
   - Configuration

2. **STAFF** = Employés de la structure
   - Médecins, infirmiers, etc.
   - Rôles et permissions
   - Actions métier

3. **AUTH** = Orchestrateur
   - Gère User ET Staff
   - Génère les tokens appropriés
   - Assure l'isolation

**Cette architecture garantit :**
- ✅ Isolation stricte multi-tenant
- ✅ Sécurité maximale
- ✅ Flexibilité des rôles
- ✅ Scalabilité
- ✅ Conformité réglementaire

---

**Maintenant vous comprenez parfaitement comment USER, STAFF et AUTH interagissent dans AppMed ! 🎉**

