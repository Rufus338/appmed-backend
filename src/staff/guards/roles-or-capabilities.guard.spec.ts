import { ForbiddenException } from '@nestjs/common';
import { Capability } from '../entities/membership-capability.entity';
import { StaffRole } from '../entities/membership-role.entity';
import { RolesOrCapabilitiesGuard } from './roles-or-capabilities.guard';

/**
 * 🧪 « rôle OU capacité » — cas des petites structures.
 */
describe('RolesOrCapabilitiesGuard', () => {
  const membershipFor = (role: StaffRole) =>
    ({ id: 'mem-1', getActiveRoles: () => [{ role }] }) as any;

  const contextFor = (membership: any, isOwner = false) =>
    ({
      getHandler: () => ({}),
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => ({ user: { membership, isOwner } }),
      }),
    }) as any;

  const meta = {
    roles: [StaffRole.CAISSIER, StaffRole.COMPTABLE],
    capabilities: [Capability.CASH_RECEIVE],
  };

  const makeGuard = (hasCapabilityResult: boolean) => {
    const reflector = { getAllAndOverride: () => meta } as any;
    const capabilityService = {
      hasCapability: jest.fn().mockResolvedValue(hasCapabilityResult),
    } as any;
    return { guard: new RolesOrCapabilitiesGuard(reflector, capabilityService), capabilityService };
  };

  it('autorise un pharmacien HABILITÉ à encaisser (capacité CASH_RECEIVE)', async () => {
    const { guard, capabilityService } = makeGuard(true);
    await expect(
      guard.canActivate(contextFor(membershipFor(StaffRole.PHARMACIEN))),
    ).resolves.toBe(true);
    expect(capabilityService.hasCapability).toHaveBeenCalled();
  });

  it('refuse un pharmacien SANS habilitation', async () => {
    const { guard } = makeGuard(false);
    await expect(
      guard.canActivate(contextFor(membershipFor(StaffRole.PHARMACIEN))),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('autorise par le RÔLE sans consulter les capacités', async () => {
    const { guard, capabilityService } = makeGuard(false);
    await expect(
      guard.canActivate(contextFor(membershipFor(StaffRole.CAISSIER))),
    ).resolves.toBe(true);
    expect(capabilityService.hasCapability).not.toHaveBeenCalled();
  });

  it('bypass SUPER_ADMIN', async () => {
    const { guard } = makeGuard(false);
    await expect(
      guard.canActivate(contextFor(membershipFor(StaffRole.SUPER_ADMIN))),
    ).resolves.toBe(true);
  });

  it('bypass propriétaire de structure', async () => {
    const { guard } = makeGuard(false);
    await expect(
      guard.canActivate(contextFor(membershipFor(StaffRole.PHARMACIEN), true)),
    ).resolves.toBe(true);
  });
});
