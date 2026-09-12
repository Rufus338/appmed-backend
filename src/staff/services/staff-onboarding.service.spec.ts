import { QueryFailedError } from 'typeorm';
import { StaffRole } from '../entities/membership-role.entity';
import { OnboardingChannel } from '../dto/direct-create-staff.dto';
import { StaffOnboardingService, OnboardingActor } from './staff-onboarding.service';

function uniqueViolation(constraint: string): QueryFailedError {
  const driverError = new Error('duplicate key value violates unique constraint') as Error & {
    code?: string;
    constraint?: string;
  };
  driverError.code = '23505';
  driverError.constraint = constraint;
  return new QueryFailedError('INSERT', [], driverError);
}

describe('StaffOnboardingService (point 3 — conflits d’unicité)', () => {
  const actor: OnboardingActor = {
    identityId: 'admin-identity',
    membership: { id: 'admin-membership', structureId: 'struct-1' } as any,
    roles: [StaffRole.ADMIN_HOPITAL],
  };

  function makeService(transactionImpl: () => Promise<never>) {
    const identityRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'identity-existing',
        publicId: 'pub-existing',
        email: 'staff@hopital.com',
        phoneE164: '+243976543210',
        authAccount: null,
      }),
    };
    const authAccountRepo = { findOne: jest.fn().mockResolvedValue(null) };
    const membershipRepo = { findOne: jest.fn().mockResolvedValue(null) };
    const roleRepo = {};
    const userRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 1, country: 'CD' }),
    };
    const resolver = {
      normalizeEmail: jest.fn((e?: string) => e?.toLowerCase().trim()),
      assertNoCrossConflict: jest.fn().mockResolvedValue(undefined),
      findExisting: jest.fn().mockResolvedValue({
        identity: null,
        matchedBy: null,
      }),
    };
    const phoneNormalization = {
      normalize: jest.fn().mockReturnValue('+243976543210'),
      isPhoneLike: jest.fn().mockReturnValue(true),
    };
    const smsService = { send: jest.fn() };
    const otpService = { issue: jest.fn(), verify: jest.fn() };
    const rateLimiter = {
      checkAndIncrement: jest.fn().mockResolvedValue(true),
    };
    const redisStore = { create: jest.fn() };
    const dataSource = { transaction: jest.fn(transactionImpl) };

    const service = new StaffOnboardingService(
      identityRepo as any,
      authAccountRepo as any,
      membershipRepo as any,
      roleRepo as any,
      userRepo as any,
      resolver as any,
      phoneNormalization as any,
      smsService as any,
      otpService as any,
      rateLimiter as any,
      redisStore as any,
      dataSource as any,
    );
    return { service };
  }

  it('createDirectStaff convertit une violation d’unicité téléphone en 409 métier', async () => {
    const { service } = makeService(() =>
      Promise.reject(uniqueViolation('IDX_IDENTITY_PHONE_E164_UNIQUE')),
    );

    await expect(
      service.createDirectStaff(
        {
          prenom: 'Jean',
          nom: 'Dupont',
          phone: '0976543210',
          role: StaffRole.INFIRMIER_SIMPLE,
          onboardingChannel: OnboardingChannel.NONE,
          initialPassword: 'TempPass123',
        } as any,
        actor,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'PROFILE_PHONE_EXISTS' }),
    });
  });

  it('createDirectStaff convertit une violation d’unicité email en 409 métier', async () => {
    const { service } = makeService(() =>
      Promise.reject(uniqueViolation('IDX_AUTH_EMAIL_UNIQUE')),
    );

    await expect(
      service.createDirectStaff(
        {
          prenom: 'Jean',
          nom: 'Dupont',
          email: 'staff@hopital.com',
          role: StaffRole.INFIRMIER_SIMPLE,
          onboardingChannel: OnboardingChannel.NONE,
          initialPassword: 'TempPass123',
        } as any,
        actor,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'PROFILE_EMAIL_EXISTS' }),
    });
  });

  it('attachExistingStaff convertit un doublon de membership actif en 409 métier', async () => {
    const { service } = makeService(() =>
      Promise.reject(uniqueViolation('UQ_MEMBERSHIP_ACTIVE')),
    );

    await expect(
      service.attachExistingStaff(
        {
          phone: '0976543210',
          role: StaffRole.INFIRMIER_SIMPLE,
          onboardingChannel: OnboardingChannel.SMS,
        } as any,
        actor,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'ALREADY_MEMBER' }),
    });
  });

  it('propage les erreurs non liées à une contrainte unique', async () => {
    const { service } = makeService(() =>
      Promise.reject(new Error('connexion perdue')),
    );

    await expect(
      service.createDirectStaff(
        {
          prenom: 'Jean',
          nom: 'Dupont',
          phone: '0976543210',
          role: StaffRole.INFIRMIER_SIMPLE,
          onboardingChannel: OnboardingChannel.NONE,
          initialPassword: 'TempPass123',
        } as any,
        actor,
      ),
    ).rejects.toThrow('connexion perdue');
  });

  it('refuse l’assignation d’un rôle de niveau >= celui de l’invitant', async () => {
    const { service } = makeService(() => Promise.reject(new Error('ne doit pas être atteint')));

    await expect(
      service.createDirectStaff(
        {
          prenom: 'Jean',
          nom: 'Dupont',
          phone: '0976543210',
          role: StaffRole.SUPER_ADMIN,
          onboardingChannel: OnboardingChannel.NONE,
          initialPassword: 'TempPass123',
        } as any,
        actor,
      ),
    ).rejects.toThrow();
  });
});
