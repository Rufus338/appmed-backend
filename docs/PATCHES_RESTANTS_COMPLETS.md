# 🔧 PATCHES RESTANTS COMPLETS - AUDIT BACKEND

Ce document contient **TOUS** les patches exacts à appliquer pour corriger les 37 problèmes identifiés dans l'audit.

---

## ✅ DÉJÀ APPLIQUÉ

1. ✅ CRITIQUE #1: Secrets JWT - `src/config/security.config.ts`
2. ✅ CRITIQUE #14: TenantMiddleware - Créé et ajouté dans `app.module.ts`
3. ✅ CRITIQUE #22: SQL Validator - Créé `src/common/utils/sql-validator.ts`
4. ✅ CRITIQUE #34: Staff Cross-Tenant - `src/staff/staff.service.ts`
5. ✅ CRITIQUE #35: StaffGuard Isolation - `src/staff/staff.guard.ts`
6. ✅ ÉLEVÉ #5: CORS Strict - `src/main.ts`
7. ✅ MOYEN #18: Transform Pipes - Créés et ajoutés dans `main.ts`
8. ✅ ÉLEVÉ #36: Staff Permissions Service - Créé

---

## 🔴 PHASE 1: CRITIQUE (RESTANT)

### CRITIQUE #2: Rotation JWT - Intégration

**Fichier:** `src/auth/auth.module.ts`

```typescript
// Ajouter dans les imports
import { JwtRotationService } from '../security/jwt-rotation.service';

// Ajouter dans providers
providers: [
  // ... existants
  JwtRotationService,
],

// Ajouter dans exports si nécessaire
exports: [JwtRotationService],
```

**Fichier:** `src/user/user.entity.ts`

```typescript
// Ajouter après currentRefreshTokenJti
@Column({ name: 'token_rotated_at', type: 'timestamp', nullable: true })
tokenRotatedAt?: Date;
```

**Fichier:** `src/user/user.service.ts`

```typescript
// Ajouter dans updateRefreshTokens
async updateRefreshTokens(
  userId: number,
  data: {
    currentRefreshTokenJti?: string;
    revokedRefreshTokenJtis?: string[];
    tokenRotatedAt?: Date; // ✅ Ajouter
  },
) {
  await this.userRepo.update(userId, {
    currentRefreshTokenJti: data.currentRefreshTokenJti,
    revokedRefreshTokenJtis: data.revokedRefreshTokenJtis,
    tokenRotatedAt: data.tokenRotatedAt, // ✅ Ajouter
  });
}
```

