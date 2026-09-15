import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { TreatmentProtocolService } from './treatment-protocol.service';
import { TreatmentProtocol } from './entities/treatment-protocol.entity';
import { ProtocolItem } from './entities/protocol-item.entity';
import { PROTOCOLES_SYSTEME } from './treatment-protocol.seed';

function chain(overrides: Record<string, any> = {}) {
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
    ...overrides,
  };
  return qb;
}

describe('TreatmentProtocolService', () => {
  let service: TreatmentProtocolService;
  let protocolRepo: any;
  let itemRepo: any;
  let medicamentRepo: any;
  let protocolQb: any;
  let medQb: any;
  let manager: any;

  beforeEach(() => {
    protocolQb = chain();
    medQb = chain();
    manager = {
      create: jest.fn((_entity: any, data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue({ affected: 0 }),
      createQueryBuilder: jest.fn(() => medQb),
    };
    protocolRepo = {
      count: jest.fn().mockResolvedValue(1),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(() => protocolQb),
      manager: { transaction: jest.fn((cb: any) => cb(manager)) },
    };
    itemRepo = {
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
    };
    medicamentRepo = {
      createQueryBuilder: jest.fn(() => medQb),
    };
    service = new TreatmentProtocolService(
      protocolRepo,
      itemRepo,
      medicamentRepo,
    );
  });

  describe('seedProtocoles', () => {
    it('insère les protocoles système quand aucun n’existe', async () => {
      protocolRepo.count.mockResolvedValueOnce(0);

      await service.seedProtocoles();

      expect(protocolRepo.save).toHaveBeenCalledTimes(PROTOCOLES_SYSTEME.length);
      expect(itemRepo.save).toHaveBeenCalledTimes(PROTOCOLES_SYSTEME.length);
      const firstSaved = protocolRepo.save.mock.calls[0][0];
      expect(firstSaved.isSystem).toBe(true);
      expect(firstSaved.userId).toBeNull();
    });

    it('ne réinsère pas si des protocoles système existent', async () => {
      protocolRepo.count.mockResolvedValueOnce(3);

      await service.seedProtocoles();

      expect(protocolRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('search — isolation tenant', () => {
    it('restreint aux protocoles global + structure', async () => {
      protocolQb.getMany.mockResolvedValueOnce([]);

      await service.search(9, 'paludisme');

      const args = [
        ...protocolQb.where.mock.calls,
        ...protocolQb.andWhere.mock.calls,
      ].flat();
      expect(args.join(' ')).toContain('p.userId IS NULL OR p.userId = :userId');
    });

    it('une structure écrase le protocole global de même code', async () => {
      protocolQb.getMany.mockResolvedValueOnce([
        { id: 1, code: 'PALU', nom: 'Palu global', userId: null },
        { id: 2, code: 'PALU', nom: 'Palu local', userId: 9 },
      ]);

      const result = await service.search(9);

      expect(result.items).toHaveLength(1);
      expect(result.items[0]!.id).toBe(2);
    });
  });

  describe('appliquer — préremplissage', () => {
    const protocol = {
      id: 5,
      code: 'PALUDISME_SIMPLE',
      nom: 'Paludisme simple',
      indication: 'Accès palustre simple',
      categorie: 'INFECTIOLOGIE',
      version: 2,
      userId: null,
      isActive: true,
    } as TreatmentProtocol;

    const items = [
      {
        id: 1,
        protocolId: 5,
        medicamentId: null,
        nomMedicamentSnapshot: 'Paracétamol',
        forme: 'Comprimé',
        dose: '500',
        doseUnite: 'mg',
        voieAdministration: 'Orale',
        frequence: '3x/jour',
        duree: '3',
        dureeUnite: 'jours',
        quantite: 9,
        instructions: 'Si fièvre',
      },
    ] as unknown as ProtocolItem[];

    beforeEach(() => {
      protocolRepo.findOne.mockResolvedValue(protocol);
      itemRepo.find.mockResolvedValue(items);
    });

    it('résout le médicament du catalogue et conserve dose/fréquence/durée', async () => {
      medQb.getMany.mockResolvedValueOnce([
        {
          id: 11,
          nom: 'Paracétamol',
          dci: 'Paracétamol',
          forme: 'Comprimé',
          dosage: '500mg',
          voieAdministration: 'Orale',
          isActive: true,
          userId: 1,
        },
      ]);

      const result = await service.appliquer(5, 1);

      expect(result.medicaments).toHaveLength(1);
      expect(result.medicaments[0]!.medicamentId).toBe(11);
      expect(result.medicaments[0]!.dosage).toBe('500 mg');
      expect(result.medicaments[0]!.frequence).toBe('3x/jour');
      expect(result.medicaments[0]!.duree).toBe('3 jours');
      expect(result.medicaments[0]!.quantite).toBe(9);
      expect(result.medicaments[0]!.indication).toBe('Accès palustre simple');
      expect(result.medicaments[0]!.resolved).toBe(true);
      expect(result.incomplet).toBe(false);
    });

    it('conserve la version et construit un snapshot historique', async () => {
      medQb.getMany.mockResolvedValueOnce([]);

      const result = await service.appliquer(5, 1);

      expect(result.protocolVersion).toBe(2);
      expect(result.snapshot.protocolVersion).toBe(2);
      expect(result.snapshot.items[0].nom).toBe('Paracétamol');
      expect(result.snapshot.items[0].frequence).toBe('3x/jour');
    });

    it('tolère un médicament absent du catalogue (medicamentId null + snapshot nom)', async () => {
      medQb.getMany.mockResolvedValueOnce([]);

      const result = await service.appliquer(5, 1);

      expect(result.medicaments[0]!.medicamentId).toBeNull();
      expect(result.medicaments[0]!.nom).toBe('Paracétamol');
      expect(result.medicaments[0]!.forme).toBe('Comprimé');
      expect(result.medicaments[0]!.resolved).toBe(false);
      expect(result.incomplet).toBe(true);
    });

    it('refuse un protocole appartenant à une autre structure', async () => {
      protocolRepo.findOne.mockResolvedValueOnce({ ...protocol, userId: 999 });

      await expect(service.appliquer(5, 1)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('create', () => {
    it('résout un médicament par medicamentId et crée les lignes', async () => {
      manager.findOne.mockResolvedValueOnce({
        id: 21,
        nom: 'Artéméther',
        forme: 'Comprimé',
        voieAdministration: 'Orale',
      });

      await service.create(
        {
          nom: 'Protocole test',
          items: [{ medicamentId: 21, frequence: '2x/jour' }],
        } as any,
        4,
        'membership-1',
      );

      expect(itemRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          medicamentId: 21,
          nomMedicamentSnapshot: 'Artéméther',
          frequence: '2x/jour',
        }),
      );
    });

    it('refuse un protocole sans médicament', async () => {
      await expect(
        service.create({ nom: 'Vide', items: [] } as any, 4),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuse un protocole au nom déjà existant dans la structure', async () => {
      protocolQb.getOne.mockResolvedValueOnce({ id: 99 });

      await expect(
        service.create(
          { nom: 'Doublon', items: [{ medicamentId: 21, frequence: '1x/jour' }] } as any,
          4,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('update', () => {
    it('incrémente la version et remplace les lignes', async () => {
      protocolRepo.findOne.mockResolvedValueOnce({
        id: 8,
        nom: 'Ancien',
        version: 1,
        userId: 4,
        code: 'X',
        indication: null,
        categorie: null,
      });
      manager.findOne.mockResolvedValueOnce({
        id: 21,
        nom: 'Artéméther',
        forme: 'Comprimé',
      });

      const updated = await service.update(
        8,
        { nom: 'Nouveau', items: [{ medicamentId: 21, frequence: '1x/jour' }] } as any,
        4,
      );

      expect(updated.version).toBe(2);
      expect(manager.delete).toHaveBeenCalledWith(ProtocolItem, { protocolId: 8 });
    });

    it('modifie un protocole global en créant une copie propre à la structure', async () => {
      protocolRepo.findOne.mockResolvedValueOnce({
        id: 8,
        version: 1,
        userId: null,
        nom: 'Paludisme simple',
        nomNormalise: 'paludisme simple',
        code: 'PALUDISME_SIMPLE',
        indication: 'Accès palustre',
        categorie: 'INFECTIOLOGIE',
        description: null,
        isSystem: true,
      });
      medQb.getOne.mockResolvedValueOnce(null); // pas encore de copie locale
      manager.find.mockResolvedValueOnce([]);

      const result = await service.update(8, { nom: 'Paludisme (locale)' } as any, 4, 'mem-1');

      expect(result.userId).toBe(4);
      expect(result.isSystem).toBe(false);
      expect(result.nom).toBe('Paludisme (locale)');
    });

    it('interdit de modifier le protocole d’une autre structure', async () => {
      protocolRepo.findOne.mockResolvedValueOnce({
        id: 8,
        version: 1,
        userId: 999,
      });

      await expect(
        service.update(8, { nom: 'X' } as any, 4),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('desactiver', () => {
    it('désactive un protocole de la structure', async () => {
      protocolRepo.findOne.mockResolvedValueOnce({
        id: 3,
        userId: 4,
        isActive: true,
      });
      protocolRepo.save.mockImplementationOnce(async (p: any) => p);

      const res = await service.desactiver(3, 4);

      expect(res.isActive).toBe(false);
    });
  });
});
