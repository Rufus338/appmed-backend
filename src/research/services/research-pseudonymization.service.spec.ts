import { BadRequestException } from '@nestjs/common';
import { ResearchPseudonymizationService } from './research-pseudonymization.service';

describe('ResearchPseudonymizationService', () => {
  const secret = 'un-secret-de-test-suffisamment-long-1234';

  function build(secretValue: string | null = secret) {
    const configService = {
      get: jest.fn().mockImplementation((key: string) =>
        key === 'RESEARCH_PSEUDONYMIZATION_SECRET' ? secretValue : undefined,
      ),
    } as any;
    return new ResearchPseudonymizationService(configService);
  }

  it('produit un pseudonyme déterministe pour un même hôpital et un même patient', () => {
    const service = build();

    const first = service.pseudonymizePatient(7, 123);
    const second = service.pseudonymizePatient(7, 123);

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });

  it('ne produit JAMAIS le même pseudonyme entre deux hôpitaux', () => {
    const service = build();

    expect(service.pseudonymizePatient(7, 123)).not.toBe(
      service.pseudonymizePatient(8, 123),
    );
  });

  it('produit des pseudonymes distincts pour deux patients du même hôpital', () => {
    const service = build();

    expect(service.pseudonymizePatient(7, 123)).not.toBe(
      service.pseudonymizePatient(7, 124),
    );
  });

  it('décale les dates de façon déterministe et bornée (± 14 jours)', () => {
    const service = build();
    const date = new Date('2026-03-10T00:00:00Z');

    const shiftedA = service.shiftDate(7, 123, date);
    const shiftedB = service.shiftDate(7, 123, date);

    expect(shiftedA.toISOString()).toBe(shiftedB.toISOString());
    const days = Math.round(
      (shiftedA.getTime() - date.getTime()) / (24 * 3600 * 1000),
    );
    expect(Math.abs(days)).toBeLessThanOrEqual(14);
  });

  it('détecte les identifiants directs, même imbriqués', () => {
    const service = build();

    expect(service.containsDirectIdentifiers({ filters: { nom: 'Doe' } })).toBe(true);
    expect(service.containsDirectIdentifiers({ telephone: '0810000000' })).toBe(true);
    expect(service.containsDirectIdentifiers({ first_name: 'Jane' })).toBe(true);
    expect(service.containsDirectIdentifiers({ ageMin: 18, gender: 'female' })).toBe(
      false,
    );
  });

  it('refuse une spec contenant un champ de scope (tenantId/userId/structureId)', () => {
    const service = build();

    expect(() => service.assertNoDirectIdentifiers({ tenantId: 999 })).toThrow(
      BadRequestException,
    );
    expect(() => service.assertNoDirectIdentifiers({ userId: 1 })).toThrow(
      BadRequestException,
    );
    expect(() => service.assertNoDirectIdentifiers({ structureId: 'x' })).toThrow(
      BadRequestException,
    );
  });

  it('hash la spec différemment selon l’hôpital', () => {
    const service = build();
    const spec = { dimension: 'DIAGNOSIS', ageMin: 18 };

    expect(service.hashSpec(7, spec)).not.toBe(service.hashSpec(8, spec));
    expect(service.hashSpec(7, spec)).toBe(service.hashSpec(7, { ...spec }));
  });

  it('échoue explicitement si le secret maître est absent', () => {
    const previous = process.env.RESEARCH_PSEUDONYMIZATION_SECRET;
    delete process.env.RESEARCH_PSEUDONYMIZATION_SECRET;
    try {
      const service = build(null);
      expect(() => service.pseudonymizePatient(7, 1)).toThrow(BadRequestException);
    } finally {
      if (previous !== undefined) {
        process.env.RESEARCH_PSEUDONYMIZATION_SECRET = previous;
      }
    }
  });
});
