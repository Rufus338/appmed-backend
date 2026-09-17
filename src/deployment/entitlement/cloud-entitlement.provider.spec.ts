// src/deployment/entitlement/cloud-entitlement.provider.spec.ts
// Non-régression SaaS: les droits CLOUD doivent rester identiques aux plans.
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PlanConfigCloudEntitlementProvider } from './cloud-entitlement.provider';
import { EntitlementModule } from './entitlement.types';
import {
  Subscription,
  SubscriptionStatus,
} from '../../subscription/subscription.entity';

describe('PlanConfigCloudEntitlementProvider (non-régression SaaS)', () => {
  let provider: PlanConfigCloudEntitlementProvider;
  let repo: { findOne: jest.Mock };

  const mount = async (subscription: unknown) => {
    repo = { findOne: jest.fn().mockResolvedValue(subscription) };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlanConfigCloudEntitlementProvider,
        { provide: getRepositoryToken(Subscription), useValue: repo },
      ],
    }).compile();
    provider = module.get<PlanConfigCloudEntitlementProvider>(
      PlanConfigCloudEntitlementProvider,
    );
  };

  const plan = (planType: string, status = SubscriptionStatus.ACTIVE) =>
    ({ planType, status }) as Subscription;

  it('FREE: limites et features inchangées', async () => {
    await mount(plan('free'));

    const limits = await provider.getLimits(1);
    const features = await provider.getFeatures(1);

    expect(limits[EntitlementModule.STAFF]).toBe(2);
    expect(limits[EntitlementModule.PATIENTS]).toBe(20);
    expect(limits[EntitlementModule.CONSULTATIONS]).toBe(30);
    expect(limits[EntitlementModule.HOSPITALIZATIONS]).toBe(0);
    expect(limits[EntitlementModule.SURGERIES]).toBe(0);
    expect(limits[EntitlementModule.FOLLOWUPS]).toBe(0);
    expect(features.schedule).toBe(false);
    expect(features.reports).toBe(false);
    expect((await provider.getAiAllowance(1)).includedRequests).toBe(5);
  });

  it('STARTER: limites et IA inchangées', async () => {
    await mount(plan('starter'));

    const limits = await provider.getLimits(1);

    expect(limits[EntitlementModule.STAFF]).toBe(10);
    expect(limits[EntitlementModule.PATIENTS]).toBe(120);
    expect(limits[EntitlementModule.CONSULTATIONS]).toBe(200);
    expect(limits[EntitlementModule.HOSPITALIZATIONS]).toBe(100);
    expect(limits[EntitlementModule.SURGERIES]).toBe(50);
    expect(limits[EntitlementModule.FOLLOWUPS]).toBe(100);
    expect((await provider.getAiAllowance(1)).includedRequests).toBe(100);
  });

  it('PROFESSIONAL: schedule/reports/IA inchangés', async () => {
    await mount(plan('professional'));

    const limits = await provider.getLimits(1);
    const features = await provider.getFeatures(1);

    expect(limits[EntitlementModule.STAFF]).toBe(50);
    expect(limits[EntitlementModule.PATIENTS]).toBe(300);
    expect(limits[EntitlementModule.CONSULTATIONS]).toBe(500);
    expect(features.schedule).toBe(true);
    expect(features.reports).toBe(true);
    expect((await provider.getAiAllowance(1)).includedRequests).toBe(250);
  });

  it('PRO_PLUS: quotas intensifs inchangés', async () => {
    await mount(plan('pro_plus'));

    const limits = await provider.getLimits(1);

    expect(limits[EntitlementModule.STAFF]).toBe(150);
    expect(limits[EntitlementModule.PATIENTS]).toBe(600);
    expect(limits[EntitlementModule.CONSULTATIONS]).toBe(1000);
    expect((await provider.getAiAllowance(1)).includedRequests).toBe(500);
  });

  it('ENTERPRISE: illimité (-1) inchangé', async () => {
    await mount(plan('enterprise'));

    const limits = await provider.getLimits(1);

    for (const module of Object.values(EntitlementModule)) {
      expect(limits[module]).toBe(-1);
    }
    expect((await provider.getFeatures(1)).ai).toBe(true);
  });

  it('abonnement expiré: écriture refusée', async () => {
    await mount(plan('professional', SubscriptionStatus.EXPIRED));

    expect(await provider.isWriteAllowed(1)).toBe(false);
    expect((await provider.getAiAllowance(1)).enabled).toBe(false);
  });

  it('période d’essai: écriture autorisée', async () => {
    await mount(plan('free', SubscriptionStatus.TRIALING));

    expect(await provider.isWriteAllowed(1)).toBe(true);
  });

  it('aucun abonnement: repli sur la config FREE (hôpital legacy)', async () => {
    await mount(null);

    const limits = await provider.getLimits(1);

    expect(limits[EntitlementModule.STAFF]).toBe(2);
    expect(await provider.isWriteAllowed(1)).toBe(true);
  });
});
