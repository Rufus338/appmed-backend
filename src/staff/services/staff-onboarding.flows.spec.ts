import { AccountStatus } from '../../auth/entities/auth-account.entity';
import { MembershipStatus, OnboardingSource } from '../entities/staff-membership.entity';
import { StaffRole } from '../entities/membership-role.entity';
import { OnboardingChannel } from '../dto/direct-create-staff.dto';
import { StaffOnboardingService, OnboardingActor } from './staff-onboarding.service';

/**
 * Tests des parcours complets (happy paths) de StaffOnboardingService :
 * création directe (2 modes), activation OTP, rattachement, annuaire.
 */
describe('StaffOnboardingService — parcours complets', () => {
  const actor: OnboardingActor = {
    identityId: 'admin-identity',
    membership: { id: 'admin-membership', structureId: 'struct-1' } as any,
    roles: [StaffRole.ADMIN_HOPITAL],
  };

  const baseDto = {
    prenom: 'Jean',
    nom: 'Dupont',
    phone: '0976543210',
    role: StaffRole.INFIRMIER_SIMPLE,
    onboardingChannel: OnboardingChannel.CODE,
  };

  function buildHarness(options: {
    existingIdentity?: any;
    authAccount?: any;
    membership?: any;
    identityByLookup?: any;
  } = {}) {
    const captured: Record<string, any> = {};

    const managerIdentityRepo = {
      create: (e: any) => ({ ...e, id: 'identity-new', publicId: 'pub-new' }),
      save: async (e: any) => {
        captured.identity = e;
        return e;
      },
      findOne: async () => null,
    };
    const managerAuthRepo = {
      findOne: async () => options.authAccount ?? null,
      create: (e: any) => ({ ...e }),
      save: async (e: any) => {
        captured.auth = e;
        return e;
      },
    };
    const managerMembershipRepo = {
      findOne: async () => options.membership ?? null,
      create: (e: any) => ({ ...e, id: 'membership-new' }),
      save: async (e: any) => {
        captured.membership = e;
        return e;
      },
      update: async (_criteria: any, partial: any) => {
        captured.membershipUpdate = partial;
        return { affected: 1 };
      },
    };
    const managerRoleRepo = {
      delete: async () => ({ affected: 0 }),
      create: (e: any) => ({ ...e }),
      save: async (e: any) => {
        captured.role = e;
        return e;
      },
    };
    const repos: Record<string, any> = {
      Identity: managerIdentityRepo,
      AuthAccount: managerAuthRepo,
      StaffMembership: managerMembershipRepo,
      MembershipRole: managerRoleRepo,
    };
    const manager = { getRepository: (entity: any) => repos[entity.name] };

    const identityRepo = {
      findOne: async () => options.identityByLookup ?? options.existingIdentity ?? null,
      save: async (e: any) => e,
    };
    const authAccountRepo = {
      findOne: async () => options.authAccount ?? null,
      save: async (e: any) => {
        captured.authAccountSaved = e;
        return e;
      },
    };
    const membershipRepo = {
      findOne: async () => options.membership ?? null,
      count: async () => 0,
      update: async (_criteria: any, partial: any) => {
        captured.membershipUpdate = partial;
        return { affected: 1 };
      },
    };
    const roleRepo = {};
    const userRepo = {
      findOne: async () => ({ id: 1, country: 'CD' }),
    };
    const resolver = {
      normalizeEmail: (e?: string) => e?.toLowerCase().trim(),
      assertNoCrossConflict: async () => undefined,
      findExisting: async () => ({
        identity: options.existingIdentity ?? null,
        matchedBy: null,
      }),
    };
    const phoneNormalization = {
      normalize: () => '+243976543210',
      isPhoneLike: () => true,
    };
    const smsService = { send: async () => ({ delivered: true }) };
    const otpService = {
      issue: async () => ({ code: '123456', expiresAt: new Date(Date.now() + 600000) }),
      verify: async () => undefined,
    };
    const rateLimiter = { checkAndIncrement: async () => true };
    const redisStore = { create: async () => 'inv-1' };
    const dataSource = { transaction: async (cb: any) => cb(manager) };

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

    return { service, captured, otpService };
  }

  it('création directe avec mot de passe provisoire → compte/membership ACTIVE, pas d’OTP', async () => {
    const { service, captured } = buildHarness();

    const result = await service.createDirectStaff(
      { ...baseDto, initialPassword: 'TempPass123' } as any,
      actor,
    );

    expect(result.accountStatus).toBe(AccountStatus.ACTIVE);
    expect(result.mustChangePassword).toBe(true);
    expect(result.activation).toBeUndefined();
    expect(captured.auth.status).toBe(AccountStatus.ACTIVE);
    expect(captured.auth.mustChangePassword).toBe(true);
    expect(captured.membership.status).toBe(MembershipStatus.ACTIVE);
    expect(captured.membership.onboardingSource).toBe(OnboardingSource.DIRECT_CREATED);
    expect(captured.role.role).toBe(StaffRole.INFIRMIER_SIMPLE);
  });

  it('création directe sans mot de passe → PENDING_ACTIVATION + code d’activation', async () => {
    const { service, captured } = buildHarness();

    const result = await service.createDirectStaff({ ...baseDto } as any, actor);

    expect(result.accountStatus).toBe(AccountStatus.PENDING_ACTIVATION);
    expect(result.mustChangePassword).toBe(false);
    expect(result.activation?.code).toBe('123456');
    expect(captured.auth.status).toBe(AccountStatus.PENDING_ACTIVATION);
    expect(captured.membership.status).toBe(MembershipStatus.PENDING_ACTIVATION);
  });

  it('refuse la création directe si le profil existe déjà dans une autre structure', async () => {
    const { service } = buildHarness({
      existingIdentity: { id: 'identity-existing', publicId: 'pub-existing' },
    });
    // L'identité a déjà un membership ACTIVE ailleurs
    (service as any).membershipRepo.count = async () => 1;

    await expect(
      service.createDirectStaff({ ...baseDto } as any, actor),
    ).rejects.toThrow(/rattachement/i);
  });

  it('demande un OTP d’activation et le délivre par SMS', async () => {
    const identity = {
      id: 'identity-1',
      publicId: 'pub-1',
      phoneE164: '+243976543210',
      email: undefined,
    };
    const { service } = buildHarness({
      identityByLookup: identity,
      authAccount: { identityId: 'identity-1', status: AccountStatus.PENDING_ACTIVATION },
    });

    const result = await service.requestActivationOtp({
      identifier: '+243976543210',
    });

    expect(result.delivered).toBe(true);
    expect(result.channel).toBe('SMS');
  });

  it('active un compte: OTP validé, mot de passe défini, membership activé', async () => {
    const identity = {
      id: 'identity-1',
      publicId: 'pub-1',
      phoneE164: '+243976543210',
      phoneVerified: false,
      email: undefined,
    };
    const { service, captured } = buildHarness({
      identityByLookup: identity,
      authAccount: {
        identityId: 'identity-1',
        status: AccountStatus.PENDING_ACTIVATION,
        phoneVerified: false,
      },
    });

    const result = await service.activateAccount({
      identifier: '+243976543210',
      code: '123456',
      password: 'NouveauPass123',
    });

    expect(result.status).toBe(AccountStatus.ACTIVE);
    expect(captured.authAccountSaved.status).toBe(AccountStatus.ACTIVE);
    expect(captured.authAccountSaved.mustChangePassword).toBe(false);
    expect(captured.membershipUpdate.status).toBe(MembershipStatus.ACTIVE);
  });

  it('rattache un profil existant en PENDING_ACTIVATION avec consentement OTP', async () => {
    const existingIdentity = {
      id: 'identity-existing',
      publicId: 'pub-existing',
      phoneE164: '+243976543210',
      email: 'staff@hopital.com',
    };
    const { service, captured } = buildHarness({
      existingIdentity,
    });

    const result = await service.attachExistingStaff(
      {
        phone: '+243976543210',
        role: StaffRole.INFIRMIER_SIMPLE,
        onboardingChannel: OnboardingChannel.CODE,
      } as any,
      actor,
    );

    expect(result.status).toBe(MembershipStatus.PENDING_ACTIVATION);
    expect(result.activation.code).toBe('123456');
    expect(captured.membership.status).toBe(MembershipStatus.PENDING_ACTIVATION);
    expect(captured.membership.onboardingSource).toBe(
      OnboardingSource.ATTACHED_EXISTING,
    );
  });

  it('annuaire: renvoie un profil masqué sans exposer email/téléphone complets', async () => {
    const existingIdentity = {
      id: 'identity-existing',
      publicId: 'pub-existing',
      fullName: 'Jean Dupont',
      phoneE164: '+243976543210',
      email: 'jean.dupont@hopital.com',
      profession: 'MEDECIN',
      authAccount: { id: 'auth-1' },
    };
    const { service } = buildHarness({ existingIdentity });

    const result = await service.searchDirectory(
      { phone: '+243976543210' },
      actor,
    );

    expect(result.found).toBe(true);
    expect(result.profile?.maskedName).toBe('J*** D*****');
    expect(result.profile?.phoneLast4).toBe('3210');
    expect(result.profile?.publicId).toBe('pub-existing');
    // Le JSON ne doit pas contenir l'email complet
    expect(JSON.stringify(result)).not.toContain('jean.dupont@hopital.com');
  });

  it("IT: refuse de provisionner un rôle hors allowlist (pharmacien)", async () => {
    const { service } = buildHarness();
    const itActor: OnboardingActor = {
      identityId: 'it-identity',
      membership: { id: 'it-membership', structureId: 'struct-1' } as any,
      roles: [StaffRole.INFORMATICIEN],
    };

    await expect(
      service.provisionStaffByIt(
        { ...baseDto, role: StaffRole.PHARMACIEN } as any,
        itActor,
      ),
    ).rejects.toThrow(/rôles suivants|allowlist/i);
  });

  it("IT: accepte un rôle non privilégié de l'allowlist", async () => {
    const { service } = buildHarness();
    const itActor: OnboardingActor = {
      identityId: 'it-identity',
      membership: { id: 'it-membership', structureId: 'struct-1' } as any,
      roles: [StaffRole.INFORMATICIEN],
    };

    const result = await service.provisionStaffByIt(
      {
        ...baseDto,
        role: StaffRole.SECRETAIRE,
        onboardingChannel: OnboardingChannel.CODE,
        initialPassword: 'TempPass123',
      } as any,
      itActor,
    );

    expect(result.membershipId).toBeDefined();
    expect(result.accountStatus).toBe(AccountStatus.ACTIVE);
  });
});
