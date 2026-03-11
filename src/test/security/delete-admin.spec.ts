/**
 * ✅ Tests de Delete Admin
 * Vérifie que seul ADMIN_LOCAL peut supprimer des ressources
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ForbiddenException } from '@nestjs/common';
import { PharmacieService } from '../../pharmacie/pharmacie.service';
import { FacturationService } from '../../facturation/facturation.service';
import { Medicament } from '../../pharmacie/medicament.entity';
import { Stock } from '../../pharmacie/stock.entity';
import { EntreeStock } from '../../pharmacie/entree-stock.entity';
import { LigneEntree } from '../../pharmacie/ligne-entree.entity';
import { Dispensation } from '../../pharmacie/dispensation.entity';
import { LigneDispensation } from '../../pharmacie/ligne-dispensation.entity';
import { SortieStock } from '../../pharmacie/sortie-stock.entity';
import { LigneSortie } from '../../pharmacie/ligne-sortie.entity';
import { Inventaire } from '../../pharmacie/inventaire.entity';
import { LigneInventaire } from '../../pharmacie/ligne-inventaire.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { Facture } from '../../facturation/facture.entity';
import { LigneFacture } from '../../facturation/ligne-facture.entity';
import { Paiement } from '../../facturation/paiement.entity';
import { Remise } from '../../facturation/remise.entity';
import { Assurance } from '../../facturation/assurance.entity';
import { Tarif } from '../../facturation/tarif.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { Hospitalization } from '../../hospitalization/hospitalization.entity';
import { StaffRole } from '../../staff/entities/membership-role.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { CursorPaginationService } from '../../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../../common/currency/currency.service';

describe('Delete Admin - Pharmacie & Facturation', () => {
  let pharmacieService: PharmacieService;
  let facturationService: FacturationService;
  let medicamentRepo: Repository<Medicament>;
  let factureRepo: Repository<Facture>;

  const userId = 1;
  const medicamentId = 1;
  const factureId = 1;
  const staffId = 1; // Créateur

  beforeEach(async () => {
    const mockRepository = {
      createQueryBuilder: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PharmacieService,
        FacturationService,
        {
          provide: getRepositoryToken(Medicament),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Stock),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(EntreeStock),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneEntree),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Dispensation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneDispensation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(SortieStock),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneSortie),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Inventaire),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneInventaire),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Facture),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(LigneFacture),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Paiement),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Remise),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Assurance),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Tarif),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Dispensation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Hospitalization),
          useValue: mockRepository,
        },
        {
          provide: DataSource,
          useValue: {
            createQueryRunner: jest.fn().mockReturnValue({
              connect: jest.fn(),
              startTransaction: jest.fn(),
              commitTransaction: jest.fn(),
              rollbackTransaction: jest.fn(),
              release: jest.fn(),
            }),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
            del: jest.fn().mockResolvedValue(undefined),
            reset: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: CursorPaginationService,
          useValue: {
            paginate: jest.fn(),
          },
        },
        {
          provide: CurrencyService,
          useValue: {
            convert: jest.fn(),
            format: jest.fn(),
          },
        },
      ],
    }).compile();

    pharmacieService = module.get<PharmacieService>(PharmacieService);
    facturationService = module.get<FacturationService>(FacturationService);
    medicamentRepo = module.get<Repository<Medicament>>(
      getRepositoryToken(Medicament),
    );
    factureRepo = module.get<Repository<Facture>>(getRepositoryToken(Facture));
  });

  describe('Pharmacie - Delete Medicament', () => {
    it('Seul ADMIN_LOCAL peut supprimer un médicament', async () => {
      const medicament = {
        id: medicamentId,
        userId,
        isActive: true,
      };

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(medicament),
      };

      (medicamentRepo.createQueryBuilder as jest.Mock).mockReturnValue(
        mockQueryBuilder,
      );
      (medicamentRepo.findOne as jest.Mock).mockResolvedValue(null); // Pas de stock

      // PHARMACIEN (non ADMIN_HOPITAL) essaie de supprimer
      await expect(
        pharmacieService.deleteMedicament(
          medicamentId,
          userId,
          StaffRole.PHARMACIEN,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ADMIN_LOCAL peut supprimer un médicament', async () => {
      const medicament = {
        id: medicamentId,
        userId,
        isActive: true,
      };

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(medicament),
      };

      (medicamentRepo.createQueryBuilder as jest.Mock).mockReturnValue(
        mockQueryBuilder,
      );
      (medicamentRepo.findOne as jest.Mock).mockResolvedValue(null); // Pas de stock
      (medicamentRepo.save as jest.Mock).mockResolvedValue({
        ...medicament,
        isActive: false,
      });

      // ADMIN_LOCAL peut supprimer
      await expect(
        pharmacieService.deleteMedicament(medicamentId, userId, 'ADMIN_LOCAL'),
      ).resolves.not.toThrow();
    });
  });

  describe('Facturation - Delete Facture', () => {
    it('Seul ADMIN_LOCAL peut supprimer une facture', async () => {
      const facture = {
        id: factureId,
        userId,
        creeParId: staffId,
        statut: 'BROUILLON',
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(facture),
      };

      (factureRepo.createQueryBuilder as jest.Mock).mockReturnValue(
        mockQueryBuilder,
      );

      // PHARMACIEN (non ADMIN_HOPITAL) essaie de supprimer
      await expect(
        facturationService.deleteFacture(
          factureId,
          userId,
          StaffRole.PHARMACIEN,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ADMIN_LOCAL peut supprimer une facture', async () => {
      const facture = {
        id: factureId,
        userId,
        creeParId: staffId,
        statut: 'BROUILLON',
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(facture),
      };

      (factureRepo.createQueryBuilder as jest.Mock).mockReturnValue(
        mockQueryBuilder,
      );
      (factureRepo.remove as jest.Mock).mockResolvedValue(facture);

      // ADMIN_HOPITAL peut supprimer
      await expect(
        facturationService.deleteFacture(
          factureId,
          userId,
          StaffRole.ADMIN_HOPITAL,
        ),
      ).resolves.not.toThrow();
    });
  });
});
