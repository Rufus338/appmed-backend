# 💻 EXEMPLES DE CODE: Implémentation Complète

## 1. Frontend: Décoder JWT et Utiliser membershipId

### React Example

```typescript
// hooks/useAuth.ts
import { useEffect, useState } from 'react';
import jwt_decode from 'jwt-decode';

interface DecodedToken {
  sub: string; // Identity UUID
  type: 'staff' | 'user';
  membershipId?: string; // UUID du membership
  structureId?: string; // UUID de la structure
  departmentId?: string;
  roles: string[];
  iat: number;
  exp: number;
}

export function useAuth() {
  const [user, setUser] = useState<DecodedToken | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('access_token');

    if (!token) {
      setIsLoading(false);
      return;
    }

    try {
      const decoded = jwt_decode<DecodedToken>(token);

      // Vérifier expiration
      if (decoded.exp * 1000 < Date.now()) {
        // Token expiré, nettoyer
        localStorage.removeItem('access_token');
        setUser(null);
      } else {
        setUser(decoded);
      }
    } catch (error) {
      console.error('Token invalide:', error);
      localStorage.removeItem('access_token');
      setUser(null);
    }

    setIsLoading(false);
  }, []);

  return { user, isLoading };
}
```

### React Component: Form Consultation

```typescript
// components/ConsultationForm.tsx
import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import api from '../api/client';

interface ConsultationFormData {
  patientId: number;
  medecinMembershipId: string;
  motifEtPlaintes: string;
  histoireMaladie?: string;
  antecedents?: string;
}

export const ConsultationForm: React.FC = () => {
  const { user } = useAuth();
  const [patients, setPatients] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<number | null>(null);
  const [formData, setFormData] = useState<Partial<ConsultationFormData>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ✅ Vérifier que membershipId est présent
  if (!user?.membershipId) {
    return (
      <div className="error">
        ❌ membershipId manquant. Veuillez réinitialiser votre session.
        <button onClick={() => window.location.href = '/login'}>
          Reconnexion
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedPatient) {
      setError('Sélectionnez un patient');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Préparer DTO
      const dto: ConsultationFormData = {
        patientId: selectedPatient,
        medecinMembershipId: user.membershipId!, // ✅ UUID du JWT
        motifEtPlaintes: formData.motifEtPlaintes || '',
        histoireMaladie: formData.histoireMaladie,
        antecedents: formData.antecedents,
      };

      // Envoyer
      const response = await api.post('/consultation/create', dto);

      setFormData({});
      setSelectedPatient(null);
      alert(`Consultation créée: ${response.data.id}`);
      // Redirection
      window.location.href = `/consultation/${response.data.id}`;

    } catch (err: any) {
      const message = err.response?.data?.message || err.message;
      setError(`Erreur: ${message}`);
      console.error('Erreur création consultation:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="consultation-form">
      <h2>Nouvelle Consultation</h2>

      {/* Patient Selection */}
      <div className="form-group">
        <label>Patient *</label>
        <select
          value={selectedPatient || ''}
          onChange={(e) => setSelectedPatient(Number(e.target.value))}
          required
        >
          <option value="">Sélectionner un patient...</option>
          {patients.map(patient => (
            <option key={patient.id} value={patient.id}>
              {patient.nom} {patient.prenom} - ID: {patient.id}
            </option>
          ))}
        </select>
      </div>

      {/* Medecin (Read-only, from JWT) */}
      <div className="form-group">
        <label>Médecin (Auto-rempli)</label>
        <input
          type="text"
          value={`${user.sub.substring(0, 8)}... (${user.roles.join(', ')})`}
          disabled
        />
        <small>membershipId: {user.membershipId?.substring(0, 12)}...</small>
      </div>

      {/* Motif */}
      <div className="form-group">
        <label>Motif et Plaintes</label>
        <textarea
          value={formData.motifEtPlaintes || ''}
          onChange={(e) => setFormData({
            ...formData,
            motifEtPlaintes: e.target.value,
          })}
        />
      </div>

      {/* Histoire Maladie */}
      <div className="form-group">
        <label>Histoire de la Maladie</label>
        <textarea
          value={formData.histoireMaladie || ''}
          onChange={(e) => setFormData({
            ...formData,
            histoireMaladie: e.target.value,
          })}
        />
      </div>

      {/* Antécédents */}
      <div className="form-group">
        <label>Antécédents</label>
        <textarea
          value={formData.antecedents || ''}
          onChange={(e) => setFormData({
            ...formData,
            antecedents: e.target.value,
          })}
        />
      </div>

      {error && <div className="error">{error}</div>}

      <button type="submit" disabled={loading}>
        {loading ? 'Création en cours...' : 'Créer Consultation'}
      </button>
    </form>
  );
};
```

### API Client Setup