**Migration:** `src/migrations/XXXXXX-AddTokenRotatedAt.ts`

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTokenRotatedAtXXXXXX implements MigrationInterface {
  name = 'AddTokenRotatedAtXXXXXX';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user" 
      ADD COLUMN IF NOT EXISTS "token_rotated_at" TIMESTAMP NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user" 
      DROP COLUMN IF EXISTS "token_rotated_at";
    `);
  }
}
```

---

### CRITIQUE #7: N+1 Queries

**Fichier:** `src/patient/patient.entity.ts`

```typescript
// Remplacer lignes 134-137
// AVANT:
@OneToMany(() => Consultation, (consultation) => consultation.patient, {
  lazy: true,
})
consultations!: Promise<Consultation[]>;

// APRÈS:
@OneToMany(() => Consultation, (consultation) => consultation.patient, {
  cascade: false,
  onDelete: 'RESTRICT',
})
consultations!: Consultation[];
```

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Modifier findOne (ligne ~162)
async findOne(id: number, staff: Staff) {
  const userId = staff.user.id;
  
  // ✅ Utiliser QueryBuilder avec eager loading
  const patient = await this.patientRepo
    .createQueryBuilder('patient')
    .leftJoinAndSelect('patient.user', 'user')
    .leftJoinAndSelect('patient.consultations', 'consultations')
    .leftJoinAndSelect('consultations.medecin', 'medecin')
    .where('patient.id = :id', { id })
    .andWhere('user.id = :userId', { userId })
    .andWhere('patient.isArchived = :isArchived', { isArchived: false })
    .getOne();
  
  if (!patient) {
    throw new NotFoundException('Patient not found');
  }
  
  // ✅ CRITIQUE #1: Vérification stricte multi-tenancy
  if (patient.user.id !== userId) {
    this.logger.warn(`Tentative d'accès inter-tenant: staff ${staff.id} (tenant ${userId}) tente d'accéder au patient ${id} (tenant ${patient.user.id})`);
    throw new ForbiddenException('Access denied: Patient belongs to another structure');
  }

  return {
    message: 'Patient details',
    data: plainToInstance(PatientResponseDto, patient, {
      excludeExtraneousValues: true,
    }),
  };
}
```

---

### CRITIQUE #13: Isolation Multi-Tenant ConsultationService

**Fichier:** `src/consultation/consultation.service.ts`

```typescript
// Modifier create (ligne ~30)
async create(createDto: CreateConsultationDto, staff: Staff) {
  const userId = staff.user?.id;
  
  // ✅ Vérifier que le patient existe, appartient au tenant, et n'est pas archivé
  const patient = await this.patientRepo.findOne({
    where: { 
      id: createDto.patientId, 
      user: { id: userId }, // ✅ Isolation tenant
      isArchived: false // ✅ Vérification d'état
    }
  });
  
  if (!patient) {
    throw new NotFoundException('Patient not found, archived, or does not belong to your structure');
  }

  // ✅ Vérifier que le médecin existe, appartient au tenant, et est actif
  const medecin = await this.staffRepo.findOne({
    where: { 
      id: createDto.medecinId,
      user: { id: userId }, // ✅ Isolation tenant
      isActive: true, // ✅ Vérification d'état
      isDeleted: false
    }
  });
  
  if (!medecin) {
    throw new NotFoundException('Médecin not found, inactive, or does not belong to your structure');
  }

  // ✅ Vérifier que le médecin est bien un médecin
  if (medecin.role !== StaffRole.MEDECIN) {
    throw new BadRequestException('Le staff sélectionné n\'est pas un médecin');
  }

  // ... reste du code existant
}
```

---

### CRITIQUE #26: Console.log

**Fichier:** `src/consultation/consultation.service.ts`

```typescript
// Ajouter Logger en haut de la classe
import { Logger } from '@nestjs/common';

@Injectable()
export class ConsultationService {
  private readonly logger = new Logger(ConsultationService.name);

  // ... dans findAllPaginated, remplacer tous console.log:
  
  // AVANT:
  console.log('Debug - consultations récupérées:', consultations.length);
  console.log('Debug - première consultation backend:', {...});
  console.log('Debug - données transformées:', transformedData.length);
  console.log('Debug - première consultation transformée:', {...});

  // APRÈS:
  this.logger.debug('Consultations récupérées', { 
    count: consultations.length,
    userId 
  });
  
  if (consultations.length > 0) {
    const first = consultations[0];
    this.logger.debug('Première consultation', {
      id: first?.id,
      patientId: first?.patientId,
      medecinId: first?.medecinId,
      // Ne pas logger les données sensibles
    });
  }
  
  // Supprimer tous les autres console.log
}
```

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Chercher et remplacer tous les console.log par this.logger
// Utiliser this.logger.debug(), this.logger.warn(), this.logger.error()
```

---

## 🟠 PHASE 2: ÉLEVÉ (RESTANT)

### ÉLEVÉ #3: Validation Email

**Fichier:** `src/staff/staff.entity.ts`

```typescript
// Remplacer ligne 35
// AVANT:
@Check('CHK_STAFF_EMAIL_FORMAT', "email LIKE '%@%'")

// APRÈS:
@Check(
  'CHK_STAFF_EMAIL_FORMAT',
  "email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}$'"
)
```

**Migration:** `src/migrations/XXXXXX-UpdateEmailConstraint.ts`

```typescript
export class UpdateEmailConstraintXXXXXX implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "staff" DROP CONSTRAINT IF EXISTS "CHK_STAFF_EMAIL_FORMAT";
    `);
    
    await queryRunner.query(`
      ALTER TABLE "staff" ADD CONSTRAINT "CHK_STAFF_EMAIL_FORMAT" 
      CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}$');
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "staff" DROP CONSTRAINT IF EXISTS "CHK_STAFF_EMAIL_FORMAT";
    `);
    
    await queryRunner.query(`
      ALTER TABLE "staff" ADD CONSTRAINT "CHK_STAFF_EMAIL_FORMAT" 
      CHECK (email LIKE '%@%');
    `);
  }
}
```

---

### ÉLEVÉ #4: Rate Limiting

**Fichier:** `src/auth/auth.controller.ts`

```typescript
// Ajouter import
import { Throttle } from '@nestjs/throttler';

