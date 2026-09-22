import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ClinicalDiagnosisService } from './clinical-diagnosis.service';
import { ClinicalDiagnosis } from './clinical-diagnosis.entity';
import { DiagnosisNormalizerService } from './diagnosis-normalizer.service';
import {
  DiagnosisCertainty,
  DiagnosisClinicalStatus,
  DiagnosisEncounterType,
  DiagnosisMappingStatus,
  DiagnosisRecordStatus,
  DiagnosisRole,
} from './enums/clinical-diagnosis.enums';

describe('ClinicalDiagnosisService', () => {
  let service: ClinicalDiagnosisService;
  let repo: any;
  let dictionaryRepository: any;
  let normalizer: any;

  const baseInput = {
    tenantId: 7,
    patientId: 100,
    encounterType: DiagnosisEncounterType.CONSULTATION,
    encounterId: 55,
    diagnosedAt: new Date('2026-01-10T08:00:00Z'),
  };

  beforeEach(() => {
    repo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      createQueryBuilder: jest.fn(),
    };
    dictionaryRepository = {
      // Préchargement batch (In(ids)) : retourne [] par défaut pour laisser les
      // tests retomber sur le findOne mocké (comportement équivalent).
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };
    normalizer = {
      resolve: jest.fn().mockResolvedValue({
        dictionaryId: null,
        cim10Code: null,
        label: 'Paludisme grave probable',
        normalizedKey: 'paludisme_grave_probable',
        mappingStatus: DiagnosisMappingStatus.UNMAPPED,
        confidence: null,
        suggestions: [],
      }),
    };

    service = new ClinicalDiagnosisService(
      repo,
      dictionaryRepository,
      normalizer as unknown as DiagnosisNormalizerService,
    );
  });

  it('ne fait rien si la liste de diagnostics est vide (jamais de purge)', async () => {
    const result = await service.replaceForEncounter({
      ...baseInput,
      diagnoses: [],
    });

    expect(result).toEqual({ created: 0, superseded: 0, items: [] });
    expect(repo.save).not.toHaveBeenCalled();
    expect(repo.find).not.toHaveBeenCalled();
  });

  it('insère un diagnostic non mappé en conservant le texte original', async () => {
    const result = await service.replaceForEncounter({
      ...baseInput,
      diagnoses: [{ label: 'Paludisme grave probable' }],
    });

    expect(result.created).toBe(1);
    const created = repo.save.mock.calls[0][0][0];
    expect(created.origin).toBe('Paludisme grave probable');
    expect(created.normalizedKey).toBe('paludisme_grave_probable');
    expect(created.mappingStatus).toBe(DiagnosisMappingStatus.UNMAPPED);
    expect(created.recordStatus).toBe(DiagnosisRecordStatus.CURRENT);
    expect(created.versionGroupId).toBeTruthy();
  });

  it('passe le courant en SUPERSEDED et hérite du versionGroupId à identité égale', async () => {
    const existing = {
      id: 1,
      tenantId: 7,
      encounterType: DiagnosisEncounterType.CONSULTATION,
      encounterId: 55,
      dictionaryId: 10,
      normalizedKey: 'paludisme',
      role: DiagnosisRole.PRINCIPAL,
      recordStatus: DiagnosisRecordStatus.CURRENT,
      versionGroupId: 'V1',
    } as ClinicalDiagnosis;
    repo.find.mockResolvedValueOnce([existing]);
    dictionaryRepository.findOne.mockResolvedValueOnce({
      id: 10,
      userId: null,
      label: 'Paludisme',
      labelNormalise: 'paludisme',
      cim10Code: 'B54',
    });

    const result = await service.replaceForEncounter({
      ...baseInput,
      diagnoses: [{ label: 'Paludisme', dictionaryId: 10 }],
    });

    expect(result.superseded).toBe(1);
    expect(existing.recordStatus).toBe(DiagnosisRecordStatus.SUPERSEDED);

    const created = repo.save.mock.calls[1][0][0];
    expect(created.supersedesDiagnosisId).toBe(1);
    expect(created.versionGroupId).toBe('V1');
    expect(created.mappingStatus).toBe(DiagnosisMappingStatus.MANUAL_SELECTED);
    expect(created.cim10Code).toBe('B54');
    expect(created.origin).toBe('Paludisme');
  });

  it('démarre un nouveau versionGroupId quand le rôle change', async () => {
    const existing = {
      id: 1,
      tenantId: 7,
      encounterType: DiagnosisEncounterType.CONSULTATION,
      encounterId: 55,
      dictionaryId: 10,
      normalizedKey: 'paludisme',
      role: DiagnosisRole.PRINCIPAL,
      recordStatus: DiagnosisRecordStatus.CURRENT,
      versionGroupId: 'V1',
    } as ClinicalDiagnosis;
    repo.find.mockResolvedValueOnce([existing]);
    dictionaryRepository.findOne.mockResolvedValueOnce({
      id: 10,
      userId: null,
      label: 'Paludisme',
      labelNormalise: 'paludisme',
      cim10Code: 'B54',
    });

    await service.replaceForEncounter({
      ...baseInput,
      diagnoses: [
        { label: 'Paludisme', dictionaryId: 10, role: DiagnosisRole.COMPLICATION },
      ],
    });

    const created = repo.save.mock.calls[1][0][0];
    expect(created.supersedesDiagnosisId).toBeNull();
    expect(created.versionGroupId).not.toBe('V1');
  });

  it('refuse un dictionaryId appartenant à une autre structure', async () => {
    dictionaryRepository.findOne.mockResolvedValueOnce({
      id: 10,
      userId: 999,
      label: 'Paludisme',
      labelNormalise: 'paludisme',
    });

    await expect(
      service.replaceForEncounter({
        ...baseInput,
        diagnoses: [{ label: 'Paludisme', dictionaryId: 10 }],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  describe('mapToDictionary (revue humaine)', () => {
    it('refuse un diagnostic d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 999 });

      await expect(service.mapToDictionary(1, 10, 7)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('marque REVIEWED et fige le code CIM-10', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 7 });
      dictionaryRepository.findOne.mockResolvedValueOnce({
        id: 10,
        userId: null,
        label: 'Paludisme',
        cim10Code: 'B54',
      });

      const updated = await service.mapToDictionary(1, 10, 7);

      expect(updated.mappingStatus).toBe(DiagnosisMappingStatus.REVIEWED);
      expect(updated.confidence).toBe(100);
      expect(updated.cim10Code).toBe('B54');
    });

    it('refuse une entrée du référentiel d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 7 });
      dictionaryRepository.findOne.mockResolvedValueOnce({
        id: 10,
        userId: 999,
        label: 'Paludisme',
      });

      await expect(service.mapToDictionary(1, 10, 7)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('échoue si l’entrée du référentiel est introuvable', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 7 });
      dictionaryRepository.findOne.mockResolvedValueOnce(null);

      await expect(service.mapToDictionary(1, 10, 7)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('updateClinicalStatus', () => {
    it('positionne resolvedAt lors du passage à RESOLVED', async () => {
      const row = {
        id: 1,
        tenantId: 7,
        clinicalStatus: DiagnosisClinicalStatus.ACTIVE,
        resolvedAt: null,
      } as ClinicalDiagnosis;
      repo.findOne.mockResolvedValueOnce(row);

      const updated = await service.updateClinicalStatus(
        1,
        7,
        DiagnosisClinicalStatus.RESOLVED,
      );

      expect(updated.clinicalStatus).toBe(DiagnosisClinicalStatus.RESOLVED);
      expect(updated.resolvedAt).toBeInstanceOf(Date);
    });

    it('refuse un diagnostic d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 999 });

      await expect(
        service.updateClinicalStatus(1, 7, DiagnosisClinicalStatus.RESOLVED),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  it('findForEncounter ne renvoie que les diagnostics courants du tenant', async () => {
    repo.find.mockResolvedValueOnce([]);

    await service.findForEncounter(
      7,
      DiagnosisEncounterType.CONSULTATION,
      55,
    );

    expect(repo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 7,
          encounterType: DiagnosisEncounterType.CONSULTATION,
          encounterId: 55,
          recordStatus: DiagnosisRecordStatus.CURRENT,
        }),
      }),
    );
  });

  it('applique la certitude par défaut CONFIRMED', async () => {
    await service.replaceForEncounter({
      ...baseInput,
      diagnoses: [{ label: 'Paludisme' }],
    });

    const created = repo.save.mock.calls[0][0][0];
    expect(created.certainty).toBe(DiagnosisCertainty.CONFIRMED);
    expect(created.clinicalStatus).toBe(DiagnosisClinicalStatus.ACTIVE);
  });
});
