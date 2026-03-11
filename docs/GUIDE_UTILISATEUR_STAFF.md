# 🏥 Guide Utilisateur - Authentification Staff Unifié

## Vue d'Ensemble

Ce guide vous explique comment utiliser le nouveau système d'authentification staff unifié dans votre application médicale. Le système permet de gérer le personnel médical (médecins, secrétaires, infirmiers, etc.) avec des permissions spécifiques par rôle.

## 🎯 Objectifs du Système

- ✅ **Authentification sécurisée** du personnel médical
- ✅ **Gestion des rôles** et permissions par structure
- ✅ **Tokens JWT cohérents** avec le système principal
- ✅ **Interface simple** pour les développeurs
- ✅ **Sécurité renforcée** avec validation de correspondance

## 📋 Étapes d'Utilisation

### Étape 1: Configuration Initiale

#### 1.1 Import du Module
```typescript
// app.module.ts
import { StaffUnifiedModule } from './staff/staff-unified.module';

@Module({
  imports: [
    // ... autres modules
    StaffUnifiedModule, // ← Ajouter le module unifié
  ],
})
export class AppModule {}
```

#### 1.2 Variables d'Environnement
```env
# .env
JWT_SECRET=votre-secret-jwt-securise
JWT_EXPIRES_IN=8h
```

### Étape 2: Création du Premier Admin

#### 2.1 Enregistrement Admin Initial
```bash
# POST /staff/v2/register
curl -X POST http://localhost:3000/staff/v2/register \
  -H "Content-Type: application/json" \
  -d '{
    "nom": "Dr. Marie Dubois",
    "email": "marie.dubois@hopital-central.com",
    "password": "AdminHopital2024!",
    "role": "ADMIN_LOCAL"
  }'
```

**Réponse attendue :**
```json
{
  "message": "Membre du staff créé avec succès",
  "data": {
    "id": 1,
    "nom": "Dr. Marie Dubois",
    "email": "marie.dubois@hopital-central.com",
    "role": "ADMIN_LOCAL",
    "createdAt": "2024-01-15T10:30:00.000Z"
  }
}
```

### Étape 3: Connexion Staff

#### 3.1 Connexion Admin
```bash
# POST /staff/v2/login
curl -X POST http://localhost:3000/staff/v2/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "marie.dubois@hopital-central.com",
    "password": "AdminHopital2024!"
  }'
```

**Réponse avec Token JWT :**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 28800,
  "staff": {
    "id": 1,
    "nom": "Dr. Marie Dubois",
    "email": "marie.dubois@hopital-central.com",
    "role": "ADMIN_LOCAL"
  }
}
```

#### 3.2 Structure du Token JWT
Le token contient un payload unifié :
```json
{
  "sub": 1,                    // ID du staff (cohérent)
  "staffRole": "ADMIN_LOCAL",  // Rôle du staff (explicite)
  "structureId": 100,          // ID de la structure
  "type": "staff",             // Type discriminant (sécurité)
  "iat": 1640995200,
  "exp": 1641024000
}
```

### Étape 4: Création d'Autres Membres du Staff

#### 4.1 Créer un Médecin (avec token admin)
```bash
# POST /staff/v2/register
curl -X POST http://localhost:3000/staff/v2/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -d '{
    "nom": "Dr. Jean Martin",
    "email": "jean.martin@hopital-central.com",
    "password": "MedecinPass2024!",
    "role": "MEDECIN"
  }'
```

#### 4.2 Créer une Secrétaire
```bash
curl -X POST http://localhost:3000/staff/v2/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -d '{
    "nom": "Sophie Leclerc",
    "email": "sophie.leclerc@hopital-central.com",
    "password": "SecretairePass2024!",
    "role": "SECRETAIRE"
  }'
```

### Étape 5: Connexion des Différents Staff

#### 5.1 Connexion Médecin
```bash
curl -X POST http://localhost:3000/staff/v2/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jean.martin@hopital-central.com",
    "password": "MedecinPass2024!"
  }'
```

#### 5.2 Connexion Secrétaire
```bash
curl -X POST http://localhost:3000/staff/v2/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "sophie.leclerc@hopital-central.com",
    "password": "SecretairePass2024!"
  }'
```

## 🎭 Rôles et Permissions

### Hiérarchie des Rôles
1. **ADMIN_LOCAL** (Niveau 5) - Administrateur de la structure
   - ✅ Gestion complète du staff
   - ✅ Accès à tous les patients de la structure
   - ✅ Administration générale

2. **MEDECIN** (Niveau 4) - Médecin
   - ✅ Consultations et prescriptions
   - ✅ Accès aux dossiers patients
   - ✅ Création d'examens et ordonnances

3. **INFIRMIER** (Niveau 3) - Infirmier/ère
   - ✅ Soins et examens
   - ✅ Lecture des consultations
   - ✅ Saisie de données médicales

4. **LABO** (Niveau 2) - Technicien laboratoire
   - ✅ Gestion des analyses
   - ✅ Saisie des résultats
   - ✅ Validation des examens

5. **SECRETAIRE** (Niveau 1) - Secrétaire médicale
   - ✅ Gestion des rendez-vous
   - ✅ Lecture des dossiers patients
   - ✅ Saisie administrative

## 🔐 Utilisation dans le Code

### Protection d'un Endpoint
```typescript
import { Controller, Get, UseGuards } from '@nestjs/common';
import { UnifiedStaffGuard, StaffRoles } from './staff/guards/staff-unified.guard';
import { GetStaffUnified, StaffContext } from './staff/decorators/get-staff-unified.decorator';

