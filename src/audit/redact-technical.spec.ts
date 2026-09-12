import { AuditController } from './audit.controller';

/**
 * 🖥️ Vérifie que la projection IT (`redactForTechnical`) ne laisse fuiter
 * ni PHI ni données financières, mais conserve le nécessaire d'enquête.
 */
describe('AuditController — projection technique IT', () => {
  const controller = new AuditController({} as any, {} as any);

  it('masque les données patient et financières, retire old/new values', () => {
    const items = [
      {
        id: '1',
        action: 'READ',
        resourceType: 'PATIENT',
        module: 'patient',
        endpoint: '/patients/42',
        httpMethod: 'GET',
        success: true,
        containsSensitiveData: true,
        identityId: 'id-actor',
        membershipId: 'mem-1',
        resourceId: 42,
        oldValues: { nom: 'Dupont', diagnostic: 'X' },
        newValues: { nom: 'Martin' },
        metadata: {
          patientName: 'Jean Dupont',
          telephone: '+243...',
          amount: 1000,
          endpoint: '/patients/42',
        },
        createdAt: new Date(),
      },
      {
        id: '2',
        action: 'LOGIN',
        resourceType: 'SYSTEM',
        module: 'auth',
        endpoint: '/auth/login',
        httpMethod: 'POST',
        success: false,
        containsSensitiveData: false,
        identityId: 'id-actor-2',
        membershipId: 'mem-2',
        resourceId: 7,
        metadata: { password: 'secret', token: 'abc', ip: '1.2.3.4' },
        createdAt: new Date(),
      },
    ];

    const redacted = (controller as any).redactForTechnical(items);

    // Patient : valeurs avant/après omises, identifiant masqué, métadonnées PHI retirées
    expect(redacted[0].oldValues).toBeUndefined();
    expect(redacted[0].newValues).toBeUndefined();
    expect(redacted[0].resourceId).toBeNull();
    expect(redacted[0].metadata.patientName).toBeUndefined();
    expect(redacted[0].metadata.telephone).toBeUndefined();
    expect(redacted[0].metadata.amount).toBeUndefined();
    // Conservé pour l'enquête technique
    expect(redacted[0].endpoint).toBe('/patients/42');
    expect(redacted[0].identityId).toBe('id-actor');

    // Système : secrets retirés, IP conservée, resourceId visible
    expect(redacted[1].metadata.password).toBeUndefined();
    expect(redacted[1].metadata.token).toBeUndefined();
    expect(redacted[1].metadata.ip).toBe('1.2.3.4');
    expect(redacted[1].resourceId).toBe(7);
  });

  it('gère une liste vide', () => {
    expect((controller as any).redactForTechnical([])).toEqual([]);
    expect((controller as any).redactForTechnical(undefined)).toEqual([]);
  });
});
