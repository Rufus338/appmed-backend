# Guide d'Utilisation - Système Staff Unifié

## Vue d'Ensemble

Le nouveau système staff unifié simplifie l'authentification et la gestion des permissions pour le personnel médical. Voici comment l'utiliser.

## 1. Configuration du Module

### Import du Module Unifié

```typescript
// app.module.ts
import { StaffUnifiedModule } from './staff/staff-unified.module';

@Module({
  imports: [
    // ... autres modules
    StaffUnifiedModule, // Module unifié
  ],
})
export class AppModule {}
```

## 2. Authentification Staff

### Endpoint de Connexion

```typescript
// POST /staff/v2/login
{
  "email": "dr.dupont@hopital.com",
  "password": "motdepasse123"
}

// Réponse
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "staff": {
    "id": 1,
    "nom": "Dr. Dupont",
    "email": "dr.dupont@hopital.com",
    "role": "MEDECIN"
  },
  "structure": {
    "id": 100,
    "name": "Hôpital Central",
    "email": "admin@hopital-central.com"
  }
}
```

### Structure du Token JWT

```typescript
// Token payload
{
  "sub": 1,                    // Staff ID
  "staffRole": "MEDECIN",      // Rôle du staff
  "structureId": 100,          // ID de la structure
  "type": "staff",             // Type discriminant
  "iat": 1640995200,
  "exp": 1640998800
}
```

## 3. Protection des Endpoints

### Guard Unifié Basique

```typescript
import { Controller, Get, UseGuards } from '@nestjs/common';
import { UnifiedStaffGuard } from './staff/guards/staff-unified.guard';

@Controller('consultations')
export class ConsultationsController {
  
  @Get()
  @UseGuards(UnifiedStaffGuard) // Protection basique
  async getConsultations() {
    return this.consultationsService.findAll();
  }
}
```

### Guard avec Contrôle de Rôle

```typescript
import { Controller, Post, UseGuards } from '@nestjs/common';
import { UnifiedStaffGuard, StaffRoles } from './staff/guards/staff-unified.guard';
import { StaffRole } from './staff/staff.entity';

@Controller('staff/v2')
export class StaffController {
  
  @Post('register')
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.ADMIN_LOCAL) // Seuls les admins locaux
  async createStaff(@Body() dto: CreateStaffDto) {
    return this.staffService.create(dto);
  }
}
```

## 4. Utilisation des Decorators

### Decorator Unifié - Contexte Complet

```typescript
import { Controller, Get, UseGuards } from '@nestjs/common';
import { GetStaffUnified, StaffContext } from './staff/decorators/get-staff-unified.decorator';

@Controller('dashboard')
export class DashboardController {
  
  @Get('profile')
  @UseGuards(UnifiedStaffGuard)
  async getProfile(@GetStaffUnified() staff: StaffContext) {
    return {
      staffId: staff.staffId,        // ID du staff
      nom: staff.nom,                // Nom complet
      role: staff.staffRole,         // Rôle (MEDECIN, ADMIN_LOCAL, etc.)
      structure: staff.structure,    // Infos structure complètes
      permissions: this.getPermissionsForRole(staff.staffRole)
    };
  }
}
```

### Decorators Spécialisés

```typescript
import { 
  GetStaffId, 
  GetStructureId, 
  GetStaffRole 
} from './staff/decorators/get-staff-unified.decorator';

@Controller('patients')
export class PatientsController {
  
  @Get()
  @UseGuards(UnifiedStaffGuard)
  async getPatients(
    @GetStaffId() staffId: number,           // ID du staff connecté
    @GetStructureId() structureId: number,   // ID de la structure
    @GetStaffRole() role: string             // Rôle du staff
  ) {
    // Filtrer les patients selon la structure et les permissions
    return this.patientsService.findByStructure(structureId, role);
  }
  
  @Post()
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.MEDECIN, StaffRole.SECRETAIRE)
  async createPatient(
    @Body() dto: CreatePatientDto,
    @GetStaffId() createdBy: number
  ) {
    return this.patientsService.create(dto, createdBy);
  }
}
```

## 5. Gestion des Permissions par Rôle

### Hiérarchie des Rôles

```typescript
export enum StaffRole {
  ADMIN_LOCAL = 'ADMIN_LOCAL',    // Niveau 5 - Tous droits dans la structure
  MEDECIN = 'MEDECIN',            // Niveau 4 - Consultations, prescriptions
  INFIRMIER = 'INFIRMIER',        // Niveau 3 - Soins, examens
  LABO = 'LABO',                  // Niveau 2 - Analyses, résultats
  SECRETAIRE = 'SECRETAIRE'       // Niveau 1 - Rendez-vous, dossiers
}
```

### Contrôles d'Accès Personnalisés

```typescript
@Controller('ordonnances')
export class OrdonnancesController {
  
  @Post()
  @UseGuards(UnifiedStaffGuard)
  @StaffRoles(StaffRole.MEDECIN) // Seuls les médecins peuvent prescrire
  async createOrdonnance(
    @Body() dto: CreateOrdonnanceDto,
    @GetStaffUnified() staff: StaffContext
  ) {
    // Vérification supplémentaire si nécessaire
    if (staff.staffRole !== StaffRole.MEDECIN) {
      throw new ForbiddenException('Seuls les médecins peuvent créer des ordonnances');
    }
    
    return this.ordonnancesService.create(dto, staff.staffId);
  }
  
  @Get(':id')
  @UseGuards(UnifiedStaffGuard)
  async getOrdonnance(
    @Param('id') id: number,
    @GetStaffUnified() staff: StaffContext
  ) {
    const ordonnance = await this.ordonnancesService.findById(id);
    
    // Vérifier que l'ordonnance appartient à la même structure
    if (ordonnance.structureId !== staff.structureId) {
      throw new ForbiddenException('Accès refusé à cette ordonnance');
    }
    
    return ordonnance;
  }
}
```

