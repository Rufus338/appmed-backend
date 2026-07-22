/**
 * 🧪 src/pharmacie/services/lot.service.spec.ts
 *
 * Tests unitaires pour LotService — FEFO/FIFO, rappels, réservations.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LotService } from './lot.service';
import { LotMedicament, StatutLot } from '../lot-medicament.entity';
import { Medicament } from '../medicament.entity';
import { Depot } from '../depot.entity';
import { MouvementStockHistorique } from '../mouvement-historique.entity';

describe('LotService', () => {
  let service: LotService;
  let lotRepo: jest.Mocked<Repository<LotMedicament>>;
  let medicamentRepo: jest.Mocked<Repository<Medicament>>;
  let depotRepo: jest.Mocked<Repository<Depot>>;
  let historiqueRepo: jest.Mocked<Repository<MouvementStockHistorique>>;

  const mockLot = (overrides: Partial<LotMedicament> = {}): LotMedicament =>
    ({
      id: 1,
      numeroLot: 'LOT-001',
      medicamentId: 10,
      depotId: 1,
      quantiteInitiale: 100,
      quantiteDisponible: 100,
      datePeremption: new Date('2027-12-31'),
      dateReception: new Date('2026-01-15'),
      statut: StatutLot.ACTIF,
      userId: 1,
      peutDispenser: function (q: number) {
        return this.statut === StatutLot.ACTIF && this.quantiteDisponible >= q;
      },
      ...overrides,
    }) as LotMedicament;

  beforeEach(async () => {
    lotRepo = {
      create: jest.fn().mockImplementation((dto) => dto as LotMedicament),
      save: jest.fn().mockImplementation((lot) => Promise.resolve(lot)),
      find: jest.fn(),
      findOne: jest.fn(),
    } as any;

    medicamentRepo = {
      findOne: jest.fn(),
    } as any;

    depotRepo = {
      findOne: jest.fn(),
    } as any;

    historiqueRepo = {
      create: jest.fn().mockImplementation((dto) => dto),
      save: jest.fn(),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LotService,
        { provide: getRepositoryToken(LotMedicament), useValue: lotRepo },
        { provide: getRepositoryToken(Medicament), useValue: medicamentRepo },
        { provide: getRepositoryToken(Depot), useValue: depotRepo },
        { provide: getRepositoryToken(MouvementStockHistorique), useValue: historiqueRepo },
      ],
    }).compile();

    service = module.get<LotService>(LotService);
  });

  // =====================================================
  // CRUD
  // =====================================================

  describe('createLot', () => {
    it('devrait créer un lot avec statut ACTIF', async () => {
      medicamentRepo.findOne.mockResolvedValue({ id: 10, userId: 1 } as any);
      depotRepo.findOne.mockResolvedValue({ id: 1, userId: 1 } as any);

      const dto = {
        numeroLot: 'LOT-2026-001',
        medicamentId: 10,
        depotId: 1,
        quantite: 50,
        datePeremption: '2027-06-30',
        dateReception: '2026-07-21',
      };

      const result = await service.createLot(dto, 1);
      expect(result.statut).toBe(StatutLot.ACTIF);
      expect(result.quantiteDisponible).toBe(50);
    });

    it('devrait rejeter si le médicament n\'existe pas', async () => {
      medicamentRepo.findOne.mockResolvedValue(null);
      depotRepo.findOne.mockResolvedValue({ id: 1 } as any);

      await expect(
        service.createLot(
          { numeroLot: 'X', medicamentId: 99, depotId: 1, quantite: 1, datePeremption: '2027-01-01', dateReception: '2026-01-01' },
          1,
        ),
      ).rejects.toThrow('Médicament non trouvé');
    });
  });

  // =====================================================
  // FEFO — First Expired First Out
  // =====================================================

  describe('selectionnerLotFEFO', () => {
    it('devrait sélectionner le lot avec la péremption la plus proche', async () => {
      const lots = [
        mockLot({ id: 2, numeroLot: 'LOT-B', datePeremption: new Date('2026-08-15'), dateReception: new Date('2026-06-01') }),
        mockLot({ id: 3, numeroLot: 'LOT-C', datePeremption: new Date('2027-03-01'), dateReception: new Date('2026-03-01') }),
        mockLot({ id: 1, numeroLot: 'LOT-A', datePeremption: new Date('2028-12-31'), dateReception: new Date('2026-01-01') }),
      ];

      lotRepo.find.mockResolvedValue(lots);

      const selected = await service.selectionnerLotFEFO(10, 1, 1);
      expect(selected).not.toBeNull();
      expect(selected!.numeroLot).toBe('LOT-B');
    });

    it('devrait utiliser FIFO en cas de péremption identique', async () => {
      const lots = [
        mockLot({ id: 2, numeroLot: 'LOT-Y', datePeremption: new Date('2027-06-30'), dateReception: new Date('2026-01-15') }),
        mockLot({ id: 1, numeroLot: 'LOT-X', datePeremption: new Date('2027-06-30'), dateReception: new Date('2026-06-01') }),
      ];

      lotRepo.find.mockResolvedValue(lots);

      const selected = await service.selectionnerLotFEFO(10, 1, 1);
      expect(selected).not.toBeNull();
      expect(selected!.numeroLot).toBe('LOT-Y');
    });

    it('devrait ignorer les lots périmés', async () => {
      const lots = [
        mockLot({ id: 2, numeroLot: 'LOT-VALIDE', datePeremption: new Date('2027-12-31') }),
        mockLot({ id: 1, numeroLot: 'LOT-EXPIRE', datePeremption: new Date('2025-01-01') }),
      ];

      lotRepo.find.mockResolvedValue(lots);

      const selected = await service.selectionnerLotFEFO(10, 1, 1);
      expect(selected).not.toBeNull();
      expect(selected!.numeroLot).toBe('LOT-VALIDE');
    });

    it('devrait retourner null si aucun lot valide', async () => {
      const lots = [
        mockLot({ id: 1, numeroLot: 'LOT-RAPPELE', statut: StatutLot.RAPPELE, quantiteDisponible: 100 }),
        mockLot({ id: 2, numeroLot: 'LOT-EPUISE', quantiteDisponible: 0, statut: StatutLot.EPUISE }),
      ];

      lotRepo.find.mockResolvedValue(lots);

      const selected = await service.selectionnerLotFEFO(10, 1, 1);
      expect(selected).toBeNull();
    });
  });

  // =====================================================
  // Réservation
  // =====================================================

  describe('reserverQuantite', () => {
    it('devrait décrémenter la quantité disponible', async () => {
      const lot = mockLot({ quantiteDisponible: 50 });
      lotRepo.findOne.mockResolvedValue(lot);
      lotRepo.save.mockImplementation((l: any) => Promise.resolve(l as any));

      const result = await service.reserverQuantite(1, 10, 1);
      expect(result.quantiteDisponible).toBe(40);
    });

    it('devrait marquer EPUISE quand quantité atteint 0', async () => {
      const lot = mockLot({ quantiteDisponible: 10 });
      lotRepo.findOne.mockResolvedValue(lot);
      lotRepo.save.mockImplementation((l: any) => Promise.resolve(l as any));

      const result = await service.reserverQuantite(1, 10, 1);
      expect(result.statut).toBe(StatutLot.EPUISE);
    });

    it('devrait rejeter si quantité insuffisante', async () => {
      const lot = mockLot({ quantiteDisponible: 5 });
      lotRepo.findOne.mockResolvedValue(lot);

      await expect(service.reserverQuantite(1, 10, 1)).rejects.toThrow(
        'quantité insuffisante',
      );
    });
  });

  // =====================================================
  // Rappel de lot
  // =====================================================

  describe('rappelerLot', () => {
    it('devrait marquer le lot comme RAPPELE', async () => {
      const lot = mockLot();
      lotRepo.findOne.mockResolvedValue(lot);
      lotRepo.save.mockImplementation((l: any) => Promise.resolve(l as any));

      const result = await service.rappelerLot(1, 1, 'Défaut fabrication', 'membership-uuid');
      expect(result.statut).toBe(StatutLot.RAPPELE);
      expect(result.motifRappel).toBe('Défaut fabrication');
    });

    it('devrait enregistrer un mouvement d\'historique', async () => {
      const lot = mockLot();
      lotRepo.findOne.mockResolvedValue(lot);
      lotRepo.save.mockImplementation((l: any) => Promise.resolve(l as any));

      await service.rappelerLot(1, 1, 'Défaut', 'membership-uuid');
      expect(historiqueRepo.create).toHaveBeenCalled();
      expect(historiqueRepo.save).toHaveBeenCalled();
    });
  });
});
