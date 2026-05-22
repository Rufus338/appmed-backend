import { Injectable } from '@nestjs/common';

@Injectable()
export class ClinicalTerminologyService {
  private readonly aliases: Array<{
    pattern: RegExp;
    canonicalLabel: string;
    normalizedKey: string;
  }> = [
    {
      pattern:
        /^(hta|hypertension|hypertension arterielle|hypertension artérielle)$/i,
      canonicalLabel: 'Hypertension artérielle',
      normalizedKey: 'hypertension_arterielle',
    },
    {
      pattern: /^(diabete|diabète|diabete type 2|diabète type 2|dt2)$/i,
      canonicalLabel: 'Diabète',
      normalizedKey: 'diabete',
    },
    {
      pattern: /^(asthme)$/i,
      canonicalLabel: 'Asthme',
      normalizedKey: 'asthme',
    },
    {
      pattern: /^(drepanocytose|drépanocytose)$/i,
      canonicalLabel: 'Drépanocytose',
      normalizedKey: 'drepanocytose',
    },
    {
      pattern: /^(vih|hiv)$/i,
      canonicalLabel: 'VIH',
      normalizedKey: 'vih',
    },
  ];

  splitClinicalText(value?: string | null): string[] {
    if (!value) {
      return [];
    }

    return value
      .split(/\r?\n|;|,|•|\|/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .map((item) => item.replace(/^[\-–—*]+\s*/, '').trim())
      .filter((item) => item.length > 0);
  }

  canonicalizeTerm(value: string): {
    label: string;
    normalizedKey: string;
  } {
    const trimmed = value.trim();
    if (!trimmed) {
      return {
        label: value,
        normalizedKey: 'unknown',
      };
    }

    const alias = this.aliases.find((entry) => entry.pattern.test(trimmed));
    if (alias) {
      return {
        label: alias.canonicalLabel,
        normalizedKey: alias.normalizedKey,
      };
    }

    return {
      label: this.toSentenceCase(trimmed),
      normalizedKey: this.normalizeKey(trimmed),
    };
  }

  normalizeKey(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 255);
  }

  dedupeTerms(values: string[]): string[] {
    const seen = new Set<string>();
    const output: string[] = [];

    for (const value of values) {
      const { label, normalizedKey } = this.canonicalizeTerm(value);
      if (!normalizedKey || seen.has(normalizedKey)) {
        continue;
      }
      seen.add(normalizedKey);
      output.push(label);
    }

    return output;
  }

  private toSentenceCase(value: string): string {
    if (!value) {
      return value;
    }

    return value.charAt(0).toUpperCase() + value.slice(1);
  }
}
