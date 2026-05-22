import { Injectable } from '@nestjs/common';

@Injectable()
export class VitalsProjectionService {
  /**
   * Minimal projection: select vitals fields and compute summary.
   */
  pickLatestVitals(observations: Array<{ recordedAt: Date; payload: any; sourceType?: string; sourceId?: string }>) {
    if (!observations || observations.length === 0) return null;
    const latest = observations
      .slice()
      .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0]!;
    if (!latest) return null;

    return {
      vitals: latest.payload,
      recordedAt: latest.recordedAt,
      sourceType: latest.sourceType ?? null,
      sourceId: latest.sourceId ?? null,
      summary: 'Signes vitaux',
    };
  }
}
