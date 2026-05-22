import { Injectable } from '@nestjs/common';

@Injectable()
export class TriageProjectionService {
  /**
   * Minimal triage projection helper.
   */
  pickRecentTriage(observations: Array<{ observationType: string; recordedAt: Date; payload: any }>) {
    const triage = observations.find((o) => o.observationType === 'TRIAGE');
    return triage ?? null;
  }
}
