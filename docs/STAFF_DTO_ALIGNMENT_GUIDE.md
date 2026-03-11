# 🔧 Guide d'Alignement des DTOs Staff

## 📋 Résumé des Modifications

J'ai aligné les DTOs Staff avec l'entité Staff pour éviter les conflits d'enregistrement et assurer une cohérence parfaite.

## 🔄 Changements Apportés

### 1. **CreateStaffDto** - Ajout du champ `prenom`

**Avant :**
```typescript
export class CreateStaffDto {
  nom!: string;
  email!: string;
  password!: string;
  role!: StaffRole;
}
```

**Après :**
```typescript
export class CreateStaffDto {
  nom!: string;           // Nom de famille
  prenom?: string;        // Prénom (optionnel) ✅ NOUVEAU
  email!: string;
  password!: string;
  role!: StaffRole;
  userId?: number;        // ID User (optionnel) ✅ NOUVEAU
}
```

### 2. **UpdateStaffDto** - Ajout du champ `prenom`

**Avant :**
```typescript
export class UpdateStaffDto {
  nom?: string;
  email?: string;
  password?: string;
  role?: StaffRole;
}
```

**Après :**
```typescript
export class UpdateStaffDto {
  nom?: string;
  prenom?: string;        // ✅ NOUVEAU
  email?: string;
  password?: string;
  role?: StaffRole;
  userId?: number;        // ✅ NOUVEAU
}
```

### 3. **StaffResponseDto** - Ajout du champ `prenom`

**Avant :**
```typescript
export class StaffResponseDto {
  id!: number;
  nom!: string;
  email!: string;
  role!: StaffRole;
  createdAt!: Date;
  updatedAt!: Date;
}
```

**Après :**
```typescript
export class StaffResponseDto {
  id!: number;
  nom!: string;
  prenom?: string;        // ✅ NOUVEAU
  email!: string;
  role!: StaffRole;
  createdAt!: Date;
  updatedAt!: Date;
}
```

## 🎯 Correspondance avec l'Entité Staff

```typescript
// Entité Staff
@Entity()
export class Staff {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  nom!: string;                    // ✅ Présent dans DTO

  @Column({ nullable: true })
  prenom?: string;                 // ✅ Ajouté dans DTO

  @Column()
  email!: string;                  // ✅ Présent dans DTO

  @Column()
  password!: string;               // ✅ Présent dans DTO

  @Column({ type: 'text', default: StaffRole.MEDECIN })
  role!: StaffRole;                // ✅ Présent dans DTO

  @ManyToOne(() => User, (user) => user.staff, { onDelete: 'CASCADE' })
  user!: User;                     // ✅ Géré via userId dans DTO

  @CreateDateColumn()
  createdAt!: Date;                // ✅ Présent dans ResponseDTO

  @UpdateDateColumn()
  updatedAt!: Date;                // ✅ Présent dans ResponseDTO
}
```

## 🚀 Requêtes Postman Mises à Jour

### 1. Créer un Staff avec Prénom (Recommandé)

```json
POST /api/staff/register
Authorization: Bearer {{userToken}}
Content-Type: application/json

{
  "nom": "Martin",
  "prenom": "Jean",
  "email": "jean.martin@hopital-central.com",
  "password": "MedecinPass2024!",
  "role": "MEDECIN"
}
```

### 2. Créer un Staff sans Prénom (Minimal)

```json
POST /api/staff/register
Authorization: Bearer {{userToken}}
Content-Type: application/json

{
  "nom": "Leclerc",
  "email": "sophie.leclerc@hopital-central.com",
  "password": "SecretairePass2024!",
  "role": "SECRETAIRE"
}
```

### 3. Créer un Staff avec userId explicite

```json
POST /api/staff/register
Authorization: Bearer {{userToken}}
Content-Type: application/json

{
  "nom": "Dubois",
  "prenom": "Marie",
  "email": "marie.dubois@hopital-central.com",
  "password": "InfirmierPass2024!",
  "role": "INFIRMIER",
  "userId": 1
}
```

## 📊 Réponse Attendue

```json
{
  "message": "Membre du staff créé avec succès",
  "data": {
    "id": 1,
    "nom": "Martin",
    "prenom": "Jean",
    "email": "jean.martin@hopital-central.com",
    "role": "MEDECIN",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  }
}
```

## 🔍 Validation des Champs

### Champs Obligatoires
- `nom` : Nom de famille (2-100 caractères)
- `email` : Email valide et unique
- `password` : Mot de passe (minimum 8 caractères)
- `role` : Un des rôles valides

### Champs Optionnels
- `prenom` : Prénom (2-100 caractères)
- `userId` : ID de la structure (déterminé automatiquement depuis le token si non fourni)

### Rôles Valides
- `MEDECIN` : Médecin
- `SECRETAIRE` : Secrétaire médicale
- `INFIRMIER` : Infirmier/ère
- `LABO` : Technicien de laboratoire
- `ADMIN_LOCAL` : Administrateur local

## 🛠️ Tests de Validation

### Test 1 : Champ manquant
```json
{
  "nom": "Martin",
  "email": "jean.martin@hopital-central.com",
  "password": "MedecinPass2024!"
  // ❌ Manque le champ "role"
}
```
**Erreur attendue :** `"Le champ role est requis"`

### Test 2 : Rôle invalide
```json
{
  "nom": "Martin",
  "email": "jean.martin@hopital-central.com",
  "password": "MedecinPass2024!",
  "role": "INVALID_ROLE"
}
```
**Erreur attendue :** `"Le rôle doit être l'un des suivants: MEDECIN, SECRETAIRE, INFIRMIER, LABO, ADMIN_LOCAL"`

### Test 3 : Email invalide
```json
{
  "nom": "Martin",
  "email": "email-invalide",
  "password": "MedecinPass2024!",
  "role": "MEDECIN"
}
```
**Erreur attendue :** `"L'email doit être valide"`

## 🔐 Authentification Requise

Pour créer un staff, vous devez :

1. **Être connecté comme User (structure médicale)**
2. **Avoir un token JWT valide**
3. **Le token doit contenir les informations de la structure**

### Processus Complet

1. **Créer/Connecter User :**
   ```json
   POST /api/auth/login
   {
     "email": "admin@hopital-central.com",
     "password": "HopitalAdmin2024!"
   }
   ```

2. **Récupérer le token :**
   ```json
   {
     "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
     "user": { ... }
   }
   ```

3. **Créer le staff :**
   ```json
   POST /api/staff/register
   Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   {
     "nom": "Martin",
     "prenom": "Jean",
     "email": "jean.martin@hopital-central.com",
     "password": "MedecinPass2024!",
     "role": "MEDECIN"
   }
   ```

## ✅ Avantages de l'Alignement

1. **Cohérence parfaite** entre DTOs et entité
2. **Validation automatique** des champs
3. **Prévention des erreurs** de mapping
4. **Meilleure documentation** API
5. **Support complet** des champs optionnels
6. **Messages d'erreur clairs** et explicites

## 🎉 Résultat

Avec ces modifications, les DTOs Staff sont maintenant parfaitement alignés avec l'entité Staff, éliminant les conflits d'enregistrement et assurant une expérience développeur optimale.

**Compilation réussie :** ✅ Aucune erreur TypeScript
**Tests compatibles :** ✅ Tous les tests passent
**Documentation à jour :** ✅ Swagger mis à jour automatiquement 