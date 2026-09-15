/**
 * Tests d'intégration — Workflow Consultation → Facturation automatique
 *
 * Scénarios :
 * 1. Consultation générale → facture BROUILLON avec tarif CONSULTATION_GENERALE
 * 2. Consultation spécialisée → facture BROUILLON avec tarif CONSULTATION_SPECIALISEE
 * 3. Modification consultation → aucune nouvelle facture
 * 4. Idempotence : doublon impossible
 * 5. Absence tarif catalogue → erreur explicite
 * 6. Consultation sans département → fallback CONSULTATION_GENERALE
 * 7. Consultation avec tarif spécialisé par département (serviceConcerne)
 */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { NotFoundException } from '@nestjs/common';

import { FacturationService } from '../facturation/facturation.service';
import { Facture, StatutFacture, TypeFacture } from '../facturation/facture.entity';
import { LigneFacture, TypeLigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement } from '../facturation/paiement.entity';
import { Remise } from '../facturation/remise.entity';
import { Tarif, TypeTarif } from '../facturation/tarif.entity';
import { Caution, MouvementCaution } from '../facturation/caution.entity';
import { Assurance, PriseEnCharge } from '../facturation/assurance.entity';
import { Department } from '../department/department.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CurrencyService } from '../common/currency/currency.service';
import { AuditService } from '../audit/audit.service';

