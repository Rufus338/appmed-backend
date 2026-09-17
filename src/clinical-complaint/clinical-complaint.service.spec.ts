import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ClinicalComplaintService } from './clinical-complaint.service';
import { CataloguePlainte } from '../catalogue-plainte/catalogue-plainte.entity';
import {
  ComplaintMappingStatus,
  ComplaintNature,
} from './enums/clinical-complaint.enums';
import { DiagnosisEncounterType } from '../clinical-diagnosis/enums/clinical-diagnosis.enums';

function qbMock() {
  const qb: any = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
    getMany: jest.fn().mockResolvedValue([]),
  };
  return qb;
}

describe('ClinicalComplaintService', () => {
  let service: ClinicalComplaintService;
  let repo: any;
  let catalogueRepo: any;
  let qb: any;

  const base = {
    tenantId: 7,
    patientId: 100,
    encounterType: DiagnosisEncounterType.CONSULTATION,
    encounterId: 55,
  };

  beforeEach(() => {
    qb = qbMock();
    repo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      softRemove: jest.fn().mockResolvedValue(undefined),
    };
    catalogueRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(() => qb),
    };
    service = new ClinicalComplaintService(repo, catalogueRepo);
  });

  it('ne fait rien si aucune plainte n’est fournie (jamais de purge)', async () => {
    const result = await service.replaceForEncounter({ ...base, complaints: [] });
    expect(result).toEqual({ created: 0, archived: 0, items: [] });
    expect(repo.softRemove).not.toHaveBeenCalled();
  });

  it('archive logiquement l’existant et insère le nouveau texte original', async () => {
    repo.find.mockResolvedValueOnce([{ id: 1 }]);
    qb.getOne.mockResolvedValueOnce(null);
    qb.getMany.mockResolvedValueOnce([]);

    const result = await service.replaceForEncounter({
      ...base,
      complaints: [{ label: 'Fièvre depuis 3 jours', nature: ComplaintNature.PLAINTE }],
    });

    expect(repo.softRemove).toHaveBeenCalled();
    expect(result.archived).toBe(1);
    expect(result.created).toBe(1);
    const created = result.items[0]!;
    expect(created.origin).toBe('Fièvre depuis 3 jours');
    expect(created.mappingStatus).toBe(ComplaintMappingStatus.UNMAPPED);
    expect(created.nature).toBe(ComplaintNature.PLAINTE);
  });

  it('mappe une correspondance exacte du catalogue', async () => {
    qb.getOne.mockResolvedValueOnce({
      id: 12,
      label: 'Fièvre',
      labelNormalise: 'fievre',
      nature: ComplaintNature.SYMPTOME,
    });

    const result = await service.replaceForEncounter({
      ...base,
      complaints: [{ label: 'Fievre', nature: ComplaintNature.SYMPTOME }],
    });

    expect(result.items[0]!.mappingStatus).toBe(
      ComplaintMappingStatus.AUTO_EXACT,
    );
    expect(result.items[0]!.dictionaryId).toBe(12);
  });

  it('refuse une entrée du catalogue appartenant à une autre structure', async () => {
    catalogueRepo.findOne.mockResolvedValueOnce({ id: 9, userId: 999 });

    await expect(
      service.replaceForEncounter({
        ...base,
        complaints: [{ label: 'Toux', dictionaryId: 9 }],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuse de mapper une plainte d’une autre structure', async () => {
    repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 999 });

    await expect(service.mapToCatalogue(1, 5, 7)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('refuse une entrée catalogue d’une autre structure à la revue', async () => {
    repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 7 });
    catalogueRepo.findOne.mockResolvedValueOnce({ id: 5, userId: 999 });

    await expect(service.mapToCatalogue(1, 5, 7)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('échoue si l’entrée catalogue est introuvable', async () => {
    repo.findOne.mockResolvedValueOnce({ id: 1, tenantId: 7 });
    catalogueRepo.findOne.mockResolvedValueOnce(null);

    await expect(service.mapToCatalogue(1, 5, 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('marque REVIEWED après validation humaine', async () => {
    const row: any = { id: 1, tenantId: 7, label: 'Fievre', nature: ComplaintNature.SYMPTOME };
    repo.findOne.mockResolvedValueOnce(row);
    catalogueRepo.findOne.mockResolvedValueOnce({
      id: 5,
      userId: null,
      label: 'Fièvre',
      nature: ComplaintNature.SYMPTOME,
    } as CataloguePlainte);

    const updated = await service.mapToCatalogue(1, 5, 7);

    expect(updated.mappingStatus).toBe(ComplaintMappingStatus.REVIEWED);
    expect(updated.confidence).toBe(100);
    expect(updated.label).toBe('Fièvre');
  });
  it('conserve le texte même sans correspondance (UNMAPPED)', async () => {
    qb.getOne.mockResolvedValueOnce(null);
    qb.getMany.mockResolvedValueOnce([]);

    const result = await service.replaceForEncounter({
      ...base,
      complaints: [{ label: 'Sensation de brûlure épigastrique' }],
    });

    expect(result.items[0]!.mappingStatus).toBe(ComplaintMappingStatus.UNMAPPED);
    expect(result.items[0]!.normalizedKey).toBe('sensation_de_brulure_epigastrique');
  });

  describe('appendComplaint (ajout manuel)', () => {
    it('n’archive jamais les plaintes existantes', async () => {
      qb.getOne.mockResolvedValueOnce(null);
      qb.getMany.mockResolvedValueOnce([]);

      await service.appendComplaint({
        ...base,
        complaints: [{ label: 'Toux sèche' }],
      });

      expect(repo.softRemove).not.toHaveBeenCalled();
      expect(repo.save).toHaveBeenCalled();
    });

    it('renvoie la ligne existante au lieu de créer un doublon', async () => {
      const existing: any = { id: 42, label: 'Toux sèche' };
      qb.getOne.mockResolvedValueOnce(null);
      qb.getMany.mockResolvedValueOnce([]);
      repo.findOne.mockResolvedValueOnce(existing);

      const result = await service.appendComplaint({
        ...base,
        complaints: [{ label: 'Toux sèche' }],
      });

      expect(result).toBe(existing);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });
});
