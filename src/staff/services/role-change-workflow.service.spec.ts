import { ForbiddenException } from '@nestjs/common';
import { StaffRole } from '../entities/membership-role.entity';
import {
  RoleChangeStatus,
  RoleChangeType,
} from '../entities/role-change-request.entity';
import { RoleChangeWorkflowService } from './role-change-workflow.service';

describe('RoleChangeWorkflowService (préavis 3/4 jours)', () => {
  const DAY = 24 * 60 * 60 * 1000;

  function makeRequester(role: StaffRole) {
    return {
      id: 'mem-requester',
      structureId: 'struct-1',
      getActiveRoles: () => [{ role }],
    } as any;
  }

  function makeService() {
    const requestRepo = {
      create: jest.fn((e: any) => ({ ...e, id: 'rcr-1' })),
      save: jest.fn(async (e: any) => e),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };
    const membershipRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'mem-1',
        structureId: 'struct-1',
        deletedAt: null,
      }),
    };
    const roleRepo = {
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      create: jest.fn((e: any) => e),
      save: jest.fn(async (e: any) => e),
    };
    const service = new RoleChangeWorkflowService(
      requestRepo as any,
      membershipRepo as any,
      roleRepo as any,
    );
    return { service, requestRepo, roleRepo };
  }

  it('applique immédiatement une inscription (aucun rôle courant)', async () => {
    const { service, roleRepo } = makeService();
    const saved = await service.requestChange({
      membershipId: 'mem-1',
      type: RoleChangeType.ASSIGN,
      requestedRole: StaffRole.SECRETAIRE,
      reason: 'Nouveau secrétaire',
      requestedBy: 'identity-admin',
      requesterMembership: makeRequester(StaffRole.ADMIN_HOPITAL),
    });

    expect(saved.status).toBe(RoleChangeStatus.EFFECTIVE);
    expect(roleRepo.delete).toHaveBeenCalledWith({ membershipId: 'mem-1' });
    expect(roleRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ role: StaffRole.SECRETAIRE }),
    );
  });

  it('applique un préavis de 4 jours pour une promotion', async () => {
    const { service } = makeService();
    const saved = await service.requestChange({
      membershipId: 'mem-1',
      type: RoleChangeType.CHANGE,
      currentRole: StaffRole.INFIRMIER_SIMPLE,
      requestedRole: StaffRole.INFIRMIER_SUPERVISEUR,
      reason: 'Promotion',
      requestedBy: 'identity-admin',
      requesterMembership: makeRequester(StaffRole.ADMIN_HOPITAL),
    });

    expect(saved.status).toBe(RoleChangeStatus.PENDING);
    const delta = saved.effectiveAt.getTime() - Date.now();
    expect(delta).toBeGreaterThan(4 * DAY - 10_000);
    expect(delta).toBeLessThan(4 * DAY + 60_000);
  });

  it('applique un préavis de 3 jours pour une révocation', async () => {
    const { service } = makeService();
    const saved = await service.requestChange({
      membershipId: 'mem-1',
      type: RoleChangeType.REVOKE,
      currentRole: StaffRole.SECRETAIRE,
      reason: 'Fin de mission',
      requestedBy: 'identity-admin',
      requesterMembership: makeRequester(StaffRole.ADMIN_HOPITAL),
    });

    expect(saved.status).toBe(RoleChangeStatus.PENDING);
    const delta = saved.effectiveAt.getTime() - Date.now();
    expect(delta).toBeGreaterThan(3 * DAY - 10_000);
    expect(delta).toBeLessThan(3 * DAY + 60_000);
  });

  it('applique immédiatement un changement de sécurité (tracé FORCED)', async () => {
    const { service, roleRepo } = makeService();
    const saved = await service.requestChange({
      membershipId: 'mem-1',
      type: RoleChangeType.REVOKE,
      currentRole: StaffRole.SECRETAIRE,
      reason: 'Départ immédiat',
      isSecurity: true,
      requestedBy: 'identity-admin',
      requesterMembership: makeRequester(StaffRole.ADMIN_HOPITAL),
    });

    expect(saved.status).toBe(RoleChangeStatus.FORCED);
    expect(roleRepo.delete).toHaveBeenCalled();
  });

  it('refuse à un secrétaire d’attribuer un rôle supérieur', async () => {
    const { service, requestRepo } = makeService();
    await expect(
      service.requestChange({
        membershipId: 'mem-1',
        type: RoleChangeType.CHANGE,
        currentRole: StaffRole.SECRETAIRE,
        requestedRole: StaffRole.ADMIN_HOPITAL,
        reason: 'Escalade',
        requestedBy: 'identity-sec',
        requesterMembership: makeRequester(StaffRole.SECRETAIRE),
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(requestRepo.save).not.toHaveBeenCalled();
  });

  it('interdit à un ADMIN_HOPITAL de révoquer un MEDECIN_DIRECTEUR', async () => {
    const { service, requestRepo } = makeService();
    await expect(
      service.requestChange({
        membershipId: 'mem-1',
        type: RoleChangeType.REVOKE,
        currentRole: StaffRole.MEDECIN_DIRECTEUR,
        reason: 'Tentative',
        requestedBy: 'identity-admin',
        requesterMembership: makeRequester(StaffRole.ADMIN_HOPITAL),
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(requestRepo.save).not.toHaveBeenCalled();
  });

  it('applique les changements dont le préavis est écoulé (cron)', async () => {
    const { service, requestRepo, roleRepo } = makeService();
    requestRepo.find.mockResolvedValue([
      {
        id: 'rcr-due',
        membershipId: 'mem-1',
        type: RoleChangeType.CHANGE,
        requestedRole: StaffRole.INFIRMIER_SIMPLE,
        status: RoleChangeStatus.PENDING,
        effectiveAt: new Date(Date.now() - 1000),
        isSecurity: false,
        requestedBy: 'identity-admin',
        reason: 'Préavis écoulé',
      },
    ]);

    const applied = await service.applyDueChanges();

    expect(applied).toBe(1);
    expect(roleRepo.delete).toHaveBeenCalledWith({ membershipId: 'mem-1' });
    expect(roleRepo.save).toHaveBeenCalled();
  });

  it('n’applique pas un changement dont le préavis court encore', async () => {
    const { service, requestRepo, roleRepo } = makeService();
    requestRepo.find.mockResolvedValue([
      {
        id: 'rcr-future',
        membershipId: 'mem-1',
        status: RoleChangeStatus.PENDING,
        effectiveAt: new Date(Date.now() + 2 * DAY),
        isSecurity: false,
        requestedBy: 'identity-admin',
      },
    ]);

    const applied = await service.applyDueChanges();

    expect(applied).toBe(0);
    expect(roleRepo.delete).not.toHaveBeenCalled();
  });
});