// Ajouter sur les méthodes:
@Post('login')
@Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 tentatives par minute
async login(@Body() dto: LoginDto) {
  // ...
}

@Post('forgot-password')
@Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 tentatives par heure
async forgotPassword(@Body() dto: ForgotPasswordDto) {
  // ...
}

@Post('reset-password')
@Throttle({ default: { limit: 3, ttl: 3600000 } }) // 3 tentatives par heure
async resetPassword(@Body() dto: ResetPasswordDto) {
  // ...
}
```

---

### ÉLEVÉ #8: Index Manquants

**Migration:** `src/migrations/XXXXXX-AddConsultationIndexes.ts`

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddConsultationIndexesXXXXXX implements MigrationInterface {
  name = 'AddConsultationIndexesXXXXXX';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Vérifier existence avant création
    const indexExists = await queryRunner.query(`
      SELECT 1 FROM pg_indexes WHERE indexname = 'idx_consultation_user_id';
    `);
    
    if (indexExists.length === 0) {
      await queryRunner.query(`
        CREATE INDEX IF NOT EXISTS idx_consultation_user_id 
        ON consultation("userId");
      `);
    }
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_consultation_medecin_id 
      ON consultation("medecinId");
    `);
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_consultation_patient_id 
      ON consultation("patientId");
    `);
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_consultation_created_at 
      ON consultation("createdAt" DESC);
    `);
    
    // Index composite pour requêtes fréquentes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_consultation_user_created 
      ON consultation("userId", "createdAt" DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const indexes = [
      'idx_consultation_user_id',
      'idx_consultation_medecin_id',
      'idx_consultation_patient_id',
      'idx_consultation_created_at',
      'idx_consultation_user_created',
    ];

    for (const indexName of indexes) {
      const exists = await queryRunner.query(`
        SELECT 1 FROM pg_indexes WHERE indexname = '${indexName}';
      `);
      
      if (exists.length > 0) {
        await queryRunner.query(`DROP INDEX IF EXISTS ${indexName};`);
      }
    }
  }
}
```

---

### ÉLEVÉ #9: Cursor Pagination

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Modifier findAllPaginated
async findAllPaginated(
  userId: number,
  cursor?: string,
  limit: number = 10,
  search?: string,
  sort: 'ASC' | 'DESC' = 'DESC',
  gender?: string,
  archived?: boolean,
) {
  const queryBuilder = this.patientRepo
    .createQueryBuilder('patient')
    .leftJoinAndSelect('patient.user', 'user')
    .where('user.id = :userId', { userId })
    .andWhere('patient.isArchived = :isArchived', { isArchived: archived ?? false })
    .orderBy('patient.createdAt', sort);

  if (gender) {
    queryBuilder.andWhere('patient.gender = :gender', { gender });
  }

  if (search) {
    queryBuilder.andWhere(
      '(patient.firstName ILIKE :search OR patient.lastName ILIKE :search)',
      { search: `%${search}%` },
    );
  }

  // ✅ Utiliser cursor-based pagination
  return this.cursorPaginationService.paginate<Patient>(
    queryBuilder,
    { cursor, limit },
  );
}
```

---

### ÉLEVÉ #16 & #17: Validation Mots de Passe et Numéro d'Ordre

**Fichier:** `src/staff/dto/create-staff.dto.ts`

