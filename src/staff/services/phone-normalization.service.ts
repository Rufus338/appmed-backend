import { Injectable, BadRequestException } from '@nestjs/common';

/**
 * 🌍 PhoneNormalizationService
 *
 * Normalise un numéro de téléphone vers le format canonique E.164.
 * Implémentation sans dépendance externe (le projet n'embarque pas
 * libphonenumber-js) : suffisant pour les formats locaux des pays supportés.
 *
 * Règles:
 * - "+243976543210"   → conservé
 * - "00243976543210"  → "+243976543210"
 * - "0976543210" (CD) → "+243976543210"  (indicatif pays par défaut)
 * - "0476123456" (BE) → "+32476123456"
 *
 * ⚠️ Évolution possible: remplacer par libphonenumber-js si un jour ajouté
 *    aux dépendances (meilleure couverture internationale/portabilité).
 */
@Injectable()
export class PhoneNormalizationService {
  /** Indicatif téléphonique par code pays ISO-3166 alpha-2 */
  private readonly DIAL_CODES: Record<string, string> = {
    CD: '243', // RD Congo
    CG: '242',
    BE: '32',
    FR: '33',
    CM: '237',
    CI: '225',
    SN: '221',
    ML: '223',
    BF: '226',
    NE: '227',
    TG: '228',
    BJ: '229',
    GA: '241',
    TD: '235',
    CF: '236',
    RW: '250',
    BI: '257',
    UG: '256',
    TZ: '255',
    KE: '254',
    NG: '234',
    GH: '233',
    ZA: '27',
    MA: '212',
    DZ: '213',
    TN: '216',
    EG: '20',
    US: '1',
    CA: '1',
    GB: '44',
    DE: '49',
    ES: '34',
    IT: '39',
    NL: '31',
    PT: '351',
    CH: '41',
    LU: '352',
  };

  /**
   * Résout un pays (nom, code alpha-2 ou code déjà numérique) vers un indicatif.
   */
  resolveDialCode(country?: string): string | undefined {
    if (!country) return undefined;
    const raw = country.trim();
    if (/^\+\d{1,4}$/.test(raw)) return raw.substring(1);
    if (/^\d{1,4}$/.test(raw) && raw.length <= 4 && raw.length >= 1) {
      // Accepte directement un indicatif numérique
      return raw;
    }
    const upper = raw.toUpperCase();
    if (this.DIAL_CODES[upper]) return this.DIAL_CODES[upper];

    // Tolérance sur les libellés complets fréquents
    const aliases: Record<string, string> = {
      'RD CONGO': 'CD',
      'RDC': 'CD',
      'CONGO': 'CG',
      'CONGO-BRAZZAVILLE': 'CG',
      'BELGIQUE': 'BE',
      'BELGIUM': 'BE',
      'FRANCE': 'FR',
      'CAMEROUN': 'CM',
      'CAMEROON': 'CM',
      "COTE D'IVOIRE": 'CI',
      'IVORY COAST': 'CI',
      SENEGAL: 'SN',
      'ÉTATS-UNIS': 'US',
      'ETATS-UNIS': 'US',
      'UNITED STATES': 'US',
      'UNITED KINGDOM': 'GB',
      'ROYAUME-UNI': 'GB',
    };
    const alias = aliases[upper];
    return alias ? this.DIAL_CODES[alias] : undefined;
  }

  /**
   * Normalise un numéro vers E.164.
   *
   * @param raw            Numéro saisi
   * @param defaultCountry Pays par défaut (code ISO, nom, ou indicatif)
   * @throws BadRequestException si le numéro est invalide ou non résolvable
   */
  normalize(raw: string, defaultCountry?: string): string {
    if (!raw || typeof raw !== 'string') {
      throw new BadRequestException('Numéro de téléphone requis');
    }

    // Nettoyage: espaces, tirets, points, parenthèses
    let value = raw.replace(/[\s\-().]/g, '');

    // Préfixe international 00 → +
    if (value.startsWith('00')) {
      value = `+${value.substring(2)}`;
    }

    if (!value.startsWith('+')) {
      const dialCode = this.resolveDialCode(defaultCountry);
      if (!dialCode) {
        throw new BadRequestException(
          `Numéro "${raw}" sans indicatif international et pays par défaut inconnu`,
        );
      }
      // Retirer un éventuel 0 national
      const national = value.startsWith('0') ? value.replace(/^0+/, '') : value;
      value = `+${dialCode}${national}`;
    }

    if (!/^\+[1-9]\d{6,14}$/.test(value)) {
      throw new BadRequestException(`Numéro de téléphone invalide: "${raw}"`);
    }

    return value;
  }

  /**
   * Version non bloquante: retourne null si non normalisable.
   */
  tryNormalize(raw?: string, defaultCountry?: string): string | null {
    if (!raw) return null;
    try {
      return this.normalize(raw, defaultCountry);
    } catch {
      return null;
    }
  }

  /**
   * Détecte grossièrement si une chaîne ressemble à un identifiant téléphone
   * (utile pour distinguer email vs téléphone dans le login unifié).
   */
  isPhoneLike(identifier: string): boolean {
    if (!identifier) return false;
    const value = identifier.replace(/[\s\-().]/g, '');
    return value.startsWith('+') || value.startsWith('00') || /^\d{7,15}$/.test(value);
  }
}
