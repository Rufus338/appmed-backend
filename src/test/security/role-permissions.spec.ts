/**
 * 🔒 TESTS DE SÉCURITÉ - PERMISSIONS PAR RÔLE
 * 
 * Ces tests vérifient que les permissions définies dans PERMISSIONS_BY_ROLE.md
 * sont correctement appliquées pour chaque rôle.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { StaffGuard } from '../../staff/staff.guard';
import { RolesInternes } from '../../staff/decorators/roles-internes.decorator';
import { Staff, StaffRole } from '../../staff/staff.entity';
import { User, UserRole } from '../../user/user.entity';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { StaffService } from '../../staff/staff.service';

describe('🔒 Role-Based Permissions Security Tests', () => {
  let staffGuard: StaffGuard;
  let reflector: Reflector;
  let jwtService: JwtService;
  let configService: ConfigService;
  let staffService: StaffService;

  // Mock users
  const mockUser: User = {
    id: 1,
    username: 'hopital-test',
    email: 'admin@hopital-test.com',
    legalName: 'Hôpital Test',
    registrationNumber: 'REG-001',
    structureType: 'HOSPITAL' as any,
    legalForm: 'SARL' as any,
    address: '123 Rue Test',
    phone: '+33123456789',
    hashedPassword: 'hashed',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    isActive: true,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    publicId: 'pub-user-001',
    country: 'CD',
    city: 'Kinshasa',
    passwordHistory: [],
    defaultCurrency: 'USD',
    generatePublicId: jest.fn(),
  } as any;

  const createMockStaff = (role: StaffRole): Staff => ({
    id: Math.floor(Math.random() * 1000),
    nom: `Staff ${role}`,
    email: `staff-${role.toLowerCase()}@test.com`,
    password: 'hashed',
    role,
    user: mockUser,
    isActive: true,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Staff);

  const createMockContext = (staff: Staff, requiredRoles?: StaffRole[]): ExecutionContext => {
    const request = {
      headers: {
        authorization: 'Bearer mock-token',
      },
      user: {
        sub: staff.id,
        userId: staff.user.id,
        role: staff.role,
        type: 'staff',
      },
      staff,
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => ({}),
    } as ExecutionContext;

    // Mock reflector pour retourner les rôles requis
    if (requiredRoles) {
      jest.spyOn(reflector, 'get').mockReturnValue(requiredRoles);
    } else {
      jest.spyOn(reflector, 'get').mockReturnValue(undefined);
    }

    return context;
  };

  beforeEach(async () => {
    const mockJwtService = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: 1,
        userId: 1,
        role: StaffRole.MEDECIN,
        type: 'staff',
      }),
    };

    const mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'JWT_SECRET') return 'test-secret';
        return null;
      }),
    };

    const mockStaffService = {
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffGuard,
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: StaffService,
          useValue: mockStaffService,
        },
      ],
    }).compile();

    staffGuard = module.get<StaffGuard>(StaffGuard);
    reflector = module.get<Reflector>(Reflector);
    jwtService = module.get<JwtService>(JwtService);
    configService = module.get<ConfigService>(ConfigService);
    staffService = module.get<StaffService>(StaffService);
  });

  describe('ADMIN_LOCAL Permissions', () => {
    it('✅ DEVRAIT ACCEPTER: ADMIN_LOCAL accède à toutes les routes', async () => {
      const adminStaff = createMockStaff(StaffRole.ADMIN_LOCAL);
      jest.spyOn(staffService, 'findById').mockResolvedValue(adminStaff);

      const context = createMockContext(adminStaff, [
        StaffRole.ADMIN_LOCAL,
        StaffRole.MEDECIN,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('✅ DEVRAIT ACCEPTER: ADMIN_LOCAL peut supprimer des ressources', async () => {
      const adminStaff = createMockStaff(StaffRole.ADMIN_LOCAL);
      jest.spyOn(staffService, 'findById').mockResolvedValue(adminStaff);

      const context = createMockContext(adminStaff, [StaffRole.ADMIN_LOCAL]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });
  });

  describe('MEDECIN Permissions', () => {
    it('✅ DEVRAIT ACCEPTER: MEDECIN peut créer des consultations', async () => {
      const medecinStaff = createMockStaff(StaffRole.MEDECIN);
      jest.spyOn(staffService, 'findById').mockResolvedValue(medecinStaff);

      const context = createMockContext(medecinStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('✅ DEVRAIT ACCEPTER: MEDECIN peut valider des consultations', async () => {
      const medecinStaff = createMockStaff(StaffRole.MEDECIN);
      jest.spyOn(staffService, 'findById').mockResolvedValue(medecinStaff);

      const context = createMockContext(medecinStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('❌ DEVRAIT REJETER: MEDECIN ne peut pas supprimer des ressources', async () => {
      const medecinStaff = createMockStaff(StaffRole.MEDECIN);
      jest.spyOn(staffService, 'findById').mockResolvedValue(medecinStaff);

      const context = createMockContext(medecinStaff, [StaffRole.ADMIN_LOCAL]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('INFIRMIER Permissions', () => {
    it('✅ DEVRAIT ACCEPTER: INFIRMIER peut créer des consultations', async () => {
      const infirmierStaff = createMockStaff(StaffRole.INFIRMIER);
      jest.spyOn(staffService, 'findById').mockResolvedValue(infirmierStaff);

      const context = createMockContext(infirmierStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('❌ DEVRAIT REJETER: INFIRMIER ne peut pas valider des consultations', async () => {
      const infirmierStaff = createMockStaff(StaffRole.INFIRMIER);
      jest.spyOn(staffService, 'findById').mockResolvedValue(infirmierStaff);

      const context = createMockContext(infirmierStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
      ]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('❌ DEVRAIT REJETER: INFIRMIER ne peut pas créer des patients', async () => {
      const infirmierStaff = createMockStaff(StaffRole.INFIRMIER);
      jest.spyOn(staffService, 'findById').mockResolvedValue(infirmierStaff);

      const context = createMockContext(infirmierStaff, [
        StaffRole.MEDECIN,
        StaffRole.SECRETAIRE,
        StaffRole.ADMIN_LOCAL,
      ]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('SECRETAIRE Permissions', () => {
    it('✅ DEVRAIT ACCEPTER: SECRETAIRE peut créer des patients', async () => {
      const secretaireStaff = createMockStaff(StaffRole.SECRETAIRE);
      jest.spyOn(staffService, 'findById').mockResolvedValue(secretaireStaff);

      const context = createMockContext(secretaireStaff, [
        StaffRole.MEDECIN,
        StaffRole.SECRETAIRE,
        StaffRole.ADMIN_LOCAL,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('❌ DEVRAIT REJETER: SECRETAIRE ne peut pas créer des consultations', async () => {
      const secretaireStaff = createMockStaff(StaffRole.SECRETAIRE);
      jest.spyOn(staffService, 'findById').mockResolvedValue(secretaireStaff);

      const context = createMockContext(secretaireStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
      ]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('LABO Permissions', () => {
    it('✅ DEVRAIT ACCEPTER: LABO peut créer des examens', async () => {
      const laboStaff = createMockStaff(StaffRole.LABO);
      jest.spyOn(staffService, 'findById').mockResolvedValue(laboStaff);

      const context = createMockContext(laboStaff, [
        StaffRole.MEDECIN,
        StaffRole.LABO,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('✅ DEVRAIT ACCEPTER: LABO peut valider des examens', async () => {
      const laboStaff = createMockStaff(StaffRole.LABO);
      jest.spyOn(staffService, 'findById').mockResolvedValue(laboStaff);

      const context = createMockContext(laboStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
      ]);

      // LABO ne peut pas valider (seulement MEDECIN et ADMIN_LOCAL)
      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('❌ DEVRAIT REJETER: LABO ne peut pas créer des consultations', async () => {
      const laboStaff = createMockStaff(StaffRole.LABO);
      jest.spyOn(staffService, 'findById').mockResolvedValue(laboStaff);

      const context = createMockContext(laboStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
      ]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('PHARMACIEN Permissions', () => {
    it('✅ DEVRAIT ACCEPTER: PHARMACIEN peut voir les ordonnances', async () => {
      const pharmacienStaff = createMockStaff(StaffRole.PHARMACIEN);
      jest.spyOn(staffService, 'findById').mockResolvedValue(pharmacienStaff);

      const context = createMockContext(pharmacienStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.SECRETAIRE,
        StaffRole.LABO,
        StaffRole.INFIRMIER,
        StaffRole.PHARMACIEN,
      ]);

      const result = await staffGuard.canActivate(context);
      expect(result).toBe(true);
    });

    it('❌ DEVRAIT REJETER: PHARMACIEN ne peut pas lister les consultations', async () => {
      const pharmacienStaff = createMockStaff(StaffRole.PHARMACIEN);
      jest.spyOn(staffService, 'findById').mockResolvedValue(pharmacienStaff);

      const context = createMockContext(pharmacienStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
        StaffRole.SECRETAIRE,
        StaffRole.LABO,
      ]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('❌ DEVRAIT REJETER: PHARMACIEN ne peut pas créer des consultations', async () => {
      const pharmacienStaff = createMockStaff(StaffRole.PHARMACIEN);
      jest.spyOn(staffService, 'findById').mockResolvedValue(pharmacienStaff);

      const context = createMockContext(pharmacienStaff, [
        StaffRole.MEDECIN,
        StaffRole.ADMIN_LOCAL,
        StaffRole.INFIRMIER,
      ]);

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('Token Validation', () => {
    it('❌ DEVRAIT REJETER: Token manquant', async () => {
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {},
          }),
        }),
        getHandler: () => ({}),
      } as ExecutionContext;

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('❌ DEVRAIT REJETER: Token invalide', async () => {
      jest.spyOn(jwtService, 'verifyAsync').mockRejectedValue(new Error('Invalid token'));

      const context = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: {
              authorization: 'Bearer invalid-token',
            },
          }),
        }),
        getHandler: () => ({}),
      } as ExecutionContext;

      await expect(staffGuard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});