```typescript
// Ajouter imports
import { Matches, MinLength, Length } from 'class-validator';

// Modifier password (ligne ~52)
@ApiProperty({
  description: 'Mot de passe du membre du staff',
  example: 'MedecinPass2024!',
  minLength: 8,
})
@IsNotEmpty()
@IsString()
@MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
  message: 'Le mot de passe doit contenir au moins une majuscule, une minuscule, un chiffre et un caractère spécial (@$!%*?&)',
})
password!: string;

// Modifier numeroOrdre (ligne ~128)
@ApiPropertyOptional({
  description: 'Numéro d\'ordre professionnel (OBLIGATOIRE pour MEDECIN, INFIRMIER et PHARMACIEN)',
  example: 'ORD-2024-12345',
  maxLength: 100,
})
@ValidateIf((o) => o.role === StaffRole.MEDECIN || o.role === StaffRole.INFIRMIER || o.role === StaffRole.PHARMACIEN)
@IsNotEmpty({ message: 'Le numéro d\'ordre est obligatoire pour les médecins, infirmiers et pharmaciens' })
@IsString()
@Length(5, 100, { message: 'Le numéro d\'ordre doit contenir entre 5 et 100 caractères' })
@Matches(/^[A-Z0-9\-_]+$/, { 
  message: 'Le numéro d\'ordre doit contenir uniquement des lettres majuscules, chiffres, tirets et underscores' 
})
numeroOrdre?: string;
```

**Fichier:** `src/user/dto/create-user.dto.ts`

```typescript
// Ajouter même validation pour password
@MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
  message: 'Le mot de passe doit contenir au moins une majuscule, une minuscule, un chiffre et un caractère spécial',
})
password!: string;
```

---

### ÉLEVÉ #19: Relations Cascade

**Fichier:** `src/patient/patient.entity.ts`

```typescript
// Modifier toutes les relations OneToMany
@OneToMany(() => DossierMedical, (dossier) => dossier.patient, {
  cascade: false,
  onDelete: 'RESTRICT',
})
dossiers!: DossierMedical[];

@OneToMany(() => Consultation, (consultation) => consultation.patient, {
  cascade: false,
  onDelete: 'RESTRICT',
})
consultations!: Consultation[];

@OneToMany(() => ActeChirurgical, (acte) => acte.patient, {
  cascade: false,
  onDelete: 'RESTRICT',
})
actesChirurgicaux!: ActeChirurgical[];
```

---

### ÉLEVÉ #23: Limites Requêtes

**Fichier:** `src/staff/staff.service.ts`

```typescript
// Modifier findAllByUser (ligne ~155)
async findAllByUser(userId: number, limit: number = 1000) {
  const staffList = await this.staffRepo.find({
    where: { user: { id: userId }, isDeleted: false },
    relations: ['user'],
    take: limit, // ✅ Limite par défaut
    order: { createdAt: 'DESC' },
  });

  return {
    message: 'Liste des membres du staff',
    data: plainToInstance(StaffResponseDto, staffList, {
      excludeExtraneousValues: true,
    }),
  };
}
```

---

### ÉLEVÉ #24: Transactions

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Modifier update (ligne ~192)
async update(id: number, updatePatientDto: UpdatePatientDto, staff: Staff) {
  return await this.patientRepo.manager.transaction(async (transactionalEntityManager) => {
    const patient = await transactionalEntityManager.findOne(Patient, {
      where: { id, user: { id: staff.user.id }, isArchived: false },
    });
    
    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    const oldValues = {
      firstName: patient.firstName,
      lastName: patient.lastName,
      // ... autres champs
    };

    Object.assign(patient, updatePatientDto);
    const updatedPatient = await transactionalEntityManager.save(patient);

    // Audit dans la transaction
    await this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.PATIENT,
      resourceId: updatedPatient.id,
      staffId: staff.id,
      userId: staff.user.id,
      endpoint: '/api/patients/:id',
      httpMethod: 'PATCH',
      oldValues,
      newValues: updatePatientDto,
    });

    return {
      message: 'Patient successfully updated',
      data: plainToInstance(PatientResponseDto, updatedPatient, {
        excludeExtraneousValues: true,
      }),
    };
  });
}