## 6. Gestion des Erreurs

### Messages d'Erreur Informatifs

```typescript
// Exemples de messages d'erreur du système unifié

// Token invalide ou manquant
{
  "statusCode": 401,
  "message": "Accès refusé - authentification staff requise"
}

// Type de token incorrect
{
  "statusCode": 401,
  "message": "Token invalide - type non reconnu"
}

// Staff non trouvé
{
  "statusCode": 401,
  "message": "Staff non trouvé ou inactif"
}

// Structure non correspondante
{
  "statusCode": 401,
  "message": "Token invalide - structure non correspondante"
}

// Rôle insuffisant
{
  "statusCode": 403,
  "message": "Rôle SECRETAIRE non autorisé. Rôles requis: MEDECIN, ADMIN_LOCAL"
}
```

## 7. Tests et Validation

### Test d'un Endpoint Protégé

```typescript
describe('Protected Endpoint', () => {
  let app: INestApplication;
  let staffToken: string;

  beforeEach(async () => {
    // Setup application et obtenir token staff
    const loginResponse = await request(app.getHttpServer())
      .post('/staff/v2/login')
      .send({
        email: 'dr.test@hopital.com',
        password: 'password123'
      });
    
    staffToken = loginResponse.body.access_token;
  });

  it('should access protected resource with valid staff token', async () => {
    const response = await request(app.getHttpServer())
      .get('/consultations')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    expect(response.body).toBeDefined();
  });

  it('should reject access without token', async () => {
    await request(app.getHttpServer())
      .get('/consultations')
      .expect(401);
  });
});
```

## 8. Migration depuis l'Ancien Système

### Étapes de Migration

```typescript
// 1. Garder l'ancien système en parallèle
@Controller('staff') // Ancien
export class OldStaffController {
  // Anciens endpoints maintenus
}

@Controller('staff/v2') // Nouveau
export class ImprovedStaffController {
  // Nouveaux endpoints améliorés
}

// 2. Migrer progressivement les clients
// Les anciens endpoints continuent de fonctionner
// Les nouveaux clients utilisent /staff/v2/*

// 3. Déprécier graduellement l'ancien système
@Deprecated('Use StaffUnifiedModule instead')
export class StaffModule {}
```

## 9. Bonnes Pratiques

### Sécurité

```typescript
// ✅ Toujours vérifier la structure
@Get('patients/:id')
@UseGuards(UnifiedStaffGuard)
async getPatient(
  @Param('id') patientId: number,
  @GetStaffUnified() staff: StaffContext
) {
  const patient = await this.patientsService.findById(patientId);
  
  // Vérifier que le patient appartient à la même structure
  if (patient.structureId !== staff.structureId) {
    throw new ForbiddenException('Patient non accessible');
  }
  
  return patient;
}

// ✅ Utiliser les rôles appropriés
@Post('staff')
@UseGuards(UnifiedStaffGuard)
@StaffRoles(StaffRole.ADMIN_LOCAL) // Seuls les admins peuvent créer du staff
async createStaff(@Body() dto: CreateStaffDto) {
  return this.staffService.create(dto);
}

// ✅ Logger les actions sensibles
@Delete('patients/:id')
@UseGuards(UnifiedStaffGuard)
@StaffRoles(StaffRole.ADMIN_LOCAL)
async deletePatient(
  @Param('id') patientId: number,
  @GetStaffUnified() staff: StaffContext
) {
  this.logger.warn(`Patient ${patientId} deleted by staff ${staff.staffId} (${staff.nom})`);
  return this.patientsService.delete(patientId);
}
```

### Performance

```typescript
// ✅ Utiliser les decorators spécialisés pour éviter de charger tout le contexte
@Get('simple-endpoint')
@UseGuards(UnifiedStaffGuard)
async simpleEndpoint(@GetStaffId() staffId: number) {
  // Plus efficace que @GetStaffUnified() si on n'a besoin que de l'ID
  return this.someService.doSomething(staffId);
}
```

## 10. Dépannage

### Problèmes Courants

```typescript
// Problème : "Staff context not found"
// Solution : S'assurer que UnifiedStaffGuard est appliqué
@Get('endpoint')
@UseGuards(UnifiedStaffGuard) // ← Obligatoire
async endpoint(@GetStaffUnified() staff: StaffContext) {
  // ...
}

// Problème : "Token invalide - type non reconnu"
// Solution : Vérifier que le token est bien généré par le système staff
// Le token doit contenir { type: 'staff' }

// Problème : "Structure non correspondante"
// Solution : Vérifier que le staff appartient bien à la structure référencée
// dans le token (structureId)
```

Ce guide couvre les cas d'usage principaux du nouveau système staff unifié. Pour des besoins spécifiques, consultez la documentation technique détaillée. 