import { Capability } from '../entities/membership-capability.entity';
import { StaffRole } from '../entities/membership-role.entity';
import { CapabilityService } from './capability.service';

describe('CapabilityService', () => {
  function makeMembership(role: StaffRole) {
    return {
      id: 'mem-1',
      departmentId: 3,
      getActiveRoles: () => [{ role }],
    } as any;
  }

  function makeService(grants: any[] = []) {
    const capabilityRepo = {
      find: jest.fn().mockResolvedValue(grants),
      create: jest.fn((e: any) => ({ ...e, id: 'cap-1' })),
      save: jest.fn(async (e: any) => e),
      findOne: jest.fn(),
    };
    const membershipRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'mem-1',
        departmentId: 3,
        deletedAt: null,
      }),
    };
    const service = new CapabilityService(
      capabilityRepo as any,
      membershipRepo as any,
    );
    return { service, capabilityRepo, membershipRepo };
  }

  it('bypass SUPER_ADMIN sans requête', async () => {
    const { service, capabilityRepo } = makeService();
    const ok = await service.hasCapability(
      makeMembership(StaffRole.SUPER_ADMIN),
      Capability.PRICE_WRITE_PHARMACY,
    );
    expect(ok).toBe(true);
    expect(capabilityRepo.find).not.toHaveBeenCalled();
  });

  it('refuse une capacité de prix à un pharmacien sans habilitation', async () => {
    const { service } = makeService([]);
    const ok = await service.hasCapability(
      makeMembership(StaffRole.PHARMACIEN),
      Capability.PRICE_WRITE_PHARMACY,
    );
    expect(ok).toBe(false);
  });

  it('accepte une capacité accordée par habilitation explicite', async () => {
    const { service } = makeService([
      {
        capability: Capability.PRICE_WRITE_PHARMACY,
        isRevoked: false,
        validFrom: new Date(Date.now() - 1000),
      },
    ]);
    const ok = await service.hasCapability(
      makeMembership(StaffRole.PHARMACIEN),
      Capability.PRICE_WRITE_PHARMACY,
    );
    expect(ok).toBe(true);
  });

  it('gère la visibilité des prix selon les rôles', () => {
    const { service } = makeService();
    expect(service.hasPriceView([StaffRole.PHARMACIEN])).toBe(false);
    expect(service.hasPriceView([StaffRole.LABORANTIN])).toBe(false);
    expect(service.hasPriceView([StaffRole.ADMIN_PHARMACIE])).toBe(true);
    expect(service.hasPriceView([StaffRole.COMPTABLE])).toBe(true);
    expect(service.hasPriceView([StaffRole.SUPER_ADMIN])).toBe(true);
  });
});