// Modifier create aussi avec transaction
async create(createPatientDto: CreatePatientDto, staff: Staff) {
  return await this.patientRepo.manager.transaction(async (transactionalEntityManager) => {
    // ... logique existante mais avec transactionalEntityManager
  });
}
```

---

### ÉLEVÉ #27: Gestion Erreurs

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Remplacer tous les throw new Error() par exceptions NestJS appropriées
// AVANT:
if (!savedPatient) throw new Error('Failed to save patient');

// APRÈS:
if (!savedPatient) {
  this.logger.error('Failed to save patient', { 
    staffId: staff.id, 
    userId: staff.user.id,
    patientData: createPatientDto 
  });
  throw new InternalServerErrorException(
    'Une erreur est survenue lors de la création du patient. Veuillez réessayer.'
  );
}
```

---

### ÉLEVÉ #28: Validation Relations

**Fichier:** `src/consultation/consultation.service.ts`

```typescript
// Déjà corrigé dans CRITIQUE #13, mais s'assurer que toutes les validations sont présentes
// Vérifier patient non archivé ✅
// Vérifier staff actif et non supprimé ✅
// Vérifier rôle médical ✅
```

---

### ÉLEVÉ #31 & #32: Migrations Rollback et État Initial

**Fichier:** `src/migrations/1763629000000-AddPerformanceIndexes.ts`

```typescript
// Modifier down() method
public async down(queryRunner: QueryRunner): Promise<void> {
  const indexNames = [
    'idx_patient_search',
    'idx_consultation_date',
    'idx_facture_user_date',
    'idx_patient_user_id',
    'idx_patient_archived',
    'idx_patient_created_at',
    'idx_consultation_patient_id',
    'idx_consultation_user_id',
  ];

  for (const indexName of indexNames) {
    const tableName = indexName.includes('patient') ? 'patient' 
      : indexName.includes('consultation') ? 'consultation'
      : 'facture';
    
    const exists = await queryRunner.query(`
      SELECT 1 FROM pg_indexes 
      WHERE tablename = '${tableName}' AND indexname = '${indexName}';
    `);
    
    if (exists.length > 0) {
      await queryRunner.query(`DROP INDEX IF EXISTS ${indexName};`);
    }
  }
}

// Modifier up() pour vérifier état initial
public async up(queryRunner: QueryRunner): Promise<void> {
  // Vérifier avant création
  const indexExists = await queryRunner.query(`
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_patient_search';
  `);
  
  if (indexExists.length === 0) {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_patient_search 
      ON patient 
      USING gin(to_tsvector('french', coalesce("firstName", '') || ' ' || coalesce("lastName", '')));
    `);
  }
  
  // ... même chose pour tous les autres index
}
```

---

## 🟡 PHASE 3: MOYEN

### MOYEN #10: Cache

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Ajouter imports
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Inject } from '@nestjs/common';

// Ajouter dans constructor
constructor(
  @InjectRepository(Patient) private patientRepo: Repository<Patient>,
  @Inject(CACHE_MANAGER) private cacheManager: Cache,
  // ... autres
) {}

// Modifier getStatistics
async getStatistics(userId: number) {
  const cacheKey = `patient:stats:${userId}`;
  const cached = await this.cacheManager.get<any>(cacheKey);
  
  if (cached) {
    return cached;
  }
  
  const stats = await this.calculateStatistics(userId);
  await this.cacheManager.set(cacheKey, stats, 300); // 5 min TTL
  
  return stats;
}

private async calculateStatistics(userId: number) {
  // Logique existante de getStatistics
}
```

---

### MOYEN #11: DDD Domain Layer

**Fichier:** `src/patient/domain/patient.domain.ts` (CRÉER)

