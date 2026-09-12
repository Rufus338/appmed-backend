import { BadRequestException } from '@nestjs/common';
import { IdentityMergeService } from './identity-merge.service';

describe('IdentityMergeService (point 2 — transfert d’identifiants)', () => {
  const sourceId = '11111111-1111-4111-8111-111111111111';
  const targetId = '22222222-2222-4222-8222-222222222222';

  function makeRepos() {
    const managerIdentityRepo = {
      save: jest.fn(async (e: any) => e),
    };
    const managerAuthRepo = {
      findOne: jest.fn(),
      save: jest.fn(async (e: any) => e),
      remove: jest.fn(async (e: any) => e),
    };
    const managerMembershipRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (e: any) => e),
    };
    const managerCredentialRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (e: any) => e),
    };
    const managerLogRepo = {
      create: jest.fn((e: any) => ({ ...e, id: 'log-1' })),
      save: jest.fn(async (e: any) => e),
    };
    const repos: Record<string, any> = {
      Identity: managerIdentityRepo,
      AuthAccount: managerAuthRepo,
      StaffMembership: managerMembershipRepo,
      ProfessionalCredential: managerCredentialRepo,
      IdentityMergeLog: managerLogRepo,
    };
    const manager = { getRepository: (entity: any) => repos[entity.name] };
    return {
      manager,
      managerIdentityRepo,
      managerAuthRepo,
      managerMembershipRepo,
      managerLogRepo,
    };
  }

  function makeService(opts: {
    source: any;
    target: any;
    sourceAuth: any;
    targetAuth: any;
  }) {
    const identityRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        where.id === sourceId ? opts.source : opts.target,
      ),
    };
    const r = makeRepos();
    r.managerAuthRepo.findOne = jest.fn(async ({ where }: any) =>
      where.identityId === sourceId ? opts.sourceAuth : opts.targetAuth,
    );
    const dataSource = {
      transaction: jest.fn(async (cb: any) => cb(r.manager)),
    };
    const service = new IdentityMergeService(
      identityRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      dataSource as any,
    );
    return { service, ...r };
  }

  it('transfère l’email et le téléphone du compte source quand la cible ne les a pas', async () => {
    const source = {
      id: sourceId,
      email: undefined,
      phoneE164: undefined,
      phoneVerified: false,
      deletedAt: undefined,
    };
    const target = {
      id: targetId,
      email: undefined,
      phoneE164: undefined,
      phoneVerified: false,
      deletedAt: undefined,
    };
    const sourceAuth = {
      identityId: sourceId,
      email: 'source@hopital.com',
      phoneE164: '+243976543210',
      phoneVerified: true,
    };
    const targetAuth = {
      identityId: targetId,
      email: undefined,
      phoneE164: undefined,
      phoneVerified: false,
    };

    const { service, managerAuthRepo, managerLogRepo } = makeService({
      source,
      target,
      sourceAuth,
      targetAuth,
    });

    const result = await service.mergeIdentities({
      sourceIdentityId: sourceId,
      targetIdentityId: targetId,
      mergedBy: 'admin',
    });

    expect(managerAuthRepo.remove).toHaveBeenCalledWith(sourceAuth);
    expect(targetAuth.email).toBe('source@hopital.com');
    expect(targetAuth.phoneE164).toBe('+243976543210');
    expect(targetAuth.phoneVerified).toBe(true);
    expect(result.identifiersTransferred).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'EMAIL', value: 'source@hopital.com' }),
        expect.objectContaining({ type: 'PHONE', value: '+243976543210' }),
      ]),
    );
    expect(result.identifiersDropped).toHaveLength(0);
    const logPayload = managerLogRepo.create.mock.calls[0]?.[0];
    expect(logPayload?.identifiersTransferred).toBeDefined();
  });

  it('trace (sans le jeter silencieusement) un identifiant que la cible possède déjà', async () => {
    const source = {
      id: sourceId,
      email: undefined,
      phoneE164: undefined,
      deletedAt: undefined,
    };
    const target = {
      id: targetId,
      email: 'target@hopital.com',
      phoneE164: undefined,
      deletedAt: undefined,
    };
    const sourceAuth = {
      identityId: sourceId,
      email: 'source@hopital.com',
      phoneE164: undefined,
      phoneVerified: false,
    };
    const targetAuth = {
      identityId: targetId,
      email: 'target@hopital.com',
      phoneE164: undefined,
      phoneVerified: false,
    };

    const { service } = makeService({ source, target, sourceAuth, targetAuth });

    const result = await service.mergeIdentities({
      sourceIdentityId: sourceId,
      targetIdentityId: targetId,
    });

    expect(result.identifiersDropped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'EMAIL',
          value: 'source@hopital.com',
          from: 'AUTH_SOURCE',
        }),
      ]),
    );
    expect(targetAuth.email).toBe('target@hopital.com');
  });

  it('termine le membership source en cas de conflit ACTIVE sur la même structure', async () => {
    const source = { id: sourceId, deletedAt: undefined };
    const target = { id: targetId, deletedAt: undefined };
    const sourceMembership: any = {
      id: 'm-src',
      identityId: sourceId,
      structureId: 'struct-1',
      status: 'ACTIVE',
    };
    const conflictingMembership: any = {
      id: 'm-target',
      identityId: targetId,
      structureId: 'struct-1',
      status: 'ACTIVE',
    };

    const { service, managerIdentityRepo, managerMembershipRepo } = makeService({
      source,
      target,
      sourceAuth: null,
      targetAuth: null,
    });
    managerMembershipRepo.find.mockResolvedValue([sourceMembership]);
    managerMembershipRepo.findOne.mockResolvedValue(conflictingMembership);

    const result = await service.mergeIdentities({
      sourceIdentityId: sourceId,
      targetIdentityId: targetId,
    });

    expect(sourceMembership.status).toBe('TERMINATED');
    expect(sourceMembership.terminationReason).toBe('IDENTITY_MERGED');
    expect(result.membershipsMoved).toBe(0);
    expect(result.membershipsTerminated).toBe(1);
    // La source est soft-deleted
    const savedSource = managerIdentityRepo.save.mock.calls.find(
      (c: any[]) => c[0] === source,
    );
    expect(savedSource?.[0]?.deletedAt).toBeInstanceOf(Date);
  });

  it('déplace un membership source sans conflit vers la cible', async () => {
    const source = { id: sourceId, deletedAt: undefined };
    const target = { id: targetId, deletedAt: undefined };
    const sourceMembership = {
      id: 'm-src',
      identityId: sourceId,
      structureId: 'struct-2',
      status: 'ACTIVE',
    };

    const { service, managerMembershipRepo } = makeService({
      source,
      target,
      sourceAuth: null,
      targetAuth: null,
    });
    managerMembershipRepo.find.mockResolvedValue([sourceMembership]);
    managerMembershipRepo.findOne.mockResolvedValue(null);

    const result = await service.mergeIdentities({
      sourceIdentityId: sourceId,
      targetIdentityId: targetId,
    });

    expect(sourceMembership.identityId).toBe(targetId);
    expect(result.membershipsMoved).toBe(1);
  });

  it('rejette une fusion d’une identité avec elle-même ou introuvable', async () => {
    const { service } = makeService({
      source: { id: sourceId, deletedAt: undefined },
      target: { id: targetId, deletedAt: undefined },
      sourceAuth: null,
      targetAuth: null,
    });

    await expect(
      service.mergeIdentities({
        sourceIdentityId: sourceId,
        targetIdentityId: sourceId,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