```typescript
// api/client.ts
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Ajouter JWT automatiquement
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Refresh token si expiré
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refresh_token');
        const response = await axios.post('/api/auth/refresh', {
          refreshToken,
        });

        localStorage.setItem('access_token', response.data.accessToken);
        originalRequest.headers.Authorization = `Bearer ${response.data.accessToken}`;

        return api(originalRequest);
      } catch (refreshError) {
        // Refresh échoué, redirection login
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export default api;
```

---

## 2. Backend: Service Consultation (NestJS)

### DTO (Input)

```typescript
// src/consultation/dto/create-consultation.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsInt, IsString, IsOptional } from 'class-validator';

export class CreateConsultationDto {
  @ApiProperty({
    example: 42,
    description: 'ID numérique du patient',
  })
  @IsNotEmpty()
  @IsInt()
  patientId!: number;

  @ApiProperty({
    example: '660e8400-e29b-41d4-a716-446655440001',
    description: 'UUID du membership du médecin',
  })
  @IsNotEmpty()
  @IsString()
  medecinMembershipId!: string;

  @ApiProperty({ example: 'Fièvre persistante', required: false })
  @IsOptional()
  @IsString()
  motifEtPlaintes?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  histoireMaladie?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  antecedents?: string;
}
```

### Service

```typescript
// src/consultation/consultation.service.ts
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Consultation } from './consultation.entity';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Injectable()
export class ConsultationService {
  constructor(
    @InjectRepository(Consultation)
    private consultationRepository: Repository<Consultation>,
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
    @InjectRepository(StaffMembership)
    private membershipRepository: Repository<StaffMembership>,
  ) {}

  async create(
    dto: CreateConsultationDto,
    user: any, // JWT payload
  ): Promise<Consultation> {
    // 1. Valider patient existe
    const patient = await this.patientRepository.findOne({
      where: { id: dto.patientId },
    });

    if (!patient) {
      throw new NotFoundException(`Patient ${dto.patientId} non trouvé`);
    }

    // 2. ✅ Valider membershipId fourni
    if (!dto.medecinMembershipId) {
      throw new BadRequestException('medecinMembershipId obligatoire');
    }

    const membership = await this.membershipRepository.findOne({
      where: { id: dto.medecinMembershipId },
      relations: ['roles', 'identity'],
    });

    if (!membership) {
      throw new NotFoundException(
        `Membership ${dto.medecinMembershipId} non trouvé`,
      );
    }

    // 3. ✅ Vérifier permissions: Le médecin peut créer consultation
    // - Soit c'est lui-même (user.membershipId === dto.medecinMembershipId)
    // - Soit il a permission de créer consultation pour autre médecin
    const canCreate =
      user.membershipId === dto.medecinMembershipId ||
      user.roles.includes('MEDECIN_CHEF_SERVICE');

    if (!canCreate) {
      throw new BadRequestException(
        'Vous ne pouvez pas créer consultation pour ce médecin',
      );
    }

    // 4. Créer consultation
    const consultation = new Consultation();
    consultation.patientId = dto.patientId;
    consultation.medecinMembershipId = dto.medecinMembershipId; // ✅ UUID
    consultation.motifEtPlaintes = dto.motifEtPlaintes;
    consultation.histoireMaladie = dto.histoireMaladie;
    consultation.antecedents = dto.antecedents;
    consultation.createdAt = new Date();
    consultation.createdByMembershipId = user.membershipId; // ✅ Audit
    consultation.updatedAt = new Date();

    // 5. Sauvegarder
    return this.consultationRepository.save(consultation);
  }
}
```

### Controller

```typescript
// src/consultation/consultation.controller.ts
import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ConsultationService } from './consultation.service';
import { CreateConsultationDto } from './dto/create-consultation.dto';

@ApiTags('Consultation')
@Controller('consultation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class ConsultationController {
  constructor(private readonly consultationService: ConsultationService) {}

  @Post('create')
  @ApiOperation({
    summary: 'Créer une consultation',
    description: 'Crée une nouvelle consultation pour un patient',
  })
  async create(@Body() dto: CreateConsultationDto, @Req() req: any) {
    return this.consultationService.create(dto, req.user);
  }
}
```

### Entity

```typescript
// src/consultation/consultation.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';

@Entity('consultations')
export class Consultation {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ type: 'int' })
  patientId!: number;

  @ManyToOne(() => Patient, { nullable: false })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  // ✅ Médecin qui a effectué la consultation (UUID)
  @Column({ type: 'uuid', name: 'medecinMembershipId', nullable: false })
  medecinMembershipId!: string;

  @Column({ type: 'text', nullable: true })
  motifEtPlaintes?: string;

  @Column({ type: 'text', nullable: true })
  histoireMaladie?: string;

  @Column({ type: 'text', nullable: true })
  antecedents?: string;

  // Audit trail
  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt!: Date;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt!: Date;
}
```

