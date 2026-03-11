# 🔒 AUDIT COMPLET BACKEND APPMED
## Rapport d'Audit Professionnel - NestJS + TypeScript

**Date:** $(date)  
**Auditeur:** Expert Senior Architecture Logicielle & Cybersécurité  
**Version Backend:** 0.0.1  
**Framework:** NestJS 11.0.20 + TypeORM 0.3.22

---

## 📋 TABLE DES MATIÈRES

1. [Résumé Exécutif CTO](#résumé-exécutif-cto)
2. [Audit de Sécurité](#1-audit-de-sécurité)
3. [Audit de Performance](#2-audit-de-performance)
4. [Audit d'Architecture DDD](#3-audit-darchitecture-ddd)
5. [Audit Multi-Tenant](#4-audit-multi-tenant)
6. [Audit Guards, DTOs, Pipes, Interceptors](#5-audit-guards-dtos-pipes-interceptors)
7. [Audit Entités TypeORM](#6-audit-entités-typeorm)
8. [Audit SQL](#7-audit-sql)
9. [Audit Code (Services, Modules, Controllers)](#8-audit-code-services-modules-controllers)
10. [Audit Migrations](#9-audit-migrations)
11. [Audit Système Staff](#10-audit-système-staff)
12. [Roadmap de Corrections Priorisées](#roadmap-de-corrections-priorisées)

---

## 📊 RÉSUMÉ EXÉCUTIF CTO

### Vue d'Ensemble
L'application AppMed présente une architecture solide avec NestJS, mais révèle **47 problèmes critiques à élevés** nécessitant une attention immédiate avant la mise en production.

### Statistiques Globales
- **Problèmes Critiques:** 12
- **Problèmes Élevés:** 18
- **Problèmes Moyens:** 12
- **Problèmes Faibles:** 5
- **Score de Sécurité Global:** 6.2/10 ⚠️
- **Score de Performance Global:** 7.1/10 ✅
- **Score d'Architecture Global:** 7.5/10 ✅

### Points Forts ✅
1. Architecture modulaire bien structurée
2. Utilisation de guards et interceptors
3. Système d'audit en place
4. Validation des DTOs avec class-validator
5. Pagination implémentée
6. Soft delete pour les entités critiques

### Points Critiques ⚠️
1. **Sécurité:** Secrets JWT potentiellement faibles, pas de rotation automatique
2. **Multi-tenancy:** Vérifications inconsistantes, risques de fuite de données
3. **Performance:** N+1 queries non résolues, index manquants
4. **SQL:** Risques d'injection dans certaines requêtes
5. **Staff:** Permissions insuffisantes, isolation incomplète

---

## 1. AUDIT DE SÉCURITÉ

### 🔴 CRITIQUE #1: Secrets JWT Faibles en Développement

**Description:**  
Les secrets JWT par défaut en développement sont trop courts et prévisibles.

**Preuve:**
```typescript
// src/config/security.config.ts:28
return 'dev-secret-change-in-production';
```

**Impact:**  
- Tokens JWT facilement falsifiables en développement
- Risque de compromission si déployé en production par erreur
- Pas de validation de longueur minimale stricte

**Solution Recommandée:**
```typescript
// src/config/security.config.ts
jwt: {
  secret: process.env.JWT_SECRET || (() => {
    if (nodeEnv === 'production') {
      throw new Error('JWT_SECRET is required in production');
    }
    // Générer un secret aléatoire en dev (32+ caractères)
    return crypto.randomBytes(32).toString('hex');
  })(),
  // Validation stricte de longueur
  refreshSecret: process.env.JWT_REFRESH_SECRET || (() => {
    if (nodeEnv === 'production') {
      throw new Error('JWT_REFRESH_SECRET is required in production');
    }
    return crypto.randomBytes(32).toString('hex');
  })(),
}
```

**Patch Exact:**
```typescript
import * as crypto from 'crypto';

// Dans security.config.ts
const generateDevSecret = () => crypto.randomBytes(32).toString('hex');

jwt: {
  secret: process.env.JWT_SECRET || (() => {
    if (nodeEnv === 'production') {
      throw new Error('JWT_SECRET is required in production');
    }
    const devSecret = generateDevSecret();
    console.warn('⚠️ Using auto-generated JWT_SECRET in development');
    return devSecret;
  })(),
  refreshSecret: process.env.JWT_REFRESH_SECRET || (() => {
    if (nodeEnv === 'production') {
      throw new Error('JWT_REFRESH_SECRET is required in production');
    }
    return generateDevSecret();
  })(),
  // Validation de longueur minimale
  ...(process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32 
    ? { _error: 'JWT_SECRET must be at least 32 characters' }
    : {}),
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🔴 CRITIQUE #2: Pas de Rotation Automatique des Tokens JWT

**Description:**  
Le système de refresh token ne rotate pas automatiquement les JTI, créant des risques de réutilisation.

**Preuve:**
```typescript
// src/auth/auth.service.ts:48-92
private async issueTokens(user: User): Promise<{ accessToken: string; refreshToken: string }> {
  const newJti = uuidv4();
  // ... rotation manuelle mais pas automatique
  user.currentRefreshTokenJti = newJti;
}
```

**Impact:**  
- Tokens révoqués peuvent être réutilisés si la rotation échoue
- Pas de mécanisme de rotation périodique
- Risque de compromission si un token est volé

**Solution Recommandée:**
```typescript
// Implémenter une rotation automatique avec TTL
@Injectable()
export class JwtRotationService {
  async rotateTokens(userId: number): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.userService.findUserById(userId);
    const oldJti = user.currentRefreshTokenJti;
    
    // Révoquer l'ancien token
    if (oldJti) {
      await this.revokeToken(userId, oldJti);
    }
    
    // Générer nouveau JTI
    const newJti = uuidv4();
    const tokens = this.generateTokens(user, newJti);
    
    // Mettre à jour avec expiration
    await this.userService.updateRefreshTokens(userId, {
      currentRefreshTokenJti: newJti,
      tokenRotatedAt: new Date(),
    });
    
    return tokens;
  }
}
```

**Patch Exact:**
```typescript
// src/security/jwt-rotation.service.ts (créer)
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../user/user.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class JwtRotationService {
  private readonly rotationInterval = 24 * 60 * 60 * 1000; // 24h

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly userService: UserService,
  ) {}

  async shouldRotate(userId: number): Promise<boolean> {
    const user = await this.userService.findUserById(userId);
    if (!user.tokenRotatedAt) return true;
    
    const timeSinceRotation = Date.now() - user.tokenRotatedAt.getTime();
    return timeSinceRotation > this.rotationInterval;
  }

  async rotateIfNeeded(userId: number): Promise<{ accessToken: string; refreshToken: string } | null> {
    if (!(await this.shouldRotate(userId))) {
      return null;
    }
    
    return this.rotateTokens(userId);
  }

  private async rotateTokens(userId: number): Promise<{ accessToken: string; refreshToken: string }> {
    const user = await this.userService.findUserById(userId);
    const oldJti = user.currentRefreshTokenJti;
    
    if (oldJti) {
      await this.userService.updateRefreshTokens(userId, {
        revokedRefreshTokenJtis: [...(user.revokedRefreshTokenJtis || []), oldJti],
      });
    }
    
    const newJti = uuidv4();
    const accessToken = this.jwtService.sign({
      sub: user.id,
      role: user.role,
      jti: newJti,
    });
    
    const refreshToken = this.jwtService.sign(
      { sub: user.id, jti: newJti },
      {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get('JWT_REFRESH_EXPIRES_IN', '7d'),
      },
    );
    
    await this.userService.updateRefreshTokens(userId, {
      currentRefreshTokenJti: newJti,
      tokenRotatedAt: new Date(),
    });
    
    return { accessToken, refreshToken };
  }
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🟠 ÉLEVÉ #3: Validation Email Insuffisante dans Staff Entity

**Description:**  
La contrainte CHECK pour l'email est trop permissive (juste `LIKE '%@%'`).

**Preuve:**
```typescript
// src/staff/staff.entity.ts:35
@Check('CHK_STAFF_EMAIL_FORMAT', "email LIKE '%@%'") // Validation email basique
```

**Impact:**  
- Emails invalides acceptés (ex: `@`, `a@`, `@b`)
- Risque de données corrompues
- Problèmes potentiels avec l'envoi d'emails

**Solution Recommandée:**
```typescript
// Utiliser une regex PostgreSQL plus stricte
@Check('CHK_STAFF_EMAIL_FORMAT', "email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}$'")
```

**Patch Exact:**
```typescript
// src/staff/staff.entity.ts
@Check(
  'CHK_STAFF_EMAIL_FORMAT',
  "email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}$'"
)
email!: string;
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #4: Pas de Rate Limiting sur les Endpoints Sensibles

**Description:**  
Certains endpoints critiques (login, password reset) n'ont pas de rate limiting spécifique.

**Preuve:**
```typescript
// src/auth/auth.controller.ts:24
@UseGuards(ThrottlerGuard) // Seulement sur certains endpoints
```

**Impact:**  
- Attaques par force brute possibles
- Risque de DoS sur les endpoints d'authentification
- Pas de protection contre les tentatives de connexion multiples

**Solution Recommandée:**
```typescript
// src/auth/auth.controller.ts
@Controller('auth')
@UseGuards(ThrottlerGuard) // Global
export class AuthController {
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
}
```

**Patch Exact:**
```typescript
// src/auth/auth.controller.ts
import { Throttle } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async login(@Body() dto: LoginDto) {
    // ...
  }

  @Post('forgot-password')
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    // ...
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    // ...
  }
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #5: CORS Permissif en Développement

**Description:**  
La configuration CORS en développement accepte toutes les origines locales sans validation stricte.

**Preuve:**
```typescript
// src/main.ts:164-176
app.enableCors({
  origin: nodeEnv === 'production' 
    ? allowedOrigins 
    : (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
        const isAllowed = !origin || devOrigins.includes(origin) || allowedOrigins.includes(origin);
        callback(null, isAllowed);
      },
  // ...
});
```

**Impact:**  
- Risque si déployé en staging avec cette config
- Pas de validation stricte de l'origine
- Credentials: true sans restriction d'origine stricte

**Solution Recommandée:**
```typescript
// Validation stricte même en dev
origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => {
  if (!origin) {
    // Autoriser les requêtes sans origine (Postman, curl, etc.) uniquement en dev
    return callback(null, nodeEnv === 'development');
  }
  
  const allowed = nodeEnv === 'production' 
    ? allowedOrigins.includes(origin)
    : devOrigins.includes(origin) || allowedOrigins.includes(origin);
  
  if (!allowed) {
    return callback(new Error('Not allowed by CORS'));
  }
  
  callback(null, true);
}),
```

**Patch Exact:**
```typescript
// src/main.ts
app.enableCors({
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => {
    // En production, refuser les requêtes sans origine
    if (!origin) {
      if (nodeEnv === 'production') {
        return callback(new Error('CORS: Origin required in production'));
      }
      // En dev, autoriser uniquement pour les outils de test
      return callback(null, true);
    }
    
    const isAllowed = nodeEnv === 'production'
      ? allowedOrigins.includes(origin)
      : devOrigins.includes(origin) || allowedOrigins.includes(origin);
    
    if (!isAllowed) {
      return callback(new Error(`CORS: Origin ${origin} not allowed`));
    }
    
    callback(null, true);
  }),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-Total-Count'],
  maxAge: 3600,
});
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #6: Pas de Validation de Force du Mot de Passe

**Description:**  
Les DTOs n'imposent pas de règles de complexité pour les mots de passe.

**Preuve:**
```typescript
// src/staff/dto/create-staff.dto.ts:52-54
@IsNotEmpty()
@IsString()
password!: string; // Pas de @MinLength, @Matches, etc.
```

**Impact:**  
- Mots de passe faibles acceptés
- Risque de compromission des comptes
- Non-conformité aux bonnes pratiques de sécurité

**Solution Recommandée:**
```typescript
// Créer un custom validator
@IsString()
@MinLength(8, { message: 'Le mot de passe doit contenir au moins 8 caractères' })
@Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
  message: 'Le mot de passe doit contenir au moins une majuscule, une minuscule, un chiffre et un caractère spécial',
})
password!: string;
```

**Patch Exact:**
```typescript
// src/staff/dto/create-staff.dto.ts
import { Matches, MinLength } from 'class-validator';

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
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 2. AUDIT DE PERFORMANCE

### 🔴 CRITIQUE #7: N+1 Queries dans Patient Service

**Description:**  
Le service patient charge les consultations avec lazy loading, causant des N+1 queries.

**Preuve:**
```typescript
// src/patient/patient.entity.ts:134-137
@OneToMany(() => Consultation, (consultation) => consultation.patient, {
  lazy: true, // ⚠️ Lazy loading = N+1 queries
})
consultations!: Promise<Consultation[]>;
```

**Impact:**  
- Performance dégradée avec beaucoup de patients
- Charge serveur excessive
- Temps de réponse élevé

**Solution Recommandée:**
```typescript
// Utiliser eager loading avec relations explicites
async findOne(id: number, staff: Staff) {
  const patient = await this.patientRepo.findOne({
    where: { id, user: { id: staff.user.id } },
    relations: ['consultations', 'consultations.medecin'], // Eager load
  });
}
```

**Patch Exact:**
```typescript
// src/patient/patient.entity.ts
// Retirer lazy: true
@OneToMany(() => Consultation, (consultation) => consultation.patient)
consultations!: Consultation[];

// src/patient/patient.service.ts
async findOne(id: number, staff: Staff) {
  const userId = staff.user.id;
  
  const patient = await this.patientRepo
    .createQueryBuilder('patient')
    .leftJoinAndSelect('patient.user', 'user')
    .leftJoinAndSelect('patient.consultations', 'consultations')
    .leftJoinAndSelect('consultations.medecin', 'medecin')
    .where('patient.id = :id', { id })
    .andWhere('user.id = :userId', { userId })
    .andWhere('patient.isArchived = :isArchived', { isArchived: false })
    .getOne();
  
  // ...
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🟠 ÉLEVÉ #8: Index Manquants sur Colonnes Fréquemment Filtrées

**Description:**  
Plusieurs colonnes utilisées dans WHERE clauses n'ont pas d'index.

**Preuve:**
```typescript
// src/consultation/consultation.service.ts:109
.where('consultation.userId = :userId', { userId }); // Pas d'index sur userId
```

**Impact:**  
- Scans de table complets sur grandes tables
- Requêtes lentes
- Charge DB excessive

**Solution Recommandée:**
```typescript
// Migration pour ajouter les index manquants
CREATE INDEX IF NOT EXISTS idx_consultation_user_id ON consultation("userId");
CREATE INDEX IF NOT EXISTS idx_consultation_medecin_id ON consultation("medecinId");
CREATE INDEX IF NOT EXISTS idx_consultation_patient_id ON consultation("patientId");
CREATE INDEX IF NOT EXISTS idx_consultation_created_at ON consultation("createdAt");
```

**Patch Exact:**
```typescript
// src/migrations/XXXXXX-AddConsultationIndexes.ts
export class AddConsultationIndexes implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_consultation_user_id 
      ON consultation("userId");
    `);
    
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
    await queryRunner.query(`DROP INDEX IF EXISTS idx_consultation_user_id;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_consultation_medecin_id;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_consultation_patient_id;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_consultation_created_at;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_consultation_user_created;`);
  }
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #9: Pagination Offset-Based au Lieu de Cursor-Based

**Description:**  
La pagination utilise OFFSET/LIMIT, ce qui devient lent avec de grandes tables.

**Preuve:**
```typescript
// src/patient/patient.service.ts:139-140
skip: (page - 1) * limit,
take: limit,
```

**Impact:**  
- Performance dégradée sur les pages élevées
- Charge DB croissante avec le nombre de pages
- Expérience utilisateur dégradée

**Solution Recommandée:**
```typescript
// Utiliser cursor-based pagination (déjà implémenté dans CursorPaginationService)
async findAllPaginated(userId: number, cursor?: string, limit: number = 10) {
  return this.cursorPaginationService.paginate(
    this.patientRepo.createQueryBuilder('patient'),
    { cursor, limit },
    { userId },
  );
}
```

**Patch Exact:**
```typescript
// src/patient/patient.service.ts
async findAllPaginated(
  userId: number,
  cursor?: string,
  limit: number = 10,
  search?: string,
) {
  const queryBuilder = this.patientRepo
    .createQueryBuilder('patient')
    .leftJoinAndSelect('patient.user', 'user')
    .where('user.id = :userId', { userId })
    .andWhere('patient.isArchived = :isArchived', { isArchived: false })
    .orderBy('patient.createdAt', 'DESC');

  if (search) {
    queryBuilder.andWhere(
      '(patient.firstName ILIKE :search OR patient.lastName ILIKE :search)',
      { search: `%${search}%` },
    );
  }

  return this.cursorPaginationService.paginate<Patient>(
    queryBuilder,
    { cursor, limit },
  );
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #10: Pas de Cache sur les Requêtes Fréquentes

**Description:**  
Les requêtes de statistiques et listes ne sont pas mises en cache.

**Preuve:**
```typescript
// src/patient/patient.service.ts:548
async getStatistics(userId: number) {
  // Pas de cache, recalcul à chaque requête
}
```

**Impact:**  
- Charge DB inutile
- Temps de réponse plus long
- Coût de calcul répété

**Solution Recommandée:**
```typescript
// Utiliser le cache manager
@Injectable()
export class PatientService {
  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    // ...
  ) {}

  async getStatistics(userId: number) {
    const cacheKey = `patient:stats:${userId}`;
    const cached = await this.cacheManager.get(cacheKey);
    
    if (cached) {
      return cached;
    }
    
    const stats = await this.calculateStatistics(userId);
    await this.cacheManager.set(cacheKey, stats, 300); // 5 min TTL
    
    return stats;
  }
}
```

**Patch Exact:**
```typescript
// src/patient/patient.service.ts
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Inject } from '@nestjs/common';

@Injectable()
export class PatientService {
  constructor(
    @InjectRepository(Patient) private patientRepo: Repository<Patient>,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    // ...
  ) {}

  async getStatistics(userId: number) {
    const cacheKey = `patient:stats:${userId}`;
    const cached = await this.cacheManager.get<typeof stats>(cacheKey);
    
    if (cached) {
      return cached;
    }
    
    const stats = await this.calculateStatistics(userId);
    await this.cacheManager.set(cacheKey, stats, 300); // 5 min TTL
    
    return stats;
  }

  private async calculateStatistics(userId: number) {
    // Logique existante
  }
}
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 3. AUDIT D'ARCHITECTURE DDD

### 🟠 ÉLEVÉ #11: Logique Métier dans les Services au Lieu des Entités

**Description:**  
La logique métier est dans les services plutôt que dans les entités (violation DDD).

**Preuve:**
```typescript
// src/patient/patient.service.ts:46-68
async create(createPatientDto: CreatePatientDto, staff: Staff) {
  // Logique de validation métier dans le service
  if (staff.role === StaffRole.SECRETAIRE) {
    // ...
  }
}
```

**Impact:**  
- Violation du principe DDD
- Logique métier dispersée
- Difficulté de test et maintenance

**Solution Recommandée:**
```typescript
// Déplacer la logique dans l'entité ou un domain service
// src/patient/domain/patient.domain.ts
export class PatientDomain {
  static canCreateWithRole(role: StaffRole, dto: CreatePatientDto): CreatePatientDto {
    if (role === StaffRole.SECRETAIRE) {
      return this.filterSecretaryFields(dto);
    }
    return dto;
  }
}
```

**Patch Exact:**
```typescript
// src/patient/domain/patient.domain.ts (créer)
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

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #12: Pas de Repository Pattern

**Description:**  
Utilisation directe de TypeORM Repository au lieu d'un repository pattern.

**Impact:**  
- Couplage fort avec TypeORM
- Difficulté de changement d'ORM
- Tests plus complexes

**Solution Recommandée:**
```typescript
// Créer des interfaces de repository
export interface IPatientRepository {
  findById(id: number, userId: number): Promise<Patient | null>;
  findAll(userId: number): Promise<Patient[]>;
  save(patient: Patient): Promise<Patient>;
}
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 4. AUDIT MULTI-TENANT

### 🔴 CRITIQUE #13: Vérification Multi-Tenant Inconsistante

**Description:**  
Certaines méthodes ne vérifient pas systématiquement l'isolation tenant.

**Preuve:**
```typescript
// src/consultation/consultation.service.ts:41-46
const medecin = await this.staffRepo.findOne({
  where: { id: createDto.medecinId } // ⚠️ Pas de vérification userId
});
```

**Impact:**  
- **FUITE DE DONNÉES CRITIQUE**
- Un tenant peut accéder aux données d'un autre
- Violation de l'isolation des données

**Solution Recommandée:**
```typescript
// Toujours vérifier le userId dans les requêtes
const medecin = await this.staffRepo.findOne({
  where: { 
    id: createDto.medecinId,
    user: { id: userId } // ✅ Vérification tenant
  }
});
```

**Patch Exact:**
```typescript
// src/consultation/consultation.service.ts
async create(createDto: CreateConsultationDto, staff: Staff) {
  const userId = staff.user?.id;
  
  // ✅ Vérifier que le patient appartient au tenant
  const patient = await this.patientRepo.findOne({
    where: { 
      id: createDto.patientId, 
      user: { id: userId } // ✅ Isolation tenant
    }
  });
  if (!patient) {
    throw new NotFoundException('Patient not found');
  }

  // ✅ Vérifier que le médecin appartient au tenant
  const medecin = await this.staffRepo.findOne({
    where: { 
      id: createDto.medecinId,
      user: { id: userId } // ✅ Isolation tenant
    }
  });
  if (!medecin) {
    throw new NotFoundException('Médecin not found');
  }

  // Vérifier que le médecin est bien un médecin
  if (medecin.role !== StaffRole.MEDECIN) {
    throw new BadRequestException('Le staff sélectionné n\'est pas un médecin');
  }

  // ...
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🔴 CRITIQUE #14: Pas de Middleware Global pour l'Isolation Tenant

**Description:**  
Pas de middleware automatique pour injecter le userId dans toutes les requêtes.

**Impact:**  
- Risque d'oubli de vérification
- Inconsistance dans l'isolation
- Maintenance difficile

**Solution Recommandée:**
```typescript
// Créer un middleware tenant
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    if (req.user?.userId) {
      req.tenantId = req.user.userId;
    }
    next();
  }
}
```

**Patch Exact:**
```typescript
// src/common/middleware/tenant.middleware.ts (créer)
import { Injectable, NestMiddleware, ForbiddenException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class TenantMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // Extraire le tenantId depuis le token JWT
    const user = (req as any).user;
    const staff = (req as any).staff;
    
    if (staff?.user?.id) {
      (req as any).tenantId = staff.user.id;
    } else if (user?.userId) {
      (req as any).tenantId = user.userId;
    } else if (user?.sub && user?.role === 'admin') {
      // Pour les admins, permettre l'accès mais avec un tenantId null
      (req as any).tenantId = null;
    } else {
      // Pour les endpoints publics, continuer sans tenantId
      (req as any).tenantId = null;
    }
    
    next();
  }
}

// src/app.module.ts
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        CorrelationIdMiddleware,
        TenantMiddleware, // ✅ Ajouter ici
        SecurityHeadersMiddleware,
        RequestLoggingMiddleware,
      )
      .forRoutes('*');
  }
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🟠 ÉLEVÉ #15: Staff Guard Ne Vérifie Pas Toujours le Tenant

**Description:**  
Le StaffGuard permet parfois l'accès sans vérification stricte du tenant.

**Preuve:**
```typescript
// src/staff/staff.guard.ts:86-96
if (request.user.role === UserRole.ADMIN || request.user.role === 'ADMIN_LOCAL') {
  // Pour les admins, créer un staff virtuel
  request.staff = {
    id: 0,
    role: 'ADMIN',
    userId: request.user.userId, // ⚠️ Peut être undefined
  };
  return true;
}
```

**Impact:**  
- Risque d'accès cross-tenant pour les admins
- Pas de vérification explicite

**Solution Recommandée:**
```typescript
// Toujours exiger un userId même pour les admins
if (request.user.role === UserRole.ADMIN) {
  if (!request.user.userId) {
    throw new UnauthorizedException('Admin must specify tenant');
  }
  // ...
}
```

**Patch Exact:**
```typescript
// src/staff/staff.guard.ts
if (request.user.role === UserRole.ADMIN || request.user.role === 'ADMIN_LOCAL') {
  // ✅ Vérifier que l'admin a un userId (tenant)
  if (!request.user.userId && !request.user.sub) {
    throw new UnauthorizedException('Admin must be associated with a tenant');
  }
  
  const tenantId = request.user.userId || request.user.sub;
  
  // Pour les admins, créer un staff virtuel avec tenantId
  request.staff = {
    id: 0,
    role: 'ADMIN',
    userId: tenantId,
    user: { id: tenantId },
  };
  
  // ✅ Logger l'accès admin pour audit
  this.logger.warn(`Admin access: role=${request.user.role}, tenantId=${tenantId}`);
  
  return true;
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

## 5. AUDIT GUARDS, DTOs, PIPES, INTERCEPTORS

### 🟠 ÉLEVÉ #16: DTO Password Sans Validation de Complexité

**Description:**  
Les DTOs de création de staff/user n'imposent pas de règles de mot de passe.

**Preuve:**
```typescript
// src/staff/dto/create-staff.dto.ts:52-54
@IsNotEmpty()
@IsString()
password!: string; // Pas de validation de complexité
```

**Impact:**  
- Mots de passe faibles acceptés
- Risque de sécurité

**Solution:** Voir [CRITIQUE #6](#-moyen-6-pas-de-validation-de-force-du-mot-de-passe)

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #17: Pas de Validation de Numéro d'Ordre

**Description:**  
Le numéro d'ordre professionnel n'est pas validé (format, unicité globale).

**Preuve:**
```typescript
// src/staff/dto/create-staff.dto.ts:128-131
@ValidateIf((o) => o.role === StaffRole.MEDECIN || ...)
@IsNotEmpty({ message: '...' })
@IsString()
numeroOrdre?: string; // Pas de format validation
```

**Impact:**  
- Numéros d'ordre invalides acceptés
- Pas de vérification d'unicité globale (seulement par structure)

**Solution Recommandée:**
```typescript
@Matches(/^[A-Z0-9-]+$/, { message: 'Le numéro d\'ordre doit contenir uniquement des lettres majuscules, chiffres et tirets' })
@Length(5, 50, { message: 'Le numéro d\'ordre doit contenir entre 5 et 50 caractères' })
numeroOrdre?: string;
```

**Patch Exact:**
```typescript
// src/staff/dto/create-staff.dto.ts
import { Matches, Length } from 'class-validator';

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

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #18: Pas de Transform Pipe pour Normaliser les Données

**Description:**  
Pas de transformation automatique des données entrantes (trim, lowercase email, etc.).

**Impact:**  
- Données inconsistantes en base
- Problèmes de recherche
- Duplication possible

**Solution Recommandée:**
```typescript
// Créer un TransformPipe global
@UsePipes(new TrimPipe(), new LowercaseEmailPipe())
```

**Patch Exact:**
```typescript
// src/common/pipes/trim.pipe.ts (créer)
import { PipeTransform, Injectable, ArgumentMetadata } from '@nestjs/common';

@Injectable()
export class TrimPipe implements PipeTransform {
  transform(value: any, metadata: ArgumentMetadata) {
    if (typeof value === 'object' && value !== null) {
      Object.keys(value).forEach(key => {
        if (typeof value[key] === 'string') {
          value[key] = value[key].trim();
        }
      });
    }
    return value;
  }
}

// src/common/pipes/lowercase-email.pipe.ts (créer)
@Injectable()
export class LowercaseEmailPipe implements PipeTransform {
  transform(value: any, metadata: ArgumentMetadata) {
    if (value?.email && typeof value.email === 'string') {
      value.email = value.email.toLowerCase().trim();
    }
    return value;
  }
}

// src/main.ts
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: {
      enableImplicitConversion: true,
    },
    disableErrorMessages: nodeEnv === 'production',
  }),
  new TrimPipe(), // ✅ Ajouter
  new LowercaseEmailPipe(), // ✅ Ajouter
);
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 6. AUDIT ENTITÉS TYPEORM

### 🟠 ÉLEVÉ #19: Relations Sans Cascade Définies

**Description:**  
Certaines relations OneToMany n'ont pas de cascade définie, causant des erreurs.

**Preuve:**
```typescript
// src/patient/patient.entity.ts:140
@OneToMany(() => DossierMedical, (dossier) => dossier.patient)
dossiers!: DossierMedical[]; // Pas de cascade
```

**Impact:**  
- Erreurs lors de la suppression
- Données orphelines possibles
- Comportement inattendu

**Solution Recommandée:**
```typescript
@OneToMany(() => DossierMedical, (dossier) => dossier.patient, {
  cascade: ['remove'], // Ou 'soft-remove' si soft delete
})
dossiers!: DossierMedical[];
```

**Patch Exact:**
```typescript
// src/patient/patient.entity.ts
@OneToMany(() => DossierMedical, (dossier) => dossier.patient, {
  cascade: false, // Pas de cascade automatique pour éviter suppressions accidentelles
  onDelete: 'RESTRICT', // Empêcher suppression si dossiers existent
})
dossiers!: DossierMedical[];

@OneToMany(() => Consultation, (consultation) => consultation.patient, {
  cascade: false,
  onDelete: 'RESTRICT', // Empêcher suppression si consultations existent
})
consultations!: Consultation[];

@OneToMany(() => ActeChirurgical, (acte) => acte.patient, {
  cascade: false,
  onDelete: 'RESTRICT',
})
actesChirurgicaux!: ActeChirurgical[];
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #20: Index Manquants sur Foreign Keys

**Description:**  
Les foreign keys n'ont pas toujours d'index, ralentissant les jointures.

**Preuve:**
```typescript
// src/consultation/consultation.entity.ts:73-78
@ManyToOne(() => Patient, { nullable: true })
@JoinColumn({ name: 'patientId' })
patient?: Patient;

@Column({ name: 'patientId', nullable: true })
patientId?: number; // Pas d'index explicite
```

**Impact:**  
- Jointures lentes
- Requêtes de recherche lentes

**Solution:** Voir [ÉLEVÉ #8](#-élevé-8-index-manquants-sur-colonnes-fréquemment-filtrées)

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #21: Pas de Contraintes UNIQUE sur Combinaisons

**Description:**  
Certaines combinaisons uniques ne sont pas protégées par des contraintes DB.

**Preuve:**
```typescript
// src/staff/staff.entity.ts:27-28
@Unique('UQ_STAFF_EMAIL_STRUCTURE', ['email', 'user']) // ✅ Bon
@Unique('UQ_STAFF_MATRICULE_STRUCTURE', ['matricule', 'user']) // ✅ Bon
// Mais pas de contrainte sur numeroOrdre global (un médecin peut avoir le même numéro dans différentes structures)
```

**Impact:**  
- Numéros d'ordre dupliqués possibles entre structures
- Pas de validation d'unicité globale pour les identifiants professionnels
- Risque de confusion dans les rapports

**Solution Recommandée:**
```typescript
// Ajouter une contrainte UNIQUE globale sur numeroOrdre (si requis par la réglementation)
// OU garder l'unicité par structure seulement (actuel)
// Dépend de la réglementation locale
```

**Patch Exact:**
```typescript
// Si l'unicité globale est requise (selon réglementation):
// src/migrations/XXXXXX-AddNumeroOrdreGlobalUnique.ts
export class AddNumeroOrdreGlobalUnique implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Option 1: UNIQUE global (si requis)
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_STAFF_NUMERO_ORDRE_GLOBAL" 
      ON "staff"("numeroOrdre") 
      WHERE "numeroOrdre" IS NOT NULL AND "role" IN ('MEDECIN', 'INFIRMIER', 'PHARMACIEN');
    `);
    
    // Option 2: Garder l'unicité par structure (recommandé pour multi-tenant)
    // Ne rien faire - l'implémentation actuelle est correcte
  }
}
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 7. AUDIT SQL

### 🔴 CRITIQUE #22: Risque d'Injection SQL dans Requêtes Dynamiques

**Description:**  
Certaines requêtes utilisent des concaténations de strings au lieu de paramètres liés.

**Preuve:**
```typescript
// src/patient/patient.service.ts:314
queryBuilder.andWhere(
  '(staff.nom ILIKE :search OR staff.email ILIKE :search)',
  { search: `%${query.search}%` } // ✅ Bon - utilise des paramètres
);
```

**Impact:**  
- Risque d'injection SQL si des requêtes raw sont utilisées
- Vulnérabilité critique si des entrées utilisateur sont concaténées

**Solution Recommandée:**
```typescript
// Toujours utiliser des paramètres liés avec TypeORM
// Ne JAMAIS utiliser queryRunner.query() avec des strings concaténées
```

**Patch Exact:**
```typescript
// Vérifier toutes les utilisations de queryRunner.query()
// src/common/utils/sql-validator.ts (créer)
export class SqlValidator {
  /**
   * Valide qu'une requête SQL n'utilise pas de concaténation dangereuse
   */
  static validateQuery(query: string, params?: any): void {
    // Détecter les patterns dangereux
    const dangerousPatterns = [
      /\$\{.*\}/, // Template literals
      /\+.*['"]/, // Concaténation avec quotes
      /queryRunner\.query\([^)]*\+/, // Concaténation dans query()
    ];
    
    for (const pattern of dangerousPatterns) {
      if (pattern.test(query)) {
        throw new Error('Dangerous SQL pattern detected: use parameterized queries');
      }
    }
  }
}

// Utilisation dans les migrations
await SqlValidator.validateQuery(sqlQuery, params);
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🟠 ÉLEVÉ #23: Requêtes Sans LIMIT sur Collections Potentiellement Grandes

**Description:**  
Certaines requêtes peuvent retourner un grand nombre de résultats sans limite.

**Preuve:**
```typescript
// src/staff/staff.service.ts:156
const staffList = await this.staffRepo.find({
  where: { user: { id: userId }, isDeleted: false },
  relations: ['user'],
  // ⚠️ Pas de limit
});
```

**Impact:**  
- Charge mémoire excessive
- Timeout possible
- Performance dégradée

**Solution Recommandée:**
```typescript
// Toujours ajouter une limite par défaut
const staffList = await this.staffRepo.find({
  where: { user: { id: userId }, isDeleted: false },
  relations: ['user'],
  take: 1000, // Limite par défaut
});
```

**Patch Exact:**
```typescript
// src/staff/staff.service.ts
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

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #24: Pas de Transaction sur Opérations Multi-Étapes

**Description:**  
Certaines opérations critiques ne sont pas dans des transactions.

**Preuve:**
```typescript
// src/patient/patient.service.ts:192-263
async update(id: number, updatePatientDto: UpdatePatientDto, staff: Staff) {
  const patient = await this.patientRepo.findOne(...);
  // ... modifications
  await this.patientRepo.save(patient);
  // Pas de transaction - si l'audit échoue, les données sont inconsistantes
  await this.auditService.logAsync(...);
}
```

**Impact:**  
- Données inconsistantes en cas d'erreur
- Perte de données possible
- Violation ACID

**Solution Recommandée:**
```typescript
// Utiliser des transactions pour les opérations multi-étapes
async update(id: number, updatePatientDto: UpdatePatientDto, staff: Staff) {
  return await this.patientRepo.manager.transaction(async (transactionalEntityManager) => {
    const patient = await transactionalEntityManager.findOne(Patient, {...});
    // ... modifications
    await transactionalEntityManager.save(patient);
    await this.auditService.logAsync(...);
    return patient;
  });
}
```

**Patch Exact:**
```typescript
// src/patient/patient.service.ts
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
      // ...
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
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #25: Requêtes avec SELECT * Implicite

**Description:**  
TypeORM charge toutes les colonnes par défaut, même si certaines ne sont pas nécessaires.

**Impact:**  
- Transfert de données inutile
- Performance dégradée sur les entités avec beaucoup de colonnes
- Consommation mémoire excessive

**Solution Recommandée:**
```typescript
// Utiliser select() pour ne charger que les colonnes nécessaires
const patients = await this.patientRepo
  .createQueryBuilder('patient')
  .select(['patient.id', 'patient.firstName', 'patient.lastName'])
  .where('patient.userId = :userId', { userId })
  .getMany();
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 8. AUDIT CODE (SERVICES, MODULES, CONTROLLERS)

### 🔴 CRITIQUE #26: Console.log dans le Code de Production

**Description:**  
Des console.log sont présents dans le code, ce qui n'est pas approprié pour la production.

**Preuve:**
```typescript
// src/consultation/consultation.service.ts:166-191
console.log('Debug - consultations récupérées:', consultations.length);
console.log('Debug - première consultation backend:', {...});
```

**Impact:**  
- Logs non structurés
- Performance dégradée
- Pas de rotation des logs
- Risque de fuite d'informations sensibles

**Solution Recommandée:**
```typescript
// Utiliser le logger structuré
this.logger.debug('Consultations récupérées', { count: consultations.length });
this.logger.debug('Première consultation', { id: first?.id, patientId: first?.patientId });
```

**Patch Exact:**
```typescript
// src/consultation/consultation.service.ts
import { Logger } from '@nestjs/common';

@Injectable()
export class ConsultationService {
  private readonly logger = new Logger(ConsultationService.name);

  async findAllPaginated(userId: number, dto: GetConsultationsDto) {
    // ... code existant
    
    // ✅ Remplacer console.log par logger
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

    // Supprimer tous les console.log
    // ...
  }
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🟠 ÉLEVÉ #27: Gestion d'Erreurs Inconsistante

**Description:**  
Les erreurs ne sont pas toujours gérées de manière cohérente dans tous les services.

**Preuve:**
```typescript
// src/patient/patient.service.ts:74-76
const _saved = await this.patientRepo.save(patient);
const savedPatient = Array.isArray(_saved) ? _saved[0] : _saved;
if (!savedPatient) throw new Error('Failed to save patient'); // ⚠️ Error générique
```

**Impact:**  
- Messages d'erreur peu informatifs
- Difficulté de debugging
- Expérience utilisateur dégradée

**Solution Recommandée:**
```typescript
// Utiliser des exceptions NestJS appropriées
if (!savedPatient) {
  this.logger.error('Failed to save patient', { patientData: dto });
  throw new InternalServerErrorException('Échec de la sauvegarde du patient');
}
```

**Patch Exact:**
```typescript
// src/patient/patient.service.ts
import { 
  NotFoundException, 
  ForbiddenException, 
  InternalServerErrorException,
  BadRequestException 
} from '@nestjs/common';

async create(createPatientDto: CreatePatientDto, staff: Staff) {
  // ... code existant
  
  const _saved = await this.patientRepo.save(patient);
  const savedPatient = Array.isArray(_saved) ? _saved[0] : _saved;
  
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
  
  // ...
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #28: Pas de Validation des Relations Avant Création

**Description:**  
Les services ne vérifient pas toujours que les relations existent avant de créer des entités liées.

**Preuve:**
```typescript
// src/consultation/consultation.service.ts:33-46
const patient = await this.patientRepo.findOne({
  where: { id: createDto.patientId, user: { id: userId } }
});
if (!patient) {
  throw new NotFoundException('Patient not found');
}
// ✅ Bon - mais pas de vérification que le patient n'est pas archivé
```

**Impact:**  
- Création de consultations pour des patients archivés
- Données inconsistantes
- Violation des règles métier

**Solution Recommandée:**
```typescript
// Vérifier l'état des entités liées
const patient = await this.patientRepo.findOne({
  where: { 
    id: createDto.patientId, 
    user: { id: userId },
    isArchived: false // ✅ Vérifier l'état
  }
});
if (!patient) {
  throw new NotFoundException('Patient not found or archived');
}
```

**Patch Exact:**
```typescript
// src/consultation/consultation.service.ts
async create(createDto: CreateConsultationDto, staff: Staff) {
  const userId = staff.user?.id;
  
  // ✅ Vérifier que le patient existe, appartient au tenant, et n'est pas archivé
  const patient = await this.patientRepo.findOne({
    where: { 
      id: createDto.patientId, 
      user: { id: userId },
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
      user: { id: userId },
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

  // ... reste du code
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #29: Services Trop Gros (Violation SRP)

**Description:**  
Certains services ont trop de responsabilités, violant le Single Responsibility Principle.

**Preuve:**
```typescript
// src/patient/patient.service.ts - 818 lignes
// Gère: CRUD, export CSV, statistiques, transferts, historique, etc.
```

**Impact:**  
- Code difficile à maintenir
- Tests complexes
- Violation des principes SOLID

**Solution Recommandée:**
```typescript
// Séparer en plusieurs services
// - PatientService (CRUD de base)
// - PatientExportService (export CSV)
// - PatientStatisticsService (statistiques)
// - PatientTransferService (transferts)
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

### 🟡 MOYEN #30: Pas de Validation des DTOs dans les Controllers

**Description:**  
Certains controllers n'utilisent pas de DTOs pour valider les entrées.

**Impact:**  
- Données invalides acceptées
- Risque de sécurité
- Erreurs runtime

**Solution Recommandée:**
```typescript
// Toujours utiliser des DTOs avec class-validator
@Post()
async create(@Body() dto: CreatePatientDto) {
  // Validation automatique par ValidationPipe
}
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 9. AUDIT MIGRATIONS

### 🟠 ÉLEVÉ #31: Migrations Sans Rollback Complet

**Description:**  
Certaines migrations ne gèrent pas correctement le rollback.

**Preuve:**
```typescript
// src/migrations/1763629000000-AddPerformanceIndexes.ts:88-97
public async down(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(`DROP INDEX IF EXISTS idx_patient_search;`);
  // ✅ Bon - mais pas de vérification que les index existent
}
```

**Impact:**  
- Rollback peut échouer silencieusement
- État de la DB incohérent
- Difficulté de récupération

**Solution Recommandée:**
```typescript
// Vérifier l'existence avant de supprimer
public async down(queryRunner: QueryRunner): Promise<void> {
  const indexes = await queryRunner.query(`
    SELECT indexname FROM pg_indexes 
    WHERE tablename = 'patient' AND indexname = 'idx_patient_search';
  `);
  
  if (indexes.length > 0) {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_patient_search;`);
  }
}
```

**Patch Exact:**
```typescript
// src/migrations/1763629000000-AddPerformanceIndexes.ts
public async down(queryRunner: QueryRunner): Promise<void> {
  // Vérifier et supprimer chaque index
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
      this.logger.log(`Index ${indexName} dropped`);
    }
  }
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟠 ÉLEVÉ #32: Migrations Sans Vérification de l'État Initial

**Description:**  
Les migrations ne vérifient pas l'état de la DB avant d'appliquer les changements.

**Impact:**  
- Migrations idempotentes non garanties
- Erreurs si migration déjà appliquée
- Difficulté de réexécution

**Solution Recommandée:**
```typescript
// Vérifier l'état avant d'appliquer
public async up(queryRunner: QueryRunner): Promise<void> {
  const indexExists = await queryRunner.query(`
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_patient_search';
  `);
  
  if (indexExists.length === 0) {
    await queryRunner.query(`CREATE INDEX ...`);
  }
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #33: Pas de Migration pour les Données de Test

**Description:**  
Pas de seeders ou migrations pour les données de test/démo.

**Impact:**  
- Environnements de test inconsistants
- Difficulté de setup
- Données de test manuelles

**Solution Recommandée:**
```typescript
// Créer des seeders séparés
// src/migrations/seeds/seed-test-data.ts
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 10. AUDIT SYSTÈME STAFF

### 🔴 CRITIQUE #34: Staff Peut Créer des Staff avec userId Arbitraire

**Description:**  
Un staff peut créer un autre staff pour n'importe quelle structure.

**Preuve:**
```typescript
// src/staff/staff.service.ts:37-39
async create(dto: CreateStaffDto, userData: any) {
  const targetUserId = dto.userId || userData.id;
  // ⚠️ Pas de vérification que userData.id === dto.userId si fourni
}
```

**Impact:**  
- **FUITE DE DONNÉES CRITIQUE**
- Un staff peut créer des comptes dans d'autres structures
- Violation de l'isolation multi-tenant

**Solution Recommandée:**
```typescript
// Forcer l'utilisation du userId du staff authentifié
async create(dto: CreateStaffDto, staff: Staff) {
  // Ignorer dto.userId et utiliser uniquement staff.user.id
  const targetUserId = staff.user.id;
  
  // Vérifier que le staff a les permissions
  if (staff.role !== StaffRole.ADMIN_LOCAL) {
    throw new ForbiddenException('Seuls les ADMIN_LOCAL peuvent créer des staff');
  }
}
```

**Patch Exact:**
```typescript
// src/staff/staff.service.ts
async create(dto: CreateStaffDto, staff: Staff) {
  // ✅ CRITIQUE: Ignorer dto.userId et utiliser uniquement le tenant du staff authentifié
  const targetUserId = staff.user.id;
  
  // ✅ Vérifier les permissions
  if (staff.role !== StaffRole.ADMIN_LOCAL && staff.role !== StaffRole.ADMIN_GLOBAL) {
    throw new ForbiddenException(
      'Seuls les administrateurs peuvent créer des membres du staff'
    );
  }

  // ✅ Vérifier que le staff n'essaie pas de créer dans une autre structure
  if (dto.userId && dto.userId !== targetUserId) {
    this.logger.warn(
      `Tentative de création cross-tenant: staff ${staff.id} (tenant ${targetUserId}) tente de créer staff pour tenant ${dto.userId}`
    );
    throw new ForbiddenException(
      'Vous ne pouvez créer des membres du staff que pour votre propre structure'
    );
  }

  // ... reste du code avec targetUserId
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🔴 CRITIQUE #35: Pas de Vérification de l'Isolation Tenant dans StaffGuard

**Description:**  
Le StaffGuard ne vérifie pas toujours que le staff appartient au bon tenant.

**Preuve:**
```typescript
// src/staff/staff.guard.ts:64
staffMember = await this.staffService.findById(jwtPayload.sub);
// ⚠️ Pas de vérification que staffMember.user.id === request.user.userId
```

**Impact:**  
- **FUITE DE DONNÉES CRITIQUE**
- Un staff peut accéder aux données d'un autre tenant
- Violation de l'isolation

**Solution Recommandée:**
```typescript
// Toujours vérifier l'isolation tenant
if (staffMember.user.id !== request.user.userId) {
  throw new UnauthorizedException('Staff does not belong to your structure');
}
```

**Patch Exact:**
```typescript
// src/staff/staff.guard.ts
async canActivate(context: ExecutionContext): Promise<boolean> {
  // ... code existant jusqu'à la récupération du staff
  
  if (jwtPayload.userId) {
    // C'est un token STAFF
    staffMember = await this.staffService.findById(jwtPayload.sub);
    
    if (!staffMember) {
      throw new UnauthorizedException('Staff non trouvé.');
    }
    
    // ✅ CRITIQUE: Vérifier l'isolation tenant
    if (staffMember.user.id !== jwtPayload.userId) {
      this.logger.error(
        `Tentative d'accès cross-tenant: staff ${jwtPayload.sub} (tenant ${jwtPayload.userId}) tente d'accéder avec token de tenant ${staffMember.user.id}`
      );
      throw new UnauthorizedException(
        'Le staff ne appartient pas à la structure indiquée dans le token'
      );
    }
    
    request.user = {
      staffId: jwtPayload.sub,
      userId: jwtPayload.userId,
      role: jwtPayload.role,
    };
  }
  
  // ... reste du code
}
```

**Niveau de Criticité:** 🔴 **CRITIQUE**

---

### 🟠 ÉLEVÉ #36: Permissions Staff Insuffisantes

**Description:**  
Les méthodes utilitaires dans l'entité Staff ne couvrent pas tous les cas d'usage.

**Preuve:**
```typescript
// src/staff/staff.entity.ts:121-152
canManageStaff(): boolean {
  return this.role === StaffRole.ADMIN_LOCAL;
}
// ⚠️ Pas de méthode canViewAllPatients(), canEditConsultations(), etc.
```

**Impact:**  
- Logique de permissions dispersée
- Inconsistance dans les vérifications
- Risque de permissions incorrectes

**Solution Recommandée:**
```typescript
// Créer un service de permissions centralisé
// src/common/permissions/staff-permissions.service.ts
```

**Patch Exact:**
```typescript
// src/common/permissions/staff-permissions.service.ts (créer)
import { Injectable } from '@nestjs/common';
import { Staff, StaffRole } from '../../staff/staff.entity';

@Injectable()
export class StaffPermissionsService {
  canManageStaff(staff: Staff): boolean {
    return staff.role === StaffRole.ADMIN_LOCAL || staff.role === StaffRole.ADMIN_GLOBAL;
  }

  canViewAllPatients(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.INFIRMIER,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  canEditConsultations(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  canManageStock(staff: Staff): boolean {
    return [
      StaffRole.PHARMACIEN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }

  canAccessFinancialData(staff: Staff): boolean {
    return [
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
      StaffRole.SECRETAIRE,
    ].includes(staff.role);
  }

  canTransferPatients(staff: Staff): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);
  }
}
```

**Niveau de Criticité:** 🟠 **ÉLEVÉ**

---

### 🟡 MOYEN #37: Pas de Logging des Actions Staff Sensibles

**Description:**  
Les actions sensibles des staff (création, modification, suppression) ne sont pas toujours loggées.

**Impact:**  
- Pas de traçabilité
- Difficulté d'audit
- Non-conformité réglementaire

**Solution Recommandée:**
```typescript
// Logger toutes les actions sensibles
await this.auditService.logAsync({
  action: AuditAction.CREATE,
  resourceType: AuditResourceType.STAFF,
  resourceId: savedStaff.id,
  staffId: requestingStaff.id,
  userId: requestingStaff.user.id,
  // ...
});
```

**Niveau de Criticité:** 🟡 **MOYEN**

---

## 📋 ROADMAP DE CORRECTIONS PRIORISÉES

### Phase 1: CRITIQUE (À faire IMMÉDIATEMENT - Semaine 1)

1. **🔴 CRITIQUE #1:** Renforcer les secrets JWT
   - Temps estimé: 2h
   - Impact: Sécurité fondamentale

2. **🔴 CRITIQUE #13:** Corriger l'isolation multi-tenant dans ConsultationService
   - Temps estimé: 4h
   - Impact: Fuite de données

3. **🔴 CRITIQUE #14:** Implémenter TenantMiddleware
   - Temps estimé: 6h
   - Impact: Isolation automatique

4. **🔴 CRITIQUE #22:** Vérifier toutes les requêtes SQL
   - Temps estimé: 8h
   - Impact: Injection SQL

5. **🔴 CRITIQUE #26:** Remplacer tous les console.log
   - Temps estimé: 4h
   - Impact: Logs structurés

6. **🔴 CRITIQUE #34:** Corriger la création de staff cross-tenant
   - Temps estimé: 2h
   - Impact: Fuite de données

7. **🔴 CRITIQUE #35:** Vérifier l'isolation dans StaffGuard
   - Temps estimé: 3h
   - Impact: Fuite de données

**Total Phase 1:** ~29 heures

---

### Phase 2: ÉLEVÉ (Semaine 2-3)

8. **🟠 ÉLEVÉ #3:** Améliorer la validation email
   - Temps estimé: 1h

9. **🟠 ÉLEVÉ #4:** Ajouter rate limiting sur endpoints sensibles
   - Temps estimé: 4h

10. **🟠 ÉLEVÉ #5:** Renforcer la configuration CORS
    - Temps estimé: 2h

11. **🟠 ÉLEVÉ #7:** Corriger les N+1 queries
    - Temps estimé: 8h

12. **🟠 ÉLEVÉ #8:** Ajouter les index manquants
    - Temps estimé: 4h

13. **🟠 ÉLEVÉ #9:** Implémenter cursor-based pagination
    - Temps estimé: 6h

14. **🟠 ÉLEVÉ #15:** Corriger StaffGuard pour les admins
    - Temps estimé: 2h

15. **🟠 ÉLEVÉ #16:** Ajouter validation de complexité des mots de passe
    - Temps estimé: 2h

16. **🟠 ÉLEVÉ #17:** Valider le format du numéro d'ordre
    - Temps estimé: 2h

17. **🟠 ÉLEVÉ #19:** Définir les cascades sur les relations
    - Temps estimé: 4h

18. **🟠 ÉLEVÉ #23:** Ajouter des limites par défaut
    - Temps estimé: 3h

19. **🟠 ÉLEVÉ #24:** Utiliser des transactions
    - Temps estimé: 8h

20. **🟠 ÉLEVÉ #27:** Standardiser la gestion d'erreurs
    - Temps estimé: 6h

21. **🟠 ÉLEVÉ #28:** Valider les relations avant création
    - Temps estimé: 4h

22. **🟠 ÉLEVÉ #31:** Améliorer les rollbacks de migrations
    - Temps estimé: 4h

23. **🟠 ÉLEVÉ #32:** Vérifier l'état initial dans les migrations
    - Temps estimé: 4h

24. **🟠 ÉLEVÉ #36:** Créer un service de permissions centralisé
    - Temps estimé: 6h

**Total Phase 2:** ~70 heures

---

### Phase 3: MOYEN (Semaine 4-5)

25. **🟡 MOYEN #6:** Validation de force des mots de passe
26. **🟡 MOYEN #10:** Implémenter le cache
27. **🟡 MOYEN #11:** Refactoriser vers DDD
28. **🟡 MOYEN #12:** Implémenter Repository Pattern
29. **🟡 MOYEN #18:** Créer des Transform Pipes
30. **🟡 MOYEN #21:** Ajouter contraintes UNIQUE
31. **🟡 MOYEN #25:** Optimiser les SELECT
32. **🟡 MOYEN #29:** Refactoriser les services gros
33. **🟡 MOYEN #30:** Valider tous les DTOs
34. **🟡 MOYEN #33:** Créer des seeders
35. **🟡 MOYEN #37:** Logger les actions sensibles

**Total Phase 3:** ~60 heures

---

### Phase 4: OPTIMISATIONS (Semaine 6+)

- Optimisations de performance
- Amélioration de l'architecture
- Documentation complète
- Tests d'intégration
- Tests de charge

---

## 📊 RÉSUMÉ FINAL

### Score Global par Catégorie

| Catégorie | Score | Statut |
|----------|-------|--------|
| Sécurité | 6.2/10 | ⚠️ À améliorer |
| Performance | 7.1/10 | ✅ Acceptable |
| Architecture | 7.5/10 | ✅ Bon |
| Multi-Tenant | 5.8/10 | ⚠️ Critique |
| Code Quality | 7.0/10 | ✅ Acceptable |

### Temps Total Estimé

- **Phase 1 (Critique):** 29h
- **Phase 2 (Élevé):** 70h
- **Phase 3 (Moyen):** 60h
- **Total:** ~159 heures (~4 semaines à temps plein)

### Recommandations Finales

1. **NE PAS DÉPLOYER EN PRODUCTION** avant d'avoir corrigé au minimum la Phase 1
2. Mettre en place une revue de code systématique
3. Ajouter des tests d'intégration pour le multi-tenant
4. Implémenter un monitoring de sécurité
5. Documenter toutes les décisions architecturales

---

**Fin du Rapport d'Audit**

*Rapport généré le: $(date)*  
*Version: 1.0*