import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CataloguePlainteService } from './catalogue-plainte.service';
import { CataloguePlainte } from './catalogue-plainte.entity';
import { PLAINTES_SYSTEME } from './catalogue-plainte.seed';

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

describe('CataloguePlainteService', () => {
  let service: CataloguePlainteService;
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
    service = new CataloguePlainteService(repo);
  });

  describe('seedCatalogue', () => {
    it('insère le catalogue système quand il est vide', async () => {
      repo.count.mockResolvedValueOnce(0);

      await service.seedCatalogue();

      expect(repo.save).toHaveBeenCalledTimes(1);
      const saved = repo.save.mock.calls[0][0];
      expect(saved).toHaveLength(PLAINTES_SYSTEME.length);
      expect(saved[0].isSystem).toBe(true);
      expect(saved[0].userId).toBeNull();
    });

    it('ne réinsère pas si des entrées système existent', async () => {
      repo.count.mockResolvedValueOnce(5);

      await service.seedCatalogue();

      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('search', () => {
    it('restreint la recherche au global + structure (isolation tenant)', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(42, 'ce', undefined, 15);

      const whereArgs = [
        ...qb.where.mock.calls,
        ...qb.andWhere.mock.calls,
      ].flat();
      expect(whereArgs.join(' ')).toContain('c.userId IS NULL OR c.userId = :userId');
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('searchIndex LIKE'),
        { terme: '%ce%' },
      );
    });

    it('normalise le terme (accents/casse) pour matcher "Céphalée"', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(1, 'cé', undefined, 15);

      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('searchIndex LIKE'),
        { terme: '%ce%' },
      );
    });

    it('ne filtre pas par terme sous 2 caractères', async () => {
      qb.getMany.mockResolvedValueOnce([]);

      await service.search(1, 'c', undefined, 15);

      const searchLikeCall = qb.andWhere.mock.calls.find((c: any[]) =>
        String(c[0]).includes('searchIndex'),
      );
      expect(searchLikeCall).toBeUndefined();
    });

    it('une entrée de structure écrase l’entrée globale de même code', async () => {
      const globale = {
        id: 1,
        code: 'CEPHALEE',
        labelNormalise: 'cephalee',
        userId: null,
        label: 'Céphalée',
      } as CataloguePlainte;
      const structure = {
        id: 2,
        code: 'CEPHALEE',
        labelNormalise: 'cephalee',
        userId: 42,
        label: 'Céphalée locale',
      } as CataloguePlainte;
      qb.getMany.mockResolvedValueOnce([globale, structure]);

      const result = await service.search(42, 'cephalee');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.id).toBe(2);
    });

    it('limite le nombre de résultats retournés', async () => {
      const rows = Array.from({ length: 30 }, (_, i) => ({
        id: i + 1,
        code: `CODE_${i}`,
        labelNormalise: `plainte ${i}`,
        userId: null,
      })) as unknown as CataloguePlainte[];
      qb.getMany.mockResolvedValueOnce(rows);

      const result = await service.search(1, 'plainte', undefined, 5);

      expect(result.items).toHaveLength(5);
    });
  });

  describe('create', () => {
    it('refuse un doublon dans le même périmètre', async () => {
      qb.getOne.mockResolvedValueOnce({ id: 99 });

      await expect(
        service.create({ label: 'Céphalée' }, 1),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('crée une entrée propre à la structure (userId non nul)', async () => {
      qb.getOne.mockResolvedValueOnce(null);

      const created = await service.create(
        { label: 'Douleur test', synonymes: ['algie'] },
        7,
        'membership-uuid',
      );

      expect(created.userId).toBe(7);
      expect(created.isSystem).toBe(false);
      expect(created.searchIndex).toContain('douleur test');
      expect(created.searchIndex).toContain('algie');
    });
  });

  describe('update / désactivation (cloisonnement)', () => {
    it('modifie une entrée globale en créant une copie propre à la structure', async () => {
      repo.findOne.mockResolvedValueOnce({
        id: 1,
        userId: null,
        code: 'CEPHALEE',
        label: 'Céphalée',
        labelNormalise: 'cephalee',
        synonymes: [],
        categorie: 'NEUROLOGIQUE',
        ordre: 10,
        isSystem: true,
      });
      qb.getOne.mockResolvedValueOnce(null); // pas encore de copie locale

      const result = await service.update(1, { label: 'Céphalée (locale)' }, 7, 'mem-1');

      expect(result.userId).toBe(7);
      expect(result.isSystem).toBe(false);
      expect(result.label).toBe('Céphalée (locale)');
      expect(repo.save).toHaveBeenCalled();
    });

    it('interdit de modifier le catalogue d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, userId: 999 });

      await expect(
        service.update(1, { label: 'X' }, 7),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('interdit de désactiver une entrée d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce({ id: 1, userId: 999 });

      await expect(service.desactiver(1, 7)).rejects.toBeInstanceOf(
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
