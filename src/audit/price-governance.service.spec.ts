import { PriceGovernanceService } from './price-governance.service';
import { PriceField } from './entities/price-change-log.entity';
import { CatalogueDomain } from '../staff/entities/membership-capability.entity';

describe('PriceGovernanceService', () => {
  function makeService() {
    const repo = {
      create: jest.fn((e: any) => ({ ...e, id: 'pc-1' })),
      save: jest.fn(async (e: any) => e),
      find: jest.fn().mockResolvedValue([{ id: 'pc-old' }]),
    };
    const service = new PriceGovernanceService(repo as any);
    return { service, repo };
  }

  it('enregistre un changement de prix avec acteur et capacité', async () => {
    const { service, repo } = makeService();

    const saved = await service.record({
      structureId: 'struct-1',
      domain: CatalogueDomain.PHARMACY,
      itemType: 'MEDICAMENT',
      itemId: 7,
      itemCode: 'MED-007',
      field: PriceField.PRIX_VENTE,
      oldValue: 100,
      newValue: 150,
      currency: 'CDF',
      changedByIdentityId: 'id-admin-pharma',
      changedByMembershipId: 'mem-1',
      capabilityUsed: 'PRICE_WRITE_PHARMACY',
      reason: 'Hausse fournisseur',
    });

    expect(saved.id).toBe('pc-1');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 7,
        field: PriceField.PRIX_VENTE,
        oldValue: 100,
        newValue: 150,
        capabilityUsed: 'PRICE_WRITE_PHARMACY',
      }),
    );
    expect(repo.save).toHaveBeenCalled();
    // effectiveFrom par défaut renseigné
    expect(saved.effectiveFrom).toBeInstanceOf(Date);
  });

  it('retourne l’historique d’un article', async () => {
    const { service, repo } = makeService();
    const history = await service.historyForItem({
      structureId: 'struct-1',
      domain: CatalogueDomain.LAB,
      itemType: 'EXAMEN',
      itemId: 3,
    });
    expect(history).toHaveLength(1);
    expect(repo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          structureId: 'struct-1',
          domain: CatalogueDomain.LAB,
          itemType: 'EXAMEN',
          itemId: 3,
        },
      }),
    );
  });
});
