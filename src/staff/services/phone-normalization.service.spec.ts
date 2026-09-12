import { BadRequestException } from '@nestjs/common';
import { PhoneNormalizationService } from './phone-normalization.service';

describe('PhoneNormalizationService', () => {
  let service: PhoneNormalizationService;

  beforeEach(() => {
    service = new PhoneNormalizationService();
  });

  it('conserve un numéro déjà E.164', () => {
    expect(service.normalize('+243976543210')).toBe('+243976543210');
  });

  it('convertit le préfixe international 00', () => {
    expect(service.normalize('00243976543210')).toBe('+243976543210');
  });

  it('normalise un numéro local congolais (RDC)', () => {
    expect(service.normalize('0976543210', 'CD')).toBe('+243976543210');
    expect(service.normalize('0976543210', 'RDC')).toBe('+243976543210');
  });

  it('normalise un numéro local belge', () => {
    expect(service.normalize('0476123456', 'BE')).toBe('+32476123456');
  });

  it('accepte un pays sous forme de nom complet', () => {
    expect(service.normalize('0612345678', 'France')).toBe('+33612345678');
  });

  it('nettoie espaces, tirets et parenthèses', () => {
    expect(service.normalize('+243 976-543 (210)')).toBe('+243976543210');
  });

  it('rejette un numéro invalide', () => {
    expect(() => service.normalize('abc')).toThrow(BadRequestException);
    expect(() => service.normalize('123', 'CD')).toThrow(BadRequestException);
  });

  it('rejette un numéro local sans pays par défaut', () => {
    expect(() => service.normalize('0976543210')).toThrow(BadRequestException);
  });

  it('tryNormalize retourne null au lieu de lever', () => {
    expect(service.tryNormalize('abc', 'CD')).toBeNull();
    expect(service.tryNormalize('0976543210', 'CD')).toBe('+243976543210');
  });

  it('détecte les identifiants téléphoniques', () => {
    expect(service.isPhoneLike('+243976543210')).toBe(true);
    expect(service.isPhoneLike('00243976543210')).toBe(true);
    expect(service.isPhoneLike('jean.dupont@hopital.com')).toBe(false);
  });
});
