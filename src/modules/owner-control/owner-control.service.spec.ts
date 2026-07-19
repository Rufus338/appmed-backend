import { OwnerControlService } from './owner-control.service';
import { User, UserRole, ApprovalStatus } from '../../user/user.entity';
import { NotificationType } from '../../notification/notification.entity';

describe('OwnerControlService.getStructures', () => {
  it('exposes approval workflow fields for structures', async () => {
    const structure = Object.assign(new User(), {
      id: 42,
      publicId: 'pub-42',
      legalName: 'Clinique Test',
      name: 'Clinique Test',
      email: 'clinique@example.com',
      role: UserRole.USER,
      city: 'Kinshasa',
      country: 'RDC',
      structureType: 'CLINIC',
      isActive: true,
      isDeleted: false,
      approvalStatus: ApprovalStatus.PENDING_APPROVAL,
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-02T00:00:00.000Z'),
    });

    const queryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([structure]),
      getCount: jest.fn().mockResolvedValue(1),
    };

    const service = Object.create(OwnerControlService.prototype) as OwnerControlService;
    (service as any).userRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    (service as any).subscriptionRepository = { find: jest.fn().mockResolvedValue([]) };
    (service as any).quotaUsageRepository = { find: jest.fn().mockResolvedValue([]) };
    (service as any).subscriptionService = {
      getNormalizedSubscriptionForUser: jest.fn().mockResolvedValue(null),
    };
    (service as any).patientRepository = {};
    (service as any).consultationRepository = {};
    (service as any).hospitalizationRepository = {};
    (service as any).acteChirurgicalRepository = {};
    (service as any).ordonnanceRepository = {};
    (service as any).examenRepository = {};

    (service as any).getActiveStaffCountByStructure = jest.fn().mockResolvedValue(new Map());
    (service as any).getGroupedCountByPropNoDate = jest.fn().mockResolvedValue(new Map());
    (service as any).getGroupedCountByProp = jest.fn().mockResolvedValue(new Map());
    (service as any).getActiveHospitalizationCountByStructure = jest.fn().mockResolvedValue(new Map());
    (service as any).buildQuotaUsageIndex = jest.fn().mockReturnValue(new Map());
    (service as any).getQuotaUsageCount = jest.fn().mockReturnValue(0);
    (service as any).buildLimitMetric = jest.fn().mockReturnValue({ used: 0, limit: -1, percentage: 0 });
    (service as any).buildOwnerSubscriptionSummary = jest.fn().mockReturnValue({ limits: {} });
    const result = await service.getStructures({ page: 1, limit: 10, includeAdmins: true });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      approvalStatus: ApprovalStatus.PENDING_APPROVAL,
      approvedBy: null,
      approvedAt: null,
      rejectionReason: null,
    });
  });

  it('sends a verification email and a structure approval notification when approving a pending structure', async () => {
    const structure = Object.assign(new User(), {
      id: 99,
      email: 'structure-approve@example.com',
      role: UserRole.USER,
      approvalStatus: ApprovalStatus.PENDING_APPROVAL,
      emailVerified: false,
      isActive: false,
      username: 'Clinique Approve',
    });

    const service = Object.create(OwnerControlService.prototype) as OwnerControlService;
    const userRepository = {
      findOne: jest.fn().mockResolvedValue(structure),
      save: jest.fn().mockResolvedValue(structure),
    };
    const notificationService = {
      createNotification: jest.fn().mockResolvedValue({ id: 1 }),
    };
    const emailService = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
      sendStructureRejectionEmail: jest.fn().mockResolvedValue(undefined),
    };

    (service as any).userRepository = userRepository;
    (service as any).notificationService = notificationService;
    (service as any).emailService = emailService;
    (service as any).logger = { warn: jest.fn(), log: jest.fn(), error: jest.fn() };
    (service as any).logOwnerBillingAction = jest.fn().mockResolvedValue(undefined);

    await service.approveStructure(99, { id: 7 });

    expect(userRepository.save).toHaveBeenCalled();
    expect(emailService.sendVerificationEmail).toHaveBeenCalledWith(structure.email);
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: structure.id,
        type: NotificationType.STRUCTURE_APPROVED,
      }),
    );
  });

  it('sends a rejection email and a structure rejection notification without sending verification email', async () => {
    const structure = Object.assign(new User(), {
      id: 100,
      email: 'structure-reject@example.com',
      role: UserRole.USER,
      approvalStatus: ApprovalStatus.PENDING_APPROVAL,
      emailVerified: false,
      isActive: false,
      username: 'Clinique Reject',
      legalName: 'Clinique Reject',
      name: 'Clinique Reject',
    });

    const service = Object.create(OwnerControlService.prototype) as OwnerControlService;
    const userRepository = {
      findOne: jest.fn().mockResolvedValue(structure),
      save: jest.fn().mockResolvedValue(structure),
    };
    const notificationService = {
      createNotification: jest.fn().mockResolvedValue({ id: 2 }),
    };
    const emailService = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
      sendStructureRejectionEmail: jest.fn().mockResolvedValue(undefined),
    };

    (service as any).userRepository = userRepository;
    (service as any).notificationService = notificationService;
    (service as any).emailService = emailService;
    (service as any).logger = { warn: jest.fn(), log: jest.fn(), error: jest.fn() };
    (service as any).logOwnerBillingAction = jest.fn().mockResolvedValue(undefined);

    await service.rejectStructure(100, { id: 8 }, 'Documents incomplets');

    expect(userRepository.save).toHaveBeenCalled();
    expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
    expect(emailService.sendStructureRejectionEmail).toHaveBeenCalledWith(
      structure.email,
      expect.objectContaining({
        username: structure.username,
        structureName: structure.legalName,
        rejectionReason: 'Documents incomplets',
      }),
    );
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: structure.id,
        type: NotificationType.STRUCTURE_REJECTED,
      }),
    );
  });
});
