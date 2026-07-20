import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';

import { EnhancedAuthService } from '../auth.service.enhanced';
import { UserService } from '../../user/user.service';
import { StaffService } from '../../staff/staff.service';
import { HashService } from '../../security/hash.service';
import { Staff, StaffRole } from '../../staff/staff.entity';
import { User, UserRole, ApprovalStatus } from '../../user/user.entity';
import { LoginDto } from '../dto/login.dto';
import { UnauthorizedException } from '@nestjs/common';

describe("🔄 Authentification Unifiée - Tests d'Intégration", () => {
  let enhancedAuthService: EnhancedAuthService;
  let userService: UserService;
  let staffService: StaffService;
  let jwtService: JwtService;
  let hashService: HashService;

  // Données de test
  const mockUser: User = {
    id: 100,
    username: 'hopital-central',
    email: 'admin@hopital-central.com',
    name: 'Hôpital Central',
    hashedPassword: '$2b$10$admin123.hashed',
    role: UserRole.USER,
    isActive: true,
    isDeleted: false,
    emailVerified: true,
    approvalStatus: ApprovalStatus.APPROVED,
    isTwoFactorEnabled: false,
  } as User;

  const mockStaff: Staff = {
    id: 1,
    nom: 'Dr. Marie Dubois',
    email: 'marie.dubois@hopital-central.com',
    password: '$2b$10$staff123.hashed',
    role: StaffRole.MEDECIN,
    user: mockUser,
    isActive: true, // ✅ Fix: Ajouter isActive pour les tests
    isDeleted: false, // ✅ Fix: Ajouter isDeleted pour les tests
  } as Staff;

  const mockStaffAdmin: Staff = {
    id: 2,
    nom: 'Admin Local',
    email: 'admin.local@hopital-central.com',
    password: '$2b$10$admin123.hashed',
    role: StaffRole.ADMIN_LOCAL,
    user: mockUser,
    isActive: true, // ✅ Fix: Ajouter isActive pour les tests
    isDeleted: false, // ✅ Fix: Ajouter isDeleted pour les tests
  } as Staff;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EnhancedAuthService,
        {
          provide: UserService,
          useValue: {
            findByEmail: jest.fn(),
          },
        },
        {
          provide: StaffService,
          useValue: {
            findByEmail: jest.fn(),
            findByUserId: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockImplementation((payload) => {
              return `jwt.token.${payload.type}.${payload.sub}`;
            }),
            decode: jest.fn(),
          },
        },
        {
          provide: HashService,
          useValue: {
            compare: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              switch (key) {
                case 'JWT_EXPIRES_IN':
                  return '8h';
                default:
                  return null;
              }
            }),
          },
        },
      ],
    }).compile();

    enhancedAuthService = module.get<EnhancedAuthService>(EnhancedAuthService);
    userService = module.get<UserService>(UserService);
    staffService = module.get<StaffService>(StaffService);
    jwtService = module.get<JwtService>(JwtService);
    hashService = module.get<HashService>(HashService);
  });

  describe('🔍 Détection Automatique du Type de Compte', () => {
    it('should detect and login as STAFF when email exists in staff table', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'marie.dubois@hopital-central.com',
        password: 'staff123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(mockStaff);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Act
      const result = await enhancedAuthService.unifiedLogin(loginDto);

      // Assert
      expect(result.user_type).toBe('staff');
      expect(result.staff).toBeDefined();
      expect(result.staff!.id).toBe(mockStaff.id);
      expect(result.staff!.nom).toBe(mockStaff.nom);
      expect(result.staff!.role).toBe(mockStaff.role);
      expect(result.staff!.structure.id).toBe(mockUser.id);
      expect(result.access_token).toContain('staff');

      // Vérifier que la recherche staff a été faite en premier
      expect(staffService.findByEmail).toHaveBeenCalledWith(loginDto.email);
      expect(userService.findByEmail).not.toHaveBeenCalled();
    });

    it('should detect and login as USER when email not in staff but exists in users', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'admin@hopital-central.com',
        password: 'admin123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(userService, 'findByEmail').mockResolvedValue(mockUser);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Act
      const result = await enhancedAuthService.unifiedLogin(loginDto);

      // Assert
      expect(result.user_type).toBe('user');
      expect(result.user).toBeDefined();
      expect(result.user!.id).toBe(mockUser.id);
      expect(result.user!.email).toBe(mockUser.email);
      expect(result.user!.role).toBe(mockUser.role);
      expect(result.access_token).toContain('user');

      // Vérifier l'ordre de recherche
      expect(staffService.findByEmail).toHaveBeenCalledWith(loginDto.email);
      expect(userService.findByEmail).toHaveBeenCalledWith(loginDto.email);
    });

    it('should throw UnauthorizedException when email not found anywhere', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'inexistant@example.com',
        password: 'password123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(userService, 'findByEmail').mockResolvedValue(null);

      // Act & Assert
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        'Identifiants invalides',
      );
    });
  });

  describe('🔐 Validation des Mots de Passe', () => {
    it('should reject staff login with wrong password', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'marie.dubois@hopital-central.com',
        password: 'wrongpassword',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(mockStaff);
      jest.spyOn(hashService, 'compare').mockResolvedValue(false);

      // Act & Assert
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        'Mot de passe incorrect',
      );
    });

    it('should reject user login with wrong password', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'admin@hopital-central.com',
        password: 'wrongpassword',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(userService, 'findByEmail').mockResolvedValue(mockUser);
      jest.spyOn(hashService, 'compare').mockResolvedValue(false);

      // Act & Assert
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        'Mot de passe incorrect',
      );
    });
  });

  describe('🎯 Structure des Tokens JWT', () => {
    it('should generate staff token with correct payload structure', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'admin.local@hopital-central.com',
        password: 'admin123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(mockStaffAdmin);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Capture du payload pour vérification
      let capturedPayload: any;
      jest.spyOn(jwtService, 'sign').mockImplementation((payload) => {
        capturedPayload = payload;
        return 'mocked.jwt.token';
      });

      // Act
      const result = await enhancedAuthService.unifiedLogin(loginDto);

      // Assert - Structure du token
      expect(capturedPayload).toEqual({
        sub: mockStaffAdmin.id, // Staff ID
        role: mockStaffAdmin.role, // Staff role
        staffRole: mockStaffAdmin.role, // Staff role
        userId: mockStaffAdmin.user.id, // User ID (structure ID)
        structureId: mockStaffAdmin.user.id, // Structure ID
        type: 'staff', // Type discriminant
        email: mockStaffAdmin.email,
      });

      // Assert - Réponse
      expect(result.user_type).toBe('staff');
      expect(result.staff!.role).toBe(StaffRole.ADMIN_LOCAL);
      expect(result.expires_in).toBe(3600); // 1 heure en secondes
    });

    it('should generate user token with correct payload structure', async () => {
      // Arrange
      const loginDto: LoginDto = {
        email: 'admin@hopital-central.com',
        password: 'admin123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(userService, 'findByEmail').mockResolvedValue(mockUser);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Capture du payload
      let capturedPayload: any;
      jest.spyOn(jwtService, 'sign').mockImplementation((payload) => {
        capturedPayload = payload;
        return 'mocked.jwt.token';
      });

      // Act
      const result = await enhancedAuthService.unifiedLogin(loginDto);

      // Assert - Structure du token
      expect(capturedPayload).toEqual({
        sub: mockUser.id, // User ID
        email: mockUser.email,
        role: mockUser.role,
        type: 'user', // Type discriminant
      });

      // Assert - Réponse
      expect(result.user_type).toBe('user');
      expect(result.user!.role).toBe(UserRole.USER);
    });
  });

  describe('🔄 Upgrade de Token User vers Staff', () => {
    it('should upgrade user token to staff token when staff account exists', async () => {
      // Arrange
      const userToken = 'user.jwt.token';
      const mockDecoded = {
        sub: mockUser.id,
        type: 'user',
        email: mockUser.email,
      };

      jest.spyOn(jwtService, 'decode').mockReturnValue(mockDecoded);
      jest.spyOn(staffService, 'findByUserId').mockResolvedValue(mockStaff);

      // Act
      const result = await enhancedAuthService.upgradeToStaffToken(userToken);

      // Assert
      expect(result).toBeDefined();
      expect(result!.user_type).toBe('staff');
      expect(result!.staff!.id).toBe(mockStaff.id);
      expect(result!.staff!.role).toBe(mockStaff.role);
      expect(staffService.findByUserId).toHaveBeenCalledWith(mockUser.id);
    });

    it('should return null when trying to upgrade non-user token', async () => {
      // Arrange
      const staffToken = 'staff.jwt.token';
      const mockDecoded = {
        sub: mockStaff.id,
        type: 'staff',
        staffRole: mockStaff.role,
      };

      jest.spyOn(jwtService, 'decode').mockReturnValue(mockDecoded);

      // Act
      const result = await enhancedAuthService.upgradeToStaffToken(staffToken);

      // Assert
      expect(result).toBeNull();
      expect(staffService.findByUserId).not.toHaveBeenCalled();
    });

    it('should return null when user has no staff account', async () => {
      // Arrange
      const userToken = 'user.jwt.token';
      const mockDecoded = {
        sub: mockUser.id,
        type: 'user',
        email: mockUser.email,
      };

      jest.spyOn(jwtService, 'decode').mockReturnValue(mockDecoded);
      jest.spyOn(staffService, 'findByUserId').mockResolvedValue(null);

      // Act
      const result = await enhancedAuthService.upgradeToStaffToken(userToken);

      // Assert
      expect(result).toBeNull();
      expect(staffService.findByUserId).toHaveBeenCalledWith(mockUser.id);
    });
  });

  describe('🔍 Détection du Type de Token', () => {
    it('should correctly identify staff token type', async () => {
      // Arrange
      const staffToken = 'staff.jwt.token';
      const mockDecoded = { type: 'staff', sub: 1 };

      jest.spyOn(jwtService, 'decode').mockReturnValue(mockDecoded);

      // Act
      const tokenType = await enhancedAuthService.getTokenType(staffToken);

      // Assert
      expect(tokenType).toBe('staff');
    });

    it('should correctly identify user token type', async () => {
      // Arrange
      const userToken = 'user.jwt.token';
      const mockDecoded = { type: 'user', sub: 100 };

      jest.spyOn(jwtService, 'decode').mockReturnValue(mockDecoded);

      // Act
      const tokenType = await enhancedAuthService.getTokenType(userToken);

      // Assert
      expect(tokenType).toBe('user');
    });

    it('should return unknown for invalid token', async () => {
      // Arrange
      const invalidToken = 'invalid.token';

      jest.spyOn(jwtService, 'decode').mockImplementation(() => {
        throw new Error('Invalid token');
      });

      // Act
      const tokenType = await enhancedAuthService.getTokenType(invalidToken);

      // Assert
      expect(tokenType).toBe('unknown');
    });
  });

  describe("⚠️ Cas d'Erreur et Validation", () => {
    it('should reject staff login when staff has no associated structure', async () => {
      // Arrange
      const staffWithoutUser = { ...mockStaff, user: null, isActive: true, isDeleted: false } as any; // ✅ Fix: Ajouter isActive et isDeleted pour que le test arrive à la vérification user
      const loginDto: LoginDto = {
        email: 'orphan.staff@example.com',
        password: 'password123',
      };

      jest
        .spyOn(staffService, 'findByEmail')
        .mockResolvedValue(staffWithoutUser);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Act & Assert
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        'Compte non associé à une structure',
      );
    });

    it('should reject user login when user account is inactive', async () => {
      // Arrange
      const inactiveUser = {
        ...mockUser,
        isActive: false,
        emailVerified: true,
        approvalStatus: ApprovalStatus.APPROVED,
        generatePublicId: jest.fn(),
      };
      const loginDto: LoginDto = {
        email: 'inactive@example.com',
        password: 'password123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(userService, 'findByEmail').mockResolvedValue(inactiveUser);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Act & Assert
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        'Compte utilisateur inactif',
      );
    });

    it('should reject user login when 2FA is enabled', async () => {
      // Arrange
      const twoFactorUser = { ...mockUser, isTwoFactorEnabled: true, generatePublicId: jest.fn() };
      const loginDto: LoginDto = {
        email: '2fa@example.com',
        password: 'password123',
      };

      jest.spyOn(staffService, 'findByEmail').mockResolvedValue(null);
      jest.spyOn(userService, 'findByEmail').mockResolvedValue(twoFactorUser);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);

      // Act & Assert
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(enhancedAuthService.unifiedLogin(loginDto)).rejects.toThrow(
        'Authentification à deux facteurs requise',
      );
    });
  });
});