@Controller('consultations')
export class ConsultationsController {
  
  @Get()
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.MEDECIN, StaffRole.INFIRMIER) // Seuls médecins et infirmiers
  async getConsultations(@GetStaffUnified() staff: StaffContext) {
    console.log('Staff connecté:', staff.nom, '- Rôle:', staff.staffRole);
    return this.consultationsService.findByStructure(staff.structureId);
  }
}
```

### Utilisation des Decorators
```typescript
@Controller('patients')
export class PatientsController {
  
  @Post()
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.MEDECIN, StaffRole.SECRETAIRE)
  async createPatient(
    @Body() dto: CreatePatientDto,
    @GetStaffId() staffId: number,           // ID du staff
    @GetStructureId() structureId: number,   // ID de la structure
    @GetStaffRole() role: string             // Rôle du staff
  ) {
    return this.patientsService.create(dto, staffId, structureId);
  }
}
```

## 🛡️ Sécurité

### Validation Automatique
Le système valide automatiquement :
- ✅ **Type de token** : Doit être `"staff"`
- ✅ **Correspondance staff ↔ structure** : Le staff appartient à la structure
- ✅ **Permissions par rôle** : Rôles requis respectés
- ✅ **Token valide** : Non expiré et bien signé

### Messages d'Erreur
```json
// Token invalide
{
  "statusCode": 401,
  "message": "Token invalide - type non reconnu"
}

// Permissions insuffisantes
{
  "statusCode": 403,
  "message": "Rôle SECRETAIRE non autorisé. Rôles requis: MEDECIN, ADMIN_LOCAL"
}
```

## 📊 Exemple de Structure Complète

Après avoir suivi ce guide, vous aurez une structure comme celle-ci :

```
🏥 Hôpital Central de Paris
├── 👨‍💼 Dr. Marie Dubois (ADMIN_LOCAL)
│   ├── 📧 marie.dubois@hopital-central.com
│   └── 🔑 Gestion staff, Tous patients, Administration
├── 👨‍⚕️ Dr. Jean Martin (MEDECIN)
│   ├── 📧 jean.martin@hopital-central.com
│   └── 🔑 Consultations, Prescriptions, Examens
└── 👩‍💼 Sophie Leclerc (SECRETAIRE)
    ├── 📧 sophie.leclerc@hopital-central.com
    └── 🔑 Rendez-vous, Dossiers (lecture)
```

## 🔗 Endpoints Disponibles

| Méthode | Endpoint | Description | Auth Requise |
|---------|----------|-------------|--------------|
| POST | `/staff/v2/login` | Connexion staff | Non |
| POST | `/staff/v2/register` | Créer staff | Admin seulement |
| GET | `/staff/v2` | Liste staff structure | Oui |
| GET | `/staff/v2/me` | Mon profil | Oui |
| PATCH | `/staff/v2/:id` | Modifier staff | Admin seulement |
| DELETE | `/staff/v2/:id` | Supprimer staff | Admin seulement |

## 🚀 Avantages du Système Unifié

### Pour les Développeurs
- ✅ **Interface cohérente** avec le système d'auth principal
- ✅ **Decorators spécialisés** pour accès rapide aux données
- ✅ **Messages d'erreur clairs** pour faciliter le debug
- ✅ **TypeScript complet** avec autocomplétion

### Pour la Sécurité
- ✅ **Validation stricte** des tokens et permissions
- ✅ **Isolation par structure** (pas d'accès croisé)
- ✅ **Audit trail** intégré
- ✅ **Gestion centralisée** des erreurs

### Pour les Utilisateurs
- ✅ **Connexion simple** avec email/mot de passe
- ✅ **Permissions claires** par rôle
- ✅ **Accès sécurisé** aux données de leur structure
- ✅ **Interface intuitive** pour les admins

## 🆘 Support et Dépannage

### Problèmes Courants

**Problème** : "Staff context not found"
**Solution** : Vérifier que `@UseGuards(UnifiedStaffGuard)` est appliqué

**Problème** : "Token invalide - type non reconnu"
**Solution** : Utiliser un token généré par `/staff/v2/login`

**Problème** : "Permissions insuffisantes"
**Solution** : Vérifier les rôles requis avec `@StaffRoles(...)`

### Contact
Pour toute question technique, consultez la documentation complète ou contactez l'équipe de développement.

---

🎉 **Félicitations !** Vous avez maintenant un système d'authentification staff moderne, sécurisé et facile à utiliser. 