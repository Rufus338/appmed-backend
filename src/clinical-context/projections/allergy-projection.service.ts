import { Injectable } from '@nestjs/common';

@Injectable()
export class AllergyProjectionService {
  /**
   * Return a normalized allergy list from structured facts + legacy text.
   * Implementation intentionally minimal — will be expanded in later waves.
   */
  buildAllergies(structuredAllergies: string[], legacyAllergyLabels: string[]) {
    const seen = new Set<string>();
    const out: string[] = [];

    for (const a of [...structuredAllergies, ...legacyAllergyLabels]) {
      if (!a) continue;
      const key = a.toLowerCase().trim();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(a);
    }

    return out;
  }
}