---

## 3. Backend: Service Hospitalization Followup

### DTO

```typescript
// src/hospitalization/dto/create-followup.dto.ts
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsInt,
  IsString,
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsDate,
  IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FollowUpType } from '../hospitalization-followup.entity';

export class CreateFollowUpDto {
  @ApiProperty({ example: 1 })
  @IsNotEmpty()
  @IsInt()
  hospitalizationId!: number;

  @ApiPropertyOptional({ example: '2024-02-01T10:30:00Z' })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  dateTime?: Date;

  @ApiPropertyOptional({ enum: FollowUpType })
  @IsOptional()
  @IsEnum(FollowUpType)
  type?: FollowUpType;

  @ApiProperty({ example: 'Patient stable, observation continue' })
  @IsNotEmpty()
  @IsString()
  notes!: string;

  @ApiPropertyOptional({ example: 37.2, minimum: 34, maximum: 43 })
  @IsOptional()
  @IsNumber()
  @Min(34)
  @Max(43)
  temperature?: number;

  @ApiPropertyOptional({ example: '120/80' })
  @IsOptional()
  @IsString()
  bloodPressure?: string;

  @ApiPropertyOptional({ minimum: 30, maximum: 220 })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(220)
  heartRate?: number;

  @ApiPropertyOptional({ minimum: 8, maximum: 40 })
  @IsOptional()
  @IsInt()
  @Min(8)
  @Max(40)
  respiratoryRate?: number;

  @ApiPropertyOptional({ minimum: 70, maximum: 100 })
  @IsOptional()
  @IsNumber()
  @Min(70)
  @Max(100)
  oxygenSaturation?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  medicationAdministered?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  careProvided?: string;

  // ⚠️ OPTIONNEL: staffMembershipId peut être fourni explicitement
  @ApiPropertyOptional({
    description:
      'UUID du membership qui crée le suivi. Si absent, utilisé depuis JWT',
  })
  @IsOptional()
  @IsString()
  staffMembershipId?: string;
}
```

### Service

```typescript
// src/hospitalization/hospitalization.service.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HospitalizationFollowUp } from './hospitalization-followup.entity';
import { Hospitalization } from './hospitalization.entity';
import { CreateFollowUpDto } from './dto/create-followup.dto';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Injectable()
export class HospitalizationService {
  constructor(
    @InjectRepository(HospitalizationFollowUp)
    private followupRepository: Repository<HospitalizationFollowUp>,
    @InjectRepository(Hospitalization)
    private hospitalizationRepository: Repository<Hospitalization>,
    @InjectRepository(StaffMembership)
    private membershipRepository: Repository<StaffMembership>,
  ) {}

  async createFollowup(
    dto: CreateFollowUpDto,
    user: any, // JWT payload
  ): Promise<HospitalizationFollowUp> {
    // 1. Valider hospitalization existe
    const hospitalization = await this.hospitalizationRepository.findOne({
      where: { id: dto.hospitalizationId },
    });

    if (!hospitalization) {
      throw new NotFoundException(
        `Hospitalization ${dto.hospitalizationId} non trouvée`,
      );
    }

    // 2. Déterminer staffMembershipId
    // Priorité: DTO > JWT > Error
    let staffMembershipId = dto.staffMembershipId;

    if (!staffMembershipId) {
      // ✅ Récupérer du JWT
      staffMembershipId = user.membershipId;
    }

    if (!staffMembershipId) {
      throw new BadRequestException(
        'staffMembershipId obligatoire (non fourni et absent du JWT)',
      );
    }

    // 3. Valider le membership
    const membership = await this.membershipRepository.findOne({
      where: { id: staffMembershipId },
    });

    if (!membership) {
      throw new NotFoundException(`Membership ${staffMembershipId} non trouvé`);
    }

    // 4. Créer followup
    const followup = new HospitalizationFollowUp();
    followup.hospitalizationId = dto.hospitalizationId;
    followup.staffMembershipId = staffMembershipId; // ✅ UUID (du DTO ou JWT)
    followup.dateTime = dto.dateTime || new Date();
    followup.type = dto.type;
    followup.notes = dto.notes;
    followup.temperature = dto.temperature;
    followup.bloodPressure = dto.bloodPressure;
    followup.heartRate = dto.heartRate;
    followup.respiratoryRate = dto.respiratoryRate;
    followup.oxygenSaturation = dto.oxygenSaturation;
    followup.medicationAdministered = dto.medicationAdministered;
    followup.careProvided = dto.careProvided;

    // ✅ Audit trail: Qui a créé ce suivi
    followup.createdByMembershipId = user.membershipId;
    followup.createdAt = new Date();

    // 5. Sauvegarder
    return this.followupRepository.save(followup);
  }
}
```

### Controller

