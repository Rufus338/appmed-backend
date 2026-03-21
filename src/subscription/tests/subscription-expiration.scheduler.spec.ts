import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SubscriptionExpirationScheduler } from '../subscription-expiration.scheduler';
import { SubscriptionService } from '../subscription.service';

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
});