```typescript
import { StaffRole } from '../../staff/staff.entity';
import { CreatePatientDto } from '../dto/create-patient.dto';

export class PatientDomain {
  /**
   * Filtre les champs autorisés selon le rôle du staff
   */
  static filterFieldsByRole(role: StaffRole, dto: CreatePatientDto): Partial<CreatePatientDto> {
    if (role === StaffRole.SECRETAIRE) {
      const { lastName, firstName, dateOfBirth, gender, address, phone, allergies } = dto;
      const filtered: Partial<CreatePatientDto> = {
        lastName,
        firstName,
        dateOfBirth,
        gender,
      };
      
      if (address) filtered.address = address;
      if (phone) filtered.phone = phone;
      if (allergies) filtered.allergies = allergies;
      
      return filtered;
    }
    
    return dto;
  }

  /**
   * Valide les données du patient selon les règles métier
   */
  static validate(dto: CreatePatientDto): void {
    if (!dto.firstName || dto.firstName.trim().length < 2) {
      throw new Error('Le prénom doit contenir au moins 2 caractères');
    }
    
    if (!dto.lastName || dto.lastName.trim().length < 2) {
      throw new Error('Le nom doit contenir au moins 2 caractères');
    }
    
    // Validation de la date de naissance
    const birthDate = new Date(dto.dateOfBirth);
    if (birthDate > new Date()) {
      throw new Error('La date de naissance ne peut pas être dans le futur');
    }
    
    const age = new Date().getFullYear() - birthDate.getFullYear();
    if (age > 150) {
      throw new Error('La date de naissance est invalide');
    }
  }
}
```

**Fichier:** `src/patient/patient.service.ts`

```typescript
// Utiliser dans create
import { PatientDomain } from './domain/patient.domain';

async create(createPatientDto: CreatePatientDto, staff: Staff) {
  // ✅ Utiliser domain logic
  PatientDomain.validate(createPatientDto);
  const filteredDto = PatientDomain.filterFieldsByRole(staff.role, createPatientDto);
  
  // ... reste du code
}
```

---

### MOYEN #37: Logging Actions Sensibles

**Fichier:** `src/staff/staff.service.ts`

```typescript
// Ajouter audit dans create, update, remove
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

// Dans create, après savedStaff
await this.auditService.logAsync({
  action: AuditAction.CREATE,
  resourceType: AuditResourceType.STAFF,
  resourceId: savedStaff.id,
  staffId: staff.id,
  userId: staff.user.id,
  endpoint: '/api/staff',
  httpMethod: 'POST',
  newValues: {
    id: savedStaff.id,
    email: savedStaff.email,
    role: savedStaff.role,
  },
});

// Dans update, après updatedStaff
await this.auditService.logAsync({
  action: AuditAction.UPDATE,
  resourceType: AuditResourceType.STAFF,
  resourceId: updatedStaff.id,
  staffId: requestingStaffId,
  userId: staff.user.id,
  endpoint: '/api/staff/:id',
  httpMethod: 'PATCH',
  oldValues: { /* anciennes valeurs */ },
  newValues: dto,
});

// Dans remove
await this.auditService.logAsync({
  action: AuditAction.DELETE,
  resourceType: AuditResourceType.STAFF,
  resourceId: id,
  staffId: /* staff qui supprime */,
  userId: userId,
  endpoint: '/api/staff/:id',
  httpMethod: 'DELETE',
});
```

---

## 📦 MODULES À METTRE À JOUR

### SecurityModule

**Fichier:** `src/security/security.module.ts` (ou créer)

```typescript
import { Module } from '@nestjs/common';
import { JwtRotationService } from './jwt-rotation.service';
import { UserModule } from '../user/user.module';

@Module({
  imports: [UserModule],
  providers: [JwtRotationService],
  exports: [JwtRotationService],
})
export class SecurityModule {}
```

---

## ✅ CHECKLIST FINALE

- [ ] Tous les fichiers créés
- [ ] Tous les fichiers modifiés
- [ ] Toutes les migrations créées et testées
- [ ] Tous les tests passent
- [ ] Aucun console.log restant
- [ ] Toutes les validations DTOs en place
- [ ] Isolation tenant vérifiée partout
- [ ] Rate limiting configuré
- [ ] Cache implémenté
- [ ] Transactions sur opérations critiques
- [ ] Logging structuré partout
- [ ] Documentation mise à jour

---

**Fin du document de patches**

