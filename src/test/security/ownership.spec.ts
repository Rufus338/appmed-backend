/**
 * ✅ Tests d'Ownership
 * Vérifie que seul le créateur (createdByStaffId) peut modifier une ressource
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ForbiddenException } from '@nestjs/common';
import { FacturationService } from '../../facturation/facturation.service';
import { Facture } from '../../facturation/facture.entity';
import { LigneFacture } from '../../facturation/ligne-facture.entity';
import { Paiement } from '../../facturation/paiement.entity';
import { Remise } from '../../facturation/remise.entity';
import { Assurance } from '../../facturation/assurance.entity';
import { Tarif } from '../../facturation/tarif.entity';
import { Dispensation } from '../../pharmacie/dispensation.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { Hospitalization } from '../../hospitalization/hospitalization.entity';
import { StaffRole } from '../../staff/entities/membership-role.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { CursorPaginationService } from '../../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../../common/currency/currency.service';

describe('Ownership - Facturation', () => {
  let facturationService: FacturationService;
  let factureRepo: Repository<Facture>;
  let cacheManager: Cache;

  const staffId1 = 1; // Créateur
  const staffId2 = 2; // Autre staff
  const userId = 1;
  const factureId = 1;

  beforeEach(async () => {
    const mockRepository = {
      createQueryBuilder: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      delete: jest.fn(),
      create: jest.fn((data) => data),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FacturationService,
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

    facturationService = module.get<FacturationService>(FacturationService);
    factureRepo = module.get<Repository<Facture>>(getRepositoryToken(Facture));
    cacheManager = module.get<Cache>(CACHE_MANAGER);
  });

  it('Seul le créateur peut modifier une facture', async () => {
    const facture = {
      id: factureId,
      userId,
      creeParMembershipId: staffId1.toString(),
      statut: 'BROUILLON',
      calculerMontants: jest.fn(),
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

    // Staff2 (non créateur) essaie de modifier
    await expect(
      facturationService.updateFacture(
        factureId,
        {},
        userId,
        staffId2.toString(),
        StaffRole.PHARMACIEN,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('Le créateur peut modifier sa facture', async () => {
    const facture = {
      id: factureId,
      userId,
      creeParId: staffId1,
      statut: 'BROUILLON',
      calculerMontants: jest.fn(),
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
    (factureRepo.save as jest.Mock).mockResolvedValue(facture);
    (cacheManager.get as jest.Mock).mockResolvedValue(null);

    // Staff1 (créateur) peut modifier
    await expect(
      facturationService.updateFacture(
        factureId,
        {},
        userId,
        staffId1.toString(),
        StaffRole.PHARMACIEN,
      ),
    ).resolves.toBeDefined();
  });

  it("ADMIN_LOCAL peut modifier n'importe quelle facture", async () => {
    const facture = {
      id: factureId,
      userId,
      creeParId: staffId2, // Créée par staffId2
      statut: 'BROUILLON',
      calculerMontants: jest.fn(),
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
    (factureRepo.save as jest.Mock).mockResolvedValue(facture);
    (cacheManager.get as jest.Mock).mockResolvedValue(null);

    // ADMIN_HOPITAL peut modifier même si ce n'est pas le créateur
    await expect(
      facturationService.updateFacture(
        factureId,
        {},
        userId,
        staffId1.toString(),
        StaffRole.ADMIN_HOPITAL,
      ),
    ).resolves.toBeDefined();
  });
});
