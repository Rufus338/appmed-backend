import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SubscriptionExpirationScheduler } from '../subscription-expiration.scheduler';
import { SubscriptionService } from '../subscription.service';
import { Subscription } from '../subscription.entity';
import { NotificationLog } from '../notification-log.entity';
import { NotificationService } from '../../notification/notification.service';
import { TrackingService } from '../tracking.service';

describe('SubscriptionExpirationScheduler', () => {
  let scheduler: SubscriptionExpirationScheduler;
  let subscriptionService: jest.Mocked<SubscriptionService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SubscriptionExpirationScheduler,
        {
          provide: SubscriptionService,
          useValue: {
            processExpiredManualSubscriptions: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Subscription),
          useValue: {
            createQueryBuilder: jest.fn(() => ({
              leftJoinAndSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              orderBy: jest.fn().mockReturnThis(),
              getMany: jest.fn(async () => []),
            })),
          },
        },
        {
          provide: getRepositoryToken(NotificationLog),
          useValue: {
            find: jest.fn(async () => []),
            create: jest.fn((payload: any) => payload),
            save: jest.fn(async () => undefined),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            createNotification: jest.fn(async () => undefined),
          },
        },
        {
          provide: TrackingService,
          useValue: {
            record: jest.fn(async () => undefined),
            recordSubscriptionExpired: jest.fn(async () => undefined),
          },
        },
      ],
    }).compile();

    scheduler = module.get<SubscriptionExpirationScheduler>(
      SubscriptionExpirationScheduler,
    );
    subscriptionService = module.get(SubscriptionService);
  });

  it('should run scheduled expiration batch without throwing', async () => {
    subscriptionService.processExpiredManualSubscriptions.mockResolvedValue({
      checked: 3,
      downgraded: 2,
    });

    await expect(
      scheduler.handleExpiredManualSubscriptions(),
    ).resolves.toBeUndefined();

    expect(
      subscriptionService.processExpiredManualSubscriptions,
    ).toHaveBeenCalled();
  });

  it('should swallow scheduler errors to keep cron alive', async () => {
    subscriptionService.processExpiredManualSubscriptions.mockRejectedValue(
      new Error('db unavailable'),
    );

    await expect(
      scheduler.handleExpiredManualSubscriptions(),
    ).resolves.toBeUndefined();
  });

  it('should execute daily reminder cron without throwing', async () => {
    await expect(
      scheduler.handleSubscriptionExpiryReminders(),
    ).resolves.toBeUndefined();
  });
});
