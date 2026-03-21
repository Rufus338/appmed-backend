// src/staff/tests/staff-auth.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { StaffService } from '../staff.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Staff } from '../staff.entity';
import { User } from '../../user/user.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { MembershipRole } from '../entities/membership-role.entity';
import { JwtService } from '@nestjs/jwt';
import { HashService } from '../../security/hash.service';
import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';

describe('StaffService - Gestion Mot de Passe', () => {
  let service: StaffService;
  let mockStaffRepo: any;
  let mockUserRepo: any;
  let mockHashService: any;
  let mockEmailService: any;
  let mockNotificationService: any;

  beforeEach(async () => {
    mockStaffRepo = {
      createQueryBuilder: jest.fn(),
      save: jest.fn(),
    };

    mockUserRepo = {};

    mockHashService = {
      hash: jest.fn(),
      compare: jest.fn(),
    };

    mockEmailService = {
      sendStaffPasswordResetEmail: jest.fn(),
      sendStaffPasswordChangedEmail: jest.fn(),
      sendStaffWelcomeEmail: jest.fn(),
    };

    mockNotificationService = {
      createNotification: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        {
          provide: getRepositoryToken(Staff),
          useValue: mockStaffRepo,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepo,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {},
        },
        {
          provide: getRepositoryToken(MembershipRole),
          useValue: {},
        },
        {
          provide: JwtService,
          useValue: { sign: jest.fn() },
        },
        {
          provide: HashService,
          useValue: mockHashService,
        },
        {
          provide: 'NotificationService',
          useValue: mockNotificationService,
        },
        {
          provide: 'EmailService',
          useValue: mockEmailService,
        },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
    (service as any).emailService = mockEmailService;
    (service as any).notificationService = mockNotificationService;
  });

  describe('generatePasswordResetToken', () => {
    it('devrait générer un token pour un staff actif', async () => {
      const mockStaff = {
        id: 1,
        email: 'staff@test.com',
        isActive: true,
        isDeleted: false,
        user: { id: 1 },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockStaff),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
      mockStaffRepo.save.mockResolvedValue({ ...mockStaff, resetPasswordToken: 'token123' });

      const token = await service.generatePasswordResetToken('staff@test.com');

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token?.length).toBeGreaterThan(0);
      expect(mockStaffRepo.save).toHaveBeenCalled();
    });

    it('devrait retourner null si staff inexistant', async () => {
      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      const token = await service.generatePasswordResetToken('nonexistent@test.com');

      expect(token).toBeNull();
      expect(mockStaffRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('devrait réinitialiser le mot de passe avec token valide', async () => {
      const futureDate = new Date();
      futureDate.setHours(futureDate.getHours() + 1);

      const mockStaff = {
        id: 1,
        email: 'staff@test.com',
        resetPasswordToken: 'valid-token',
        resetPasswordExpires: futureDate,
        isActive: true,
        isDeleted: false,
        user: { id: 1 },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockStaff),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
      mockHashService.hash.mockResolvedValue('hashed-password');
      mockStaffRepo.save.mockResolvedValue(mockStaff);

      const result = await service.resetPassword('valid-token', 'NewPassword123!');

      expect(result).toBe(true);
      expect(mockHashService.hash).toHaveBeenCalledWith('NewPassword123!');
      expect(mockStaffRepo.save).toHaveBeenCalled();
      expect(mockEmailService.sendStaffPasswordChangedEmail).toHaveBeenCalledWith(mockStaff);
    });

    it('devrait rejeter un token expiré', async () => {
      const pastDate = new Date();
      pastDate.setHours(pastDate.getHours() - 1);

      const mockStaff = {
        id: 1,
        resetPasswordToken: 'expired-token',
        resetPasswordExpires: pastDate,
        isActive: true,
        isDeleted: false,
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockStaff),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await expect(
        service.resetPassword('expired-token', 'NewPassword123!')
      ).rejects.toThrow(BadRequestException);
    });

    it('devrait rejeter un token invalide', async () => {
      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await expect(
        service.resetPassword('invalid-token', 'NewPassword123!')
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('changePassword', () => {
    it('devrait changer le mot de passe avec ancien password correct', async () => {
      const mockStaff = {
        id: 1,
        email: 'staff@test.com',
        password: 'old-hashed-password',
        isActive: true,
        isDeleted: false,
        user: { id: 1 },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockStaff),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
      mockHashService.compare.mockResolvedValue(true);
      mockHashService.hash.mockResolvedValue('new-hashed-password');
      mockStaffRepo.save.mockResolvedValue(mockStaff);

      await service.changePassword(1, 'OldPassword123!', 'NewPassword456!');

      expect(mockHashService.compare).toHaveBeenCalledWith('OldPassword123!', 'old-hashed-password');
      expect(mockHashService.hash).toHaveBeenCalledWith('NewPassword456!');
      expect(mockStaffRepo.save).toHaveBeenCalled();
      expect(mockEmailService.sendStaffPasswordChangedEmail).toHaveBeenCalledWith(mockStaff);
    });

    it('devrait rejeter avec ancien password incorrect', async () => {
      const mockStaff = {
        id: 1,
        password: 'old-hashed-password',
        isActive: true,
        isDeleted: false,
        user: { id: 1 },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockStaff),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
      mockHashService.compare.mockResolvedValue(false);

      await expect(
        service.changePassword(1, 'WrongPassword', 'NewPassword456!')
      ).rejects.toThrow(UnauthorizedException);

      expect(mockStaffRepo.save).not.toHaveBeenCalled();
    });

    it('devrait rejeter si staff inexistant', async () => {
      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await expect(
        service.changePassword(999, 'OldPassword', 'NewPassword')
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('resetPasswordByAdmin', () => {
    it('devrait permettre à un admin de réinitialiser le password', async () => {
      const mockStaff = {
        id: 2,
        email: 'staff@test.com',
        isDeleted: false,
        user: { id: 1 },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockStaff),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);
      mockHashService.hash.mockResolvedValue('new-hashed-password');
      mockStaffRepo.save.mockResolvedValue(mockStaff);

      const result = await service.resetPasswordByAdmin(2, 1, 'TempPass123!');

      expect(result.staff).toEqual(mockStaff);
      expect(result.tempPassword).toBe('TempPass123!');
      expect(mockHashService.hash).toHaveBeenCalledWith('TempPass123!');
      expect(mockStaffRepo.save).toHaveBeenCalled();
      expect(mockEmailService.sendStaffPasswordChangedEmail).toHaveBeenCalledWith(mockStaff);
    });

    it('devrait rejeter si staff n\'appartient pas à la structure de l\'admin', async () => {
      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };

      mockStaffRepo.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await expect(
        service.resetPasswordByAdmin(2, 999, 'TempPass123!')
      ).rejects.toThrow(NotFoundException);
    });
  });
});

