import { Injectable } from '@nestjs/common';

@Injectable()
export class ProblemProjectionService {
  /**
   * Minimal problem projection derived from PatientClinicalFact projections.
   */
  buildProblemList(facts: Array<{ category: string; normalizedKey: string; label: string }>) {
    return facts
      .filter((f) => f && f.category !== 'ALLERGY')
      .map((f) => ({ label: f.label, normalizedKey: f.normalizedKey, category: f.category }));
  }
}
