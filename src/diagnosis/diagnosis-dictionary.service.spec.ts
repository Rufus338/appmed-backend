import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DiagnosisDictionaryService } from './diagnosis-dictionary.service';
import { DiagnosisDictionary } from './diagnosis-dictionary.entity';
import { DIAGNOSIS_SYSTEME } from './diagnosis-dictionary.seed';

function createQueryBuilderMock() {
  const qb: any = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getOne: jest.fn().mockResolvedValue(null),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
  };
  return qb;
}

describe('DiagnosisDictionaryService', () => {
  let service: DiagnosisDictionaryService;
  let repo: any;
  let qb: any;

  beforeEach(() => {
    qb = createQueryBuilderMock();
    repo = {
      count: jest.fn().mockResolvedValue(1),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn(),
      increment: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn(() => qb),
    };
    service = new DiagnosisDictionaryService(repo);
  });

  describe('seedCatalogue', () => {
    it('insère le référentiel système quand il est vide', async () => {
      repo.count.mockResolvedValueOnce(0);

      await service.seedCatalogue();

      expect(repo.save).toHaveBeenCalledTimes(1);
      const saved = repo.save.mock.calls[0][0];
      expect(saved).toHaveLength(DIAGNOSIS_SYSTEME.length);
      expect(saved[0].isSystem).toBe(true);
      expect(saved[0].userId).toBeNull();
      expect(saved[0].searchIndex).toBeDefined();
    });

    it('ne réinsère pas si des entrées système existent (idempotence)', async () => {
      repo.count.mockResolvedValueOnce(5);

      await service.seedCatalogue();

      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('search', () => {
    it('restreint la recherche au global + structure (isolation tenant)', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(42, 'pal', undefined, 15, true);

      const whereArgs = [...qb.where.mock.calls, ...qb.andWhere.mock.calls].flat();
      expect(whereArgs.join(' ')).toContain('(d.userId IS NULL OR d.userId = :userId)');
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('searchIndex LIKE'),
        { terme: '%pal%' },
      );
    });

    it('exclut les entrées globales si includeGlobal = false', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(7, 'x', undefined, 15, false);

      expect(qb.andWhere).toHaveBeenCalledWith('d.userId = :userId', { userId: 7 });
    });

    it('normalise le terme (accents/casse) pour matcher "Paludisme"', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(1, 'PALÛ', undefined, 15, true);

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('searchIndex LIKE'),
        { terme: '%palu%' },
      );
    });

    it('ne filtre pas par terme sous 2 caractères', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(1, 'p', undefined, 15, true);

      const searchLikeCall = qb.andWhere.mock.calls.find((c: any[]) =>
        String(c[0]).includes('searchIndex'),
      );
      expect(searchLikeCall).toBeUndefined();
    });

    it('une entrée de structure écrase l’entrée globale de même code', async () => {
      const globale = {
        id: 1,
        code: 'PALUDISME',
        labelNormalise: 'paludisme',
        userId: null,
        label: 'Paludisme',
      } as DiagnosisDictionary;
      const structure = {
        id: 2,
        code: 'PALUDISME',
        labelNormalise: 'paludisme',
        userId: 42,
        label: 'Paludisme local',
      } as DiagnosisDictionary;
      qb.getMany.mockResolvedValueOnce([globale, structure]);

      const result = await service.search(42, 'paludisme');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.id).toBe(2);
    });

    it('limite le nombre de résultats retournés', async () => {
      const rows = Array.from({ length: 30 }, (_, i) => ({
        id: i + 1,
        code: `CODE_${i}`,
        labelNormalise: `diagnostic ${i}`,
        userId: null,
      })) as unknown as DiagnosisDictionary[];
      qb.getMany.mockResolvedValueOnce(rows);

      const result = await service.search(1, 'diagnostic', undefined, 5, true);

      expect(result.items).toHaveLength(5);
    });
  });

  describe('create', () => {
    it('refuse un doublon dans le même périmètre', async () => {
      qb.getOne.mockResolvedValueOnce({ id: 99 });

      await expect(
        service.create({ label: 'Paludisme' }, 1),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('crée une entrée propre à la structure (userId non nul)', async () => {
      qb.getOne.mockResolvedValueOnce(null);

      const created = await service.create(
        {
          label: 'Paludisme local',
          synonymes: ['Palu local'],
          cim10Code: 'B50.9',
          categorie: 'PARASITOSE',
        },
        7,
        'membership-uuid',
      );

      expect(created.userId).toBe(7);
      expect(created.isSystem).toBe(false);
      expect(created.searchIndex).toContain('paludisme local');
      expect(created.searchIndex).toContain('b50 9');
    });
  });

  describe('update / désactivation (cloisonnement)', () => {
    it('modifie une entrée globale en créant une copie locale', async () => {
      repo.findOne.mockResolvedValueOnce({
        id: 1,
        userId: null,
        code: 'PALUDISME',
        cim10Code: 'B54',
        cim10Parent: 'B50-B54',
        label: 'Paludisme',
        labelNormalise: 'paludisme',
        synonymes: [],
        categorie: 'PARASITOSE',
        ordre: 10,
        isSystem: true,
        estChronique: false,
        estSurveillance: true,
      });
      qb.getOne.mockResolvedValueOnce(null);

      const result = await service.update(
        1,
        { label: 'Paludisme (local)' },
        7,
        'mem-1',
      );

      expect(result.userId).toBe(7);
      expect(result.isSystem).toBe(false);
      expect(result.label).toBe('Paludisme (local)');
      expect(repo.save).toHaveBeenCalled();
    });

    it('interdit de modifier le référentiel d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, userId: 999 });

      await expect(service.update(1, { label: 'X' }, 7)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('interdit de désactiver une entrée d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, userId: 999 });

      await expect(service.desactiver(1, 7)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('findOne (isolation tenant)', () => {
    it('autorise une entrée globale', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, userId: null });

      await expect(service.findOne(1, 7)).resolves.toBeDefined();
    });

    it('refuse une entrée appartenant à une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, userId: 999 });

      await expect(service.findOne(1, 7)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('recordUsage', () => {
    it('incrémente le compteur d’utilisation', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 3, userId: 7 });

      const res = await service.recordUsage(3, 7);

      expect(res.success).toBe(true);
      expect(repo.increment).toHaveBeenCalledWith({ id: 3 }, 'usageCount', 1);
    });
  });
});