```typescript
// src/hospitalization/hospitalization.controller.ts
import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { HospitalizationService } from './hospitalization.service';
import { CreateFollowUpDto } from './dto/create-followup.dto';

@ApiTags('Hospitalization')
@Controller('hospitalization')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class HospitalizationController {
  constructor(
    private readonly hospitalizationService: HospitalizationService,
  ) {}

  @Post('followup/create')
  async createFollowup(@Body() dto: CreateFollowUpDto, @Req() req: any) {
    return this.hospitalizationService.createFollowup(dto, req.user);
  }
}
```

---

## 4. Tests: Jest Test Cases

```typescript
// src/consultation/consultation.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConsultationService } from './consultation.service';
import { Consultation } from './consultation.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('ConsultationService', () => {
  let service: ConsultationService;
  let consultationRepo: any;
  let patientRepo: any;
  let membershipRepo: any;

  beforeEach(async () => {
    // Mock repositories
    const mockRepositories = {
      [getRepositoryToken(Consultation)]: {
        save: jest.fn(),
      },
      [getRepositoryToken(Patient)]: {
        findOne: jest.fn(),
      },
      [getRepositoryToken(StaffMembership)]: {
        findOne: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsultationService,
        ...Object.entries(mockRepositories).map(([token, mock]) => ({
          provide: token,
          useValue: mock,
        })),
      ],
    }).compile();

    service = module.get<ConsultationService>(ConsultationService);
    consultationRepo = module.get(getRepositoryToken(Consultation));
    patientRepo = module.get(getRepositoryToken(Patient));
    membershipRepo = module.get(getRepositoryToken(StaffMembership));
  });

  describe('create', () => {
    const mockUser = {
      membershipId: '660e8400-e29b-41d4-a716-446655440001',
      roles: ['MEDECIN'],
    };

    const mockPatient = {
      id: 42,
      nom: 'Dupont',
      prenom: 'Jean',
    };

    const mockMembership = {
      id: '660e8400-e29b-41d4-a716-446655440001',
      roles: [],
    };

    const createDto = {
      patientId: 42,
      medecinMembershipId: '660e8400-e29b-41d4-a716-446655440001',
      motifEtPlaintes: 'Fièvre',
    };

    it('should create consultation successfully', async () => {
      patientRepo.findOne.mockResolvedValue(mockPatient);
      membershipRepo.findOne.mockResolvedValue(mockMembership);
      consultationRepo.save.mockResolvedValue({
        id: 1,
        ...createDto,
      });

      const result = await service.create(createDto, mockUser);

      expect(result.id).toBe(1);
      expect(result.medecinMembershipId).toBe(
        '660e8400-e29b-41d4-a716-446655440001',
      );
      expect(consultationRepo.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if patient not found', async () => {
      patientRepo.findOne.mockResolvedValue(null);

      await expect(service.create(createDto, mockUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException if medecinMembershipId missing', async () => {
      const invalidDto = { ...createDto, medecinMembershipId: null };

      await expect(service.create(invalidDto, mockUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException if membership not found', async () => {
      patientRepo.findOne.mockResolvedValue(mockPatient);
      membershipRepo.findOne.mockResolvedValue(null);

      await expect(service.create(createDto, mockUser)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException if user lacks permission', async () => {
      const unauthorizedUser = {
        membershipId: '770e8400-e29b-41d4-a716-446655440003',
        roles: ['INFIRMIER'],
      };

      patientRepo.findOne.mockResolvedValue(mockPatient);
      membershipRepo.findOne.mockResolvedValue(mockMembership);

      await expect(service.create(createDto, unauthorizedUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should save createdByMembershipId in audit trail', async () => {
      patientRepo.findOne.mockResolvedValue(mockPatient);
      membershipRepo.findOne.mockResolvedValue(mockMembership);

      const saveCapture = jest.fn().mockResolvedValue({ id: 1 });
      consultationRepo.save = saveCapture;

      await service.create(createDto, mockUser);

      const savedConsultation = saveCapture.mock.calls[0][0];
      expect(savedConsultation.createdByMembershipId).toBe(
        mockUser.membershipId,
      );
    });
  });

  describe('createFollowup', () => {
    const mockUser = {
      membershipId: '660e8400-e29b-41d4-a716-446655440001',
      roles: ['INFIRMIER'],
    };

    const createFollowupDto = {
      hospitalizationId: 1,
      notes: 'Patient stable',
      temperature: 37.2,
    };

    it('should create followup with staffMembershipId from JWT if not provided', async () => {
      // Implementation would be in HospitalizationService tests
      // but pattern is similar to ConsultationService
    });

    it('should use provided staffMembershipId if given', async () => {
      const dtoWithMembership = {
        ...createFollowupDto,
        staffMembershipId: '880e8400-e29b-41d4-a716-446655440004',
      };
      // Implementation...
    });
  });
});
```