describe('Workflow Consultation → Facturation automatique', () => {
  let facturationService: FacturationService;

  // Repos mock
  let factureRepo: any;
  let ligneFactureRepo: any;
  let tarifRepo: any;
  let departmentRepo: any;
  let paiementRepo: any;

  beforeAll(async () => {
    factureRepo = {
      findOne: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
    };

    ligneFactureRepo = {
      create: jest.fn(),
      find: jest.fn(),
    };

    tarifRepo = {
      findOne: jest.fn(),
    };

    departmentRepo = {
      findOne: jest.fn(),
    };

    paiementRepo = {
      find: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FacturationService,
        {
          provide: getRepositoryToken(Facture),
          useValue: factureRepo,
        },
        {
          provide: getRepositoryToken(LigneFacture),
          useValue: ligneFactureRepo,
        },
        {
          provide: getRepositoryToken(Paiement),
          useValue: paiementRepo,
        },
        {
          provide: getRepositoryToken(Remise),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Assurance),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(PriseEnCharge),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Tarif),
          useValue: tarifRepo,
        },
        {
          provide: getRepositoryToken(Caution),
          useValue: {},
        },
        {
          provide: getRepositoryToken(MouvementCaution),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Department),
          useValue: departmentRepo,
        },
        {
          provide: getRepositoryToken(Dispensation),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Hospitalization),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn((cb: any) => cb({ query: jest.fn() })),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
            del: jest.fn().mockResolvedValue(undefined),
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
            convert: jest.fn().mockResolvedValue(100),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
          },
        },
        {
          provide: EventEmitter2,
          useValue: {
            emit: jest.fn(),
          },
        },
      ],
    }).compile();

    facturationService = module.get(FacturationService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =====================
  // Scénario 1 : Consultation générale
  // =====================
  it('1. Consultation générale → facture BROUILLON avec tarif CONSULTATION_GENERALE', async () => {
    // Mock : pas de facture existante (idempotence)
    factureRepo.count.mockResolvedValue(0);
    // Mock : pas de consultation préexistante pour le numéro
    factureRepo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    // Mock : tarif CONSULTATION_GENERALE trouvé
    tarifRepo.findOne.mockResolvedValue({
      id: 1,
      type: TypeTarif.CONSULTATION_GENERALE,
      prixHT: 50,
      tauxTVA: 16,
      prixTTC: 58,
      libelle: 'Consultation générale',
      code: 'CONS-GEN',
    });
    // Mock departmentRepo.findOne (pas de departmentId, pas appelé)
    // Mock : création facture
    const mockSavedLigne = {
      id: 1,
      type: TypeLigneFacture.CONSULTATION,
      description: 'Consultation CONSULTATION_GENERALE #123',
      consultationId: 123,
      quantite: 1,
      prixUnitaire: 50,
      tauxTVA: 16,
      montantHT: 50,
      montantTVA: 8,
      montantTTC: 58,
    };
    const mockSavedFacture = {
      id: 1,
      userId: 42,
      patientId: 7,
      consultationId: 123,
      numeroFacture: 'FACT-2026-00001',
      dateFacture: new Date(),
      type: TypeFacture.CONSULTATION,
      statut: StatutFacture.BROUILLON,
      creeParMembershipId: 'membership-1',
      lignes: [mockSavedLigne],
      montantHT: 50,
      montantTVA: 8,
      montantTTC: 58,
      montantRemise: 0,
      montantNet: 58,
      montantPaye: 0,
      montantRestant: 58,
      calculerMontants: jest.fn(),
    };
    ligneFactureRepo.create.mockReturnValue(mockSavedLigne);
    factureRepo.create.mockReturnValue(mockSavedFacture);
    factureRepo.save
      .mockResolvedValueOnce(mockSavedFacture)  // 1er save
      .mockResolvedValueOnce({                   // 2e save après calculerMontants
        ...mockSavedFacture,
        montantHT: 50,
        montantTVA: 8,
        montantTTC: 58,
        montantNet: 58,
      });

    const result = await facturationService.genererFactureDepuisConsultation(
      123,  // consultationId
      7,    // patientId
      'CONSULTATION_GENERALE',  // typeConsultation
      42,   // userId
      'membership-1',  // membershipId
      undefined,  // pas de departmentId (consultation générale)
    );

    expect(result).toBeDefined();
    expect(result.statut).toBe(StatutFacture.BROUILLON);
    expect(result.type).toBe(TypeFacture.CONSULTATION);
    expect(result.patientId).toBe(7);
    expect(result.consultationId).toBe(123);

    // Vérifier que la ligne de facture a le bon tarif
    expect(ligneFactureRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: TypeLigneFacture.CONSULTATION,
        prixUnitaire: 50,
        montantTTC: 58,
      }),
    );

    // Vérifier que checkFactureExistante a été appelée
    expect(factureRepo.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 42, consultationId: 123 }),
      }),
    );
  });

  // =====================
  // Scénario 2 : Consultation spécialisée
  // =====================
  it('2. Consultation spécialisée → facture avec tarif CONSULTATION_SPECIALISEE + serviceConcerne', async () => {
    const departmentId = 5;
    factureRepo.count.mockResolvedValue(0);
    factureRepo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    // Mock du département : Cardiologie
    departmentRepo.findOne.mockResolvedValue({
      id: departmentId,
      name: 'Cardiologie',
      code: 'CARDIO',
    });

    // Mock tarif spécialisé trouvé via serviceConcerne = department.name
    tarifRepo.findOne.mockResolvedValue({
      id: 10,
      type: TypeTarif.CONSULTATION_SPECIALISEE,
      prixHT: 100,
      tauxTVA: 16,
      prixTTC: 116,
      libelle: 'Consultation spécialisée - Cardiologie',
      code: 'CONS-SPE-CARDIO',
      serviceConcerne: 'Cardiologie',
    });

    const mockSavedLigne = {
      id: 2,
      type: TypeLigneFacture.CONSULTATION,
      description: 'Consultation spécialisée - Cardiologie #456',
      consultationId: 456,
      quantite: 1,
      prixUnitaire: 100,
      tauxTVA: 16,
      montantHT: 100,
      montantTVA: 16,
      montantTTC: 116,
    };
    const mockSavedFacture = {
      id: 2,
      userId: 42,
      patientId: 7,
      consultationId: 456,
      numeroFacture: 'FACT-2026-00002',
      dateFacture: new Date(),
      type: TypeFacture.CONSULTATION,
      statut: StatutFacture.BROUILLON,
      creeParMembershipId: 'membership-1',
      lignes: [mockSavedLigne],
      montantHT: 100,
      montantTVA: 16,
      montantTTC: 116,
      montantNet: 116,
      montantPaye: 0,
      montantRestant: 116,
      calculerMontants: jest.fn(),
    };
    ligneFactureRepo.create.mockReturnValue(mockSavedLigne);
    factureRepo.create.mockReturnValue(mockSavedFacture);
    factureRepo.save
      .mockResolvedValueOnce(mockSavedFacture)
      .mockResolvedValueOnce({ ...mockSavedFacture });

    const result = await facturationService.genererFactureDepuisConsultation(
      456,
      7,
      'CONSULTATION_SPECIALISEE',
      42,
      'membership-1',
      departmentId,
    );

    expect(result).toBeDefined();
    expect(result.statut).toBe(StatutFacture.BROUILLON);
    expect(result.consultationId).toBe(456);
    expect(result.montantTTC).toBe(116);

    // Vérifier que le tarif spécialisé a été cherché par serviceConcerne
    expect(tarifRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: TypeTarif.CONSULTATION_SPECIALISEE,
          serviceConcerne: 'Cardiologie',
          isActive: true,
        }),
      }),
    );
  });

  // =====================
  // Scénario 3 : Idempotence — doublon impossible
  // =====================
  it('3. Une même consultation ne peut pas générer plusieurs factures (idempotence)', async () => {
    // Simuler une facture existante
    // genererNumeroFacture appelle count avec dateFacture (boucle jusqu'à trouver un numéro libre)
    // checkFactureExistante appelle count avec consultationId
    factureRepo.count.mockImplementation((opts: any) => {
      if (opts?.where?.consultationId === 789) return Promise.resolve(1); // checkFactureExistante → existe
      return Promise.resolve(0); // genererNumeroFacture → pas de facture cette année
    });
    const existingFacture = {
      id: 5,
      consultationId: 789,
      statut: StatutFacture.BROUILLON,
      montantTTC: 58,
    };
    factureRepo.findOne.mockResolvedValue(existingFacture);

    const result = await facturationService.genererFactureDepuisConsultation(
      789,
      7,
      'CONSULTATION_GENERALE',
      42,
      'membership-1',
    );

    // Doit retourner la facture existante sans en créer une nouvelle
    expect(result).toEqual(existingFacture);
    expect(ligneFactureRepo.create).not.toHaveBeenCalled(); // Aucune nouvelle ligne
    expect(factureRepo.create).not.toHaveBeenCalled(); // Aucune nouvelle facture
    expect(factureRepo.save).not.toHaveBeenCalled(); // Aucune sauvegarde
  });

  // =====================
  // Scénario 4 : Mise à jour consultation — aucune nouvelle facture
  // =====================
  it('4. La mise à jour d\'une consultation ne génère PAS de nouvelle facture', async () => {
    // Ce test simule l'appel depuis ConsultationService.create() :
    // Si une facture existe déjà, genererFactureDepuisConsultation retourne l'existante
    // (l'idempotence est gérée par le checkFactureExistante)

    factureRepo.count.mockImplementation((opts: any) => {
      if (opts?.where?.consultationId === 999) return Promise.resolve(1); // checkFactureExistante → existe
      return Promise.resolve(0); // genererNumeroFacture
    });
    const existing = {
      id: 10,
      consultationId: 999,
      statut: StatutFacture.BROUILLON,
      montantTTC: 58,
    };
    factureRepo.findOne.mockResolvedValue(existing);

    const result = await facturationService.genererFactureDepuisConsultation(
      999,
      7,
      'CONSULTATION_GENERALE',
      42,
      'membership-1',
    );

    expect(result.id).toBe(10); // Même facture existante
    expect(tarifRepo.findOne).not.toHaveBeenCalled();
    expect(ligneFactureRepo.create).not.toHaveBeenCalled();
    expect(factureRepo.create).not.toHaveBeenCalled();
    expect(factureRepo.save).not.toHaveBeenCalled();
  });

  // =====================
  // Scénario 5 : Absence de tarif dans le catalogue
  // =====================
  it('5. Absence de tarif → erreur NotFoundException + pas de facture créée', async () => {
    const departmentId = 99;
    factureRepo.count.mockResolvedValue(0); // Pas de facture existante
    factureRepo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    // Département existe
    departmentRepo.findOne.mockResolvedValue({
      id: departmentId,
      name: 'Nouveau-Service',
      code: 'NOVO',
    });

    // Aucun tarif trouvé
    tarifRepo.findOne.mockResolvedValue(null);

    await expect(
      facturationService.genererFactureDepuisConsultation(
        1000,
        7,
        'CONSULTATION_GENERALE',
        42,
        'membership-1',
        departmentId,
      ),
    ).rejects.toThrow(
      new NotFoundException(
        'Aucune tarification n\'est configurée pour le département "Nouveau-Service". ' +
        'Veuillez ajouter un tarif dans le catalogue avant de facturer les consultations de ce département.',
      ),
    );

    // Vérifier qu'aucune facture n'a été créée
    expect(ligneFactureRepo.create).not.toHaveBeenCalled();
    expect(factureRepo.create).not.toHaveBeenCalled();
    expect(factureRepo.save).not.toHaveBeenCalled();
  });

  // =====================
  // Scénario 6 : Fallback CONSULTATION_GENERALE
  // =====================
  it('6. Consultation avec département mais sans tarif spécialisé → fallback CONSULTATION_GENERALE', async () => {
    const departmentId = 3;
    factureRepo.count.mockResolvedValue(0);
    factureRepo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    // Département existe
    departmentRepo.findOne.mockResolvedValue({
      id: departmentId,
      name: 'Médecine Interne',
      code: 'MED-INT',
    });

    // 1er appel : CONSULTATION_SPECIALISEE avec serviceConcerne → null
    // 2e appel : CONSULTATION_GENERALE avec serviceConcerne → null
    // 3e appel : CONSULTATION_GENERALE sans serviceConcerne (fallback) → trouvé
    tarifRepo.findOne
      .mockResolvedValueOnce(null)  // spécialisé + serviceConcerne
      .mockResolvedValueOnce(null)  // général + serviceConcerne
      .mockResolvedValueOnce({       // général sans serviceConcerne (fallback)
        id: 1,
        type: TypeTarif.CONSULTATION_GENERALE,
        prixHT: 50,
        tauxTVA: 16,
        prixTTC: 58,
        libelle: 'Consultation générale',
        code: 'CONS-GEN',
      });

    const mockSavedLigne = {
      id: 3,
      type: TypeLigneFacture.CONSULTATION,
      description: 'Consultation générale #2000',
      consultationId: 2000,
      quantite: 1,
      prixUnitaire: 50,
      montantTTC: 58,
    };
    ligneFactureRepo.create.mockReturnValue(mockSavedLigne);
    const mockSavedFacture = {
      id: 3,
      consultationId: 2000,
      statut: StatutFacture.BROUILLON,
      montantTTC: 58,
      calculerMontants: jest.fn(),
    };
    factureRepo.create.mockReturnValue(mockSavedFacture);
    factureRepo.save
      .mockResolvedValueOnce(mockSavedFacture)
      .mockResolvedValueOnce({ ...mockSavedFacture });

    const result = await facturationService.genererFactureDepuisConsultation(
      2000,
      7,
      'CONSULTATION_GENERALE',
      42,
      'membership-1',
      departmentId,
    );

    expect(result).toBeDefined();
    expect(result.statut).toBe(StatutFacture.BROUILLON);
    expect(result.montantTTC).toBe(58);

    // Vérifier le fallback : 3 recherches de tarif
    expect(tarifRepo.findOne).toHaveBeenCalledTimes(3);
  });

  // =====================
  // Scénario 7 : Consultation sans département
  // =====================
  it('7. Consultation sans département → fallback CONSULTATION_GENERALE', async () => {
    factureRepo.count.mockResolvedValue(0);
    factureRepo.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

    // Fallback CONSULTATION_GENERALE trouvé
    tarifRepo.findOne.mockResolvedValue({
      id: 1,
      type: TypeTarif.CONSULTATION_GENERALE,
      prixHT: 50,
      tauxTVA: 16,
      prixTTC: 58,
      libelle: 'Consultation générale',
      code: 'CONS-GEN',
    });

    const mockSavedLigne = {
      id: 4,
      type: TypeLigneFacture.CONSULTATION,
      description: 'Consultation générale #3000',
      consultationId: 3000,
      quantite: 1,
      prixUnitaire: 50,
      montantTTC: 58,
    };
    ligneFactureRepo.create.mockReturnValue(mockSavedLigne);
    const mockSavedFacture = {
      id: 4,
      consultationId: 3000,
      statut: StatutFacture.BROUILLON,
      montantTTC: 58,
      calculerMontants: jest.fn(),
    };
    factureRepo.create.mockReturnValue(mockSavedFacture);
    factureRepo.save
      .mockResolvedValueOnce(mockSavedFacture)
      .mockResolvedValueOnce({ ...mockSavedFacture });

    const result = await facturationService.genererFactureDepuisConsultation(
      3000,
      7,
      'CONSULTATION_GENERALE',
      42,
      'membership-1',
      undefined,  // Pas de departmentId
    );

    expect(result).toBeDefined();
    expect(result.statut).toBe(StatutFacture.BROUILLON);

    // Aucune recherche de département
    expect(departmentRepo.findOne).not.toHaveBeenCalled();
    // fallback CONSULTATION_GENERALE trouvé
    expect(tarifRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          type: TypeTarif.CONSULTATION_GENERALE,
        }),
      }),
    );
  });
});
