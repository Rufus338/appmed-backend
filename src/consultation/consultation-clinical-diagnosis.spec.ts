import { ConsultationService } from './consultation.service';
import { DiagnosisEncounterType } from '../clinical-diagnosis/enums/clinical-diagnosis.enums';

/**
 * Vérifie la passerelle consultation → diagnostic normalisé :
 * feature flag, non-blocage, et propagation du tenant résolu côté serveur.
 */
describe('ConsultationService — intégration diagnostic normalisé', () => {
  let service: any;
  let clinicalDiagnosisService: any;
  let featureFlags: any;

  beforeEach(() => {
    service = Object.create(ConsultationService.prototype);
    service.logger = { error: jest.fn(), warn: jest.fn(), log: jest.fn() };
    clinicalDiagnosisService = {
      replaceForEncounter: jest.fn().mockResolvedValue({ created: 1 }),
    };
    featureFlags = { isEnabled: jest.fn().mockReturnValue(false) };
    service.clinicalDiagnosisService = clinicalDiagnosisService;
    service.featureFlags = featureFlags;
  });

  const params = {
    userId: 7,
    patientId: 100,
    encounterId: 55,
    departmentId: 3,
    practitionerMembershipId: 'mem-1',
    diagnosedAt: new Date('2026-01-10T08:00:00Z'),
    diagnoses: [{ label: 'Paludisme' }],
  };

  it('ne fait rien quand le feature flag est désactivé', async () => {
    await service.syncClinicalDiagnoses(params);

    expect(clinicalDiagnosisService.replaceForEncounter).not.toHaveBeenCalled();
  });

  it('écrit dans la transaction de la rencontre quand le flag est actif', async () => {
    featureFlags.isEnabled.mockReturnValue(true);
    const manager = { getRepository: jest.fn() };

    await service.syncClinicalDiagnoses({ ...params, manager });

    expect(clinicalDiagnosisService.replaceForEncounter).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 7,
        patientId: 100,
        encounterType: DiagnosisEncounterType.CONSULTATION,
        encounterId: 55,
        manager,
      }),
    );
  });

  it('ne fait rien si aucun diagnostic structuré n’est fourni', async () => {
    featureFlags.isEnabled.mockReturnValue(true);

    await service.syncClinicalDiagnoses({ ...params, diagnoses: [] });

    expect(clinicalDiagnosisService.replaceForEncounter).not.toHaveBeenCalled();
  });

  it('ne bloque jamais la consultation si la normalisation échoue', async () => {
    featureFlags.isEnabled.mockReturnValue(true);
    clinicalDiagnosisService.replaceForEncounter.mockRejectedValueOnce(
      new Error('boom'),
    );

    await expect(service.syncClinicalDiagnoses(params)).resolves.toBeUndefined();
    expect(service.logger.error).toHaveBeenCalled();
  });
});
