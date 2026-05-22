// src/clinical-context/tests/clinical-context-freshness.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ClinicalContextFreshnessService } from '../services/clinical-context-freshness.service';

describe('ClinicalContextFreshnessService', () => {
  let service: ClinicalContextFreshnessService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ClinicalContextFreshnessService],
    }).compile();

    service = module.get<ClinicalContextFreshnessService>(
      ClinicalContextFreshnessService,
    );
  });

  describe('computeFreshness', () => {
    it('should mark recent live data as fresh', () => {
      const now = new Date();
      const recentSync = new Date(now.getTime() - 2 * 60000); // 2 minutes ago

      const result = service.computeFreshness(recentSync, null, 'live');

      expect(result.freshnessStatus).toBe('fresh');
      expect(result.isStale).toBe(false);
      expect(result.ageInMinutes).toBeLessThan(5);
    });

    it('should mark stale data (5-24h old)', () => {
      const now = new Date();
      const staleSync = new Date(now.getTime() - 12 * 60 * 60000); // 12 hours ago

      const result = service.computeFreshness(staleSync, null, 'live');

      expect(result.freshnessStatus).toBe('stale');
      expect(result.isStale).toBe(true);
      expect(result.isCriticalStale).toBe(false);
    });

    it('should mark critical stale data (> 24h old)', () => {
      const now = new Date();
      const criticalStale = new Date(now.getTime() - 48 * 60 * 60000); // 48 hours ago

      const result = service.computeFreshness(criticalStale, null, 'live');

      expect(result.freshnessStatus).toBe('critical_stale');
      expect(result.isStale).toBe(true);
      expect(result.isCriticalStale).toBe(true);
    });

    it('should mark offline data as stale', () => {
      const now = new Date();
      const oldCache = new Date(now.getTime() - 30 * 60000); // 30 minutes ago

      const result = service.computeFreshness(null, oldCache, 'offline');

      expect(result.freshnessStatus).toBe('stale');
      expect(result.source).toBe('offline');
    });
  });

  describe('getUIMessage', () => {
    it('should return null for fresh data', () => {
      const now = new Date();
      const recent = new Date(now.getTime() - 2 * 60000);
      const metadata = service.computeFreshness(recent, null, 'live');

      const message = service.getUIMessage(metadata);

      expect(message).toBeNull();
    });

    it('should return warning for stale data', () => {
      const now = new Date();
      const stale = new Date(now.getTime() - 12 * 60 * 60000);
      const metadata = service.computeFreshness(stale, null, 'live');

      const message = service.getUIMessage(metadata);

      expect(message).toContain('Contexte clinique mis à jour');
    });

    it('should return critical warning for critical stale data', () => {
      const now = new Date();
      const critical = new Date(now.getTime() - 48 * 60 * 60000);
      const metadata = service.computeFreshness(critical, null, 'live');

      const message = service.getUIMessage(metadata);

      expect(message).toContain('⚠️');
      expect(message).toContain('Synchronisation');
    });
  });

  describe('cache validity', () => {
    it('should validate fresh cache', () => {
      const now = new Date();
      const recentCache = new Date(now.getTime() - 2 * 60000); // 2 minutes ago

      const isValid = service.isCacheValid(recentCache);

      expect(isValid).toBe(true);
    });

    it('should invalidate old cache', () => {
      const now = new Date();
      const oldCache = new Date(now.getTime() - 10 * 60000); // 10 minutes ago

      const isValid = service.isCacheValid(oldCache);

      expect(isValid).toBe(false);
    });
  });

  describe('web indicator', () => {
    it('should provide web indicator for fresh data', () => {
      const now = new Date();
      const recent = new Date(now.getTime() - 2 * 60000);
      const metadata = service.computeFreshness(recent, null, 'live');

      const indicator = service.getWebIndicator(metadata);

      expect(indicator.badge).toBeNull();
      expect(indicator.color).toBe('default');
    });

    it('should provide web indicator for stale data', () => {
      const now = new Date();
      const stale = new Date(now.getTime() - 12 * 60 * 60000);
      const metadata = service.computeFreshness(stale, null, 'live');

      const indicator = service.getWebIndicator(metadata);

      expect(indicator.badge).toBe('⟳');
      expect(indicator.color).toBe('warning');
    });

    it('should provide web indicator for critical stale data', () => {
      const now = new Date();
      const critical = new Date(now.getTime() - 48 * 60 * 60000);
      const metadata = service.computeFreshness(critical, null, 'live');

      const indicator = service.getWebIndicator(metadata);

      expect(indicator.badge).toBe('⚠️');
      expect(indicator.color).toBe('error');
    });
  });

  describe('mobile indicator', () => {
    it('should provide mobile indicator for fresh data', () => {
      const now = new Date();
      const recent = new Date(now.getTime() - 2 * 60000);
      const metadata = service.computeFreshness(recent, null, 'live');

      const indicator = service.getMobileIndicator(metadata);

      expect(indicator.showIndicator).toBe(false);
      expect(indicator.severity).toBe('none');
    });

    it('should recommend refresh for critical stale', () => {
      const now = new Date();
      const critical = new Date(now.getTime() - 48 * 60 * 60000);
      const metadata = service.computeFreshness(critical, null, 'live');

      const indicator = service.getMobileIndicator(metadata);

      expect(indicator.shouldShowRefreshButton).toBe(true);
      expect(indicator.severity).toBe('critical');
    });
  });
});
