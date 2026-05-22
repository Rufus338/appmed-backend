import { Injectable } from '@nestjs/common';

@Injectable()
export class AlertProjectionService {
  /**
   * Minimal alerts builder. Returns empty list initially.
   */
  buildAlerts(params: { activeFacts: any[]; latestVitals?: any }) {
    // Placeholder: actual rules live in ClinicalAlertService
    return [] as any[];
  }
}
