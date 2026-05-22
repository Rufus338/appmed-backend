// src/clinical-context/services/clinical-context-freshness.service.ts
import { Injectable, Logger } from '@nestjs/common';

export type FreshnessStatus = 'fresh' | 'stale' | 'critical_stale';
export type DataSource = 'live' | 'cache' | 'offline';

export interface FreshnessMetadata {
  lastServerSyncAt: Date | null;
  cachedAt: Date | null;
  ageInMinutes: number;
  freshnessStatus: FreshnessStatus;
  source: DataSource;
  isStale: boolean;
  isCriticalStale: boolean;
}

/**
 * FRESHNESS ENTERPRISE LAYER
 * ===========================
 * Automatically computes and tracks data freshness for clinical context.
 * Provides non-blocking visibility into data age and source.
 *
 * Freshness Rules (minutes):
 * - < 5 min   => fresh (live/recent cache)
 * - 5-1440    => stale (needs refresh, but safe)
 * - > 1440    => critical_stale (> 24h, recommend refresh)
 *
 * UI Behavior:
 * - fresh: No indicator
 * - stale: Subtle warning badge
 * - critical_stale: Prominent warning + refresh button
 *
 * IMPORTANT: Never blocks clinical workflows
 */
@Injectable()
export class ClinicalContextFreshnessService {
  private readonly logger = new Logger(ClinicalContextFreshnessService.name);

  private readonly FRESH_THRESHOLD_MINUTES = 5;
  private readonly STALE_THRESHOLD_MINUTES = 1440; // 24 hours

  /**
   * Computes freshness metadata for clinical context
   */
  computeFreshness(
    lastServerSyncAt: Date | null,
    cachedAt: Date | null,
    source: DataSource,
  ): FreshnessMetadata {
    const now = new Date();

    let ageInMinutes = 0;
    let freshnessStatus: FreshnessStatus = 'fresh';

    if (source === 'live' && lastServerSyncAt) {
      // Live data: age is time since server sync
      ageInMinutes = Math.floor(
        (now.getTime() - lastServerSyncAt.getTime()) / 60000,
      );
      freshnessStatus = this.determineFreshnessStatus(ageInMinutes);
    } else if (source === 'cache' && cachedAt) {
      // Cached data: age is time since cache write
      ageInMinutes = Math.floor((now.getTime() - cachedAt.getTime()) / 60000);
      freshnessStatus = this.determineFreshnessStatus(ageInMinutes);
    } else if (source === 'offline') {
      // Offline data: mark as stale but usable
      ageInMinutes = cachedAt
        ? Math.floor((now.getTime() - cachedAt.getTime()) / 60000)
        : 999999;
      freshnessStatus = 'stale';
    }

    const isStale = freshnessStatus !== 'fresh';
    const isCriticalStale = freshnessStatus === 'critical_stale';

    return {
      lastServerSyncAt,
      cachedAt,
      ageInMinutes,
      freshnessStatus,
      source,
      isStale,
      isCriticalStale,
    };
  }

  /**
   * Determines freshness status based on age in minutes
   */
  private determineFreshnessStatus(ageInMinutes: number): FreshnessStatus {
    if (ageInMinutes < this.FRESH_THRESHOLD_MINUTES) {
      return 'fresh';
    } else if (ageInMinutes < this.STALE_THRESHOLD_MINUTES) {
      return 'stale';
    } else {
      return 'critical_stale';
    }
  }

  /**
   * Generates localized UI message for freshness status
   */
  getUIMessage(metadata: FreshnessMetadata): string | null {
    const formatTime = (minutes: number): string => {
      if (minutes < 1) return "à l'instant";
      if (minutes < 60) return `${minutes} min`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}h`;
      const days = Math.floor(hours / 24);
      return `${days}j`;
    };

    const age = formatTime(metadata.ageInMinutes);

    switch (metadata.freshnessStatus) {
      case 'fresh':
        return null; // No message needed

      case 'stale':
        return `Contexte clinique mis à jour il y a ${age}`;

      case 'critical_stale':
        return `⚠️ Données cliniques anciennes (${age}). Recommande la synchronisation.`;

      default:
        return null;
    }
  }

  /**
   * Determines if a refresh should be recommended to user
   */
  shouldRecommendRefresh(metadata: FreshnessMetadata): boolean {
    return metadata.isCriticalStale;
  }

  /**
   * Determines if refresh is critical (UI-blocking equivalent)
   * In our fail-open design, NEVER blocks, but flag for UX
   */
  isRefreshCritical(metadata: FreshnessMetadata): boolean {
    return metadata.isCriticalStale && metadata.source === 'offline';
  }

  /**
   * Computes cache invalidation deadline
   * After this point, fresh cache should be considered stale
   */
  getCacheInvalidationDeadline(cachedAt: Date): Date {
    const deadline = new Date(cachedAt);
    deadline.setMinutes(deadline.getMinutes() + this.FRESH_THRESHOLD_MINUTES);
    return deadline;
  }

  /**
   * Determines if cache is still valid for fresh display
   */
  isCacheValid(cachedAt: Date): boolean {
    const deadline = this.getCacheInvalidationDeadline(cachedAt);
    return new Date() < deadline;
  }

  /**
   * Logs freshness metrics for observability
   */
  logFreshnessMetrics(
    patientId: number,
    metadata: FreshnessMetadata,
    contextVersion: string,
  ): void {
    this.logger.debug(`Freshness computed: patient=${patientId}`, {
      status: metadata.freshnessStatus,
      ageMinutes: metadata.ageInMinutes,
      source: metadata.source,
      version: contextVersion,
    });
  }

  /**
   * Web-specific: Provides freshness indicator for React UI
   */
  getWebIndicator(metadata: FreshnessMetadata): {
    badge: string | null;
    color: 'default' | 'warning' | 'error';
    tooltip: string | null;
  } {
    const message = this.getUIMessage(metadata);

    switch (metadata.freshnessStatus) {
      case 'fresh':
        return { badge: null, color: 'default', tooltip: null };

      case 'stale':
        return {
          badge: '⟳',
          color: 'warning',
          tooltip: message,
        };

      case 'critical_stale':
        return {
          badge: '⚠️',
          color: 'error',
          tooltip: message,
        };

      default:
        return { badge: null, color: 'default', tooltip: null };
    }
  }

  /**
   * Mobile-specific: Provides freshness for Flutter widgets
   */
  getMobileIndicator(metadata: FreshnessMetadata): {
    showIndicator: boolean;
    severity: 'none' | 'warning' | 'critical';
    message: string | null;
    shouldShowRefreshButton: boolean;
  } {
    const message = this.getUIMessage(metadata);

    switch (metadata.freshnessStatus) {
      case 'fresh':
        return {
          showIndicator: false,
          severity: 'none',
          message: null,
          shouldShowRefreshButton: false,
        };

      case 'stale':
        return {
          showIndicator: true,
          severity: 'warning',
          message,
          shouldShowRefreshButton: false,
        };

      case 'critical_stale':
        return {
          showIndicator: true,
          severity: 'critical',
          message,
          shouldShowRefreshButton: true,
        };

      default:
        return {
          showIndicator: false,
          severity: 'none',
          message: null,
          shouldShowRefreshButton: false,
        };
    }
  }
}
