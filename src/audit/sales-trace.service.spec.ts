import { SalesTraceService } from './sales-trace.service';
import {
  PaymentMethod,
  SalesTransaction,
} from './entities/sales-transaction.entity';
import { SalesItemType } from './entities/sales-transaction-line.entity';
import { CatalogueDomain } from '../staff/entities/membership-capability.entity';

describe('SalesTraceService', () => {
  function makeService() {
    const repo = {
      create: jest.fn((e: any) => ({ ...e, id: 'sale-1' })),
      save: jest.fn(async (e: any) => e),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
    };
    const service = new SalesTraceService(repo as any);
    return { service, repo };
  }

  it('calcule les totaux, le coût, la marge et détecte l’auto-encaissement', async () => {
    const { service } = makeService();
    const sale = await service.recordSale({
      structureId: 'struct-1',
      module: CatalogueDomain.PHARMACY,
      patientId: 42,
      soldByIdentityId: 'id-dispenser',
      cashierIdentityId: 'id-dispenser', // même personne → self_cashout
      paymentMethod: PaymentMethod.CASH,
      discountAmount: 10,
      lines: [
        {
          itemType: SalesItemType.MEDICAMENT,
          itemId: 1,
          itemLabel: 'Paracétamol',
          quantity: 2,
          unitPrice: 100,
          unitCost: 60,
        },
        {
          itemType: SalesItemType.MEDICAMENT,
          itemId: 2,
          itemLabel: 'Amoxicilline',
          quantity: 1,
          unitPrice: 50,
          unitCost: 20,
        },
      ],
    });

    expect(sale.grossAmount).toBe(250);
    expect(sale.discountAmount).toBe(10);
    expect(sale.netAmount).toBe(240);
    expect(sale.costAmount).toBe(140); // (60*2)+(20*1)
    expect(sale.marginAmount).toBe(100); // 240 - 140
    expect(sale.selfCashout).toBe(true);
    expect(sale.patientId).toBe(42);
    expect(sale.reference).toMatch(/^ST-/);
  });

  it('ne marque pas self_cashout quand dispenseur ≠ encaisseur', async () => {
    const { service } = makeService();
    const sale = await service.recordSale({
      structureId: 'struct-1',
      module: CatalogueDomain.PHARMACY,
      soldByIdentityId: 'id-dispenser',
      cashierIdentityId: 'id-cashier',
      lines: [
        {
          itemType: SalesItemType.MEDICAMENT,
          itemLabel: 'X',
          quantity: 1,
          unitPrice: 10,
        },
      ],
    });
    expect(sale.selfCashout).toBe(false);
  });

  it('masque coût/marge aux rôles sans visibilité financière', async () => {
    const { service } = makeService();
    const sale = (await service.recordSale({
      structureId: 'struct-1',
      module: CatalogueDomain.PHARMACY,
      soldByIdentityId: 'id-1',
      lines: [
        {
          itemType: SalesItemType.MEDICAMENT,
          itemLabel: 'Y',
          quantity: 1,
          unitPrice: 100,
          unitCost: 60,
        },
      ],
    })) as SalesTransaction;

    const masked = service.toView(sale, false);
    expect(masked.costAmount).toBeNull();
    expect(masked.marginAmount).toBeNull();
    expect(masked.lines[0]?.unitCost).toBeNull();
    // Le montant de vente reste visible (nécessaire à la caisse)
    expect(masked.netAmount).toBe(100);

    const full = service.toView(sale, true);
    expect(full.costAmount).toBe(60);
    expect(full.marginAmount).toBe(40);
    expect(full.lines[0]?.unitCost).toBe(60);
  });
});
