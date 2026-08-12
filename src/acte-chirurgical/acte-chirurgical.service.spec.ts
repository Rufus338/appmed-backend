import { Test, TestingModule } from '@nestjs/testing';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Staff, StaffRole } from '../staff/staff.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { AuditService } from '../audit/audit.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { SubscriptionLimitsService } from '../subscription/subscription-limits.service';
import { CatalogueActeService } from './catalogue-acte.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { FacturationService } from '../facturation/facturation.service';
import type { Cache } from 'cache-manager';

describe('ActeChirurgicalService', () => {
  let service: ActeChirurgicalService;
  let acteRepo: Repository<ActeChirurgical>;
  let patientRepo: Repository<Patient>;
  let consultationRepo: Repository<Consultation>;
  let dossierRepo: Repository<DossierMedical>;
  let testingModule: TestingModule; // ✅ Fix: Variable pour le module de test

  const mockUser: User = { id: 1 } as User;
  const mockMembership: any = {
    id: 'membership-1',
    structureId: 'structure-1',
    user: mockUser,
    role: StaffRole.MEDECIN,
    isActive: true,
    isDeleted: false,
    hasAdminRoles: jest.fn().mockReturnValue(false),
    hasMedicalRoles: () => true,
    isCurrentlyActive: () => true,
  };
  const mockStaff: Staff = {
    id: 1,
    user: mockUser,
    role: StaffRole.MEDECIN,
    isActive: true, // ✅ Fix: Ajouter isActive pour les tests
    isDeleted: false, // ✅ Fix: Ajouter isDeleted pour les tests
  } as Staff;
  const mockPatient: Patient = { id: 1, user: mockUser } as Patient;
  const mockConsultation: Consultation = {
    id: 1,
    patient: mockPatient,
    user: mockUser,
  } as Consultation;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActeChirurgicalService,
        {
          provide: getRepositoryToken(ActeChirurgical),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
            remove: jest.fn(),
            count: jest.fn().mockResolvedValue(0),
            createQueryBuilder: jest.fn(() => ({
              leftJoinAndSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              orderBy: jest.fn().mockReturnThis(),
              skip: jest.fn().mockReturnThis(),
              take: jest.fn().mockReturnThis(),
              getManyAndCount: jest.fn(),
              getOne: jest.fn().mockResolvedValue(null),
            })),
          },
        },
        {
          provide: getRepositoryToken(Patient),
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
          provide: getRepositoryToken(DossierMedical),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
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
          provide: SubscriptionLimitsService,
          useValue: {
            checkLimit: jest.fn().mockResolvedValue(true),
            checkSurgeryLimit: jest.fn().mockResolvedValue(undefined),
            incrementUsage: jest.fn(),
          },
        },
        {
          provide: CatalogueActeService,
          useValue: {
            resoudreActe: jest.fn().mockResolvedValue(null),
            resoudreParCategorie: jest.fn().mockResolvedValue(null),
            findAll: jest.fn().mockResolvedValue([]),
            seedCatalogue: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: EventEmitter2,
          useValue: {
            emit: jest.fn(),
            emitAsync: jest.fn(),
          },
        },
        {
          provide: FacturationService,
          useValue: {
            // ✅ Par défaut : acte payé → réalisation autorisée (les tests
            // existants de validerActe/update supposent ce comportement).
            getStatutFacturationActe: jest.fn().mockResolvedValue({
              facture: { id: 1 },
              paye: true,
              statut: 'PAYEE',
            }),
            getStatutsFacturationActes: jest.fn().mockResolvedValue({}),
          },
        },
      ],
    }).compile();

    testingModule = module; // ✅ Fix: Sauvegarder la référence du module
    service = module.get<ActeChirurgicalService>(ActeChirurgicalService);
    acteRepo = module.get<Repository<ActeChirurgical>>(
      getRepositoryToken(ActeChirurgical),
    );
    patientRepo = module.get<Repository<Patient>>(getRepositoryToken(Patient));
    consultationRepo = module.get<Repository<Consultation>>(
      getRepositoryToken(Consultation),
    );
    dossierRepo = module.get<Repository<DossierMedical>>(
      getRepositoryToken(DossierMedical),
    );

    // ✅ Fix: Mocker staffRepo.findOne pour ensureStaffInStructure
    const staffRepo = module.get<Repository<Staff>>(getRepositoryToken(Staff));
    jest.spyOn(staffRepo, 'findOne').mockResolvedValue(mockStaff);

    const userRepo = module.get<Repository<User>>(getRepositoryToken(User));
    jest.spyOn(userRepo, 'findOne').mockResolvedValue(mockUser);

    const membershipRepo = module.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
    jest
      .spyOn(membershipRepo, 'find')
      .mockImplementation(async (options: any) => {
        const rawIds = options?.where?.id;
        const normalizedIds = Array.isArray(rawIds)
          ? rawIds
          : Array.isArray(rawIds?._value)
            ? rawIds._value
            : Array.isArray(rawIds?.value)
              ? rawIds.value
              : [];
        return normalizedIds.map((id: string) => ({ id })) as any;
      });
  });

  describe('create', () => {
    it('doit créer un acte chirurgical', async () => {
      const createDto = {
        dateOperation: new Date().toISOString(),
        indication: 'Appendicite aiguë',
        diagnosticPreOp: 'Appendicite',
        typeIntervention: 'Chirurgie générale',
        deroulement: 'Déroulement normal',
        constats: 'Constats per-opératoires',
        actesPoses: 'Appendicectomie réalisée',
        surveillancePostOp: 'Surveillance standard',
        chirurgienPrincipal: 'Dr X',
        assistantMembershipIds: ['assistant-1', 'assistant-2'],
        anesthesisteMembershipIds: ['anesthesiste-1'],
        patientId: 1,
        consultationId: 1,
      };

      jest.spyOn(patientRepo, 'findOne').mockResolvedValue(mockPatient);
      jest
        .spyOn(consultationRepo, 'findOne')
        .mockResolvedValue(mockConsultation);
      jest.spyOn(acteRepo, 'count').mockResolvedValue(0);

      // Le service utilise new ActeChirurgical() au lieu de acteRepo.create()
      const savedActe = {
        id: 1,
        patient: mockPatient,
        consultation: mockConsultation,
        medecin: mockUser,
        dateOperation: new Date(createDto.dateOperation),
        constats: createDto.constats,
        typeIntervention: createDto.typeIntervention,
        deroulement: createDto.deroulement,
        indication: createDto.indication,
        diagnosticPreOp: createDto.diagnosticPreOp,
        actesPoses: createDto.actesPoses,
        surveillancePostOp: createDto.surveillancePostOp,
        chirurgienPrincipal: createDto.chirurgienPrincipal,
        assistantMembershipIds: createDto.assistantMembershipIds,
        anesthesisteMembershipIds: createDto.anesthesisteMembershipIds,
      };

      jest.spyOn(acteRepo, 'save').mockResolvedValue(savedActe as any);

      const result = await service.create(
        createDto,
        mockMembership,
        mockUser.id,
      );

      expect(patientRepo.findOne).toHaveBeenCalledWith({
        where: { id: createDto.patientId, user: { id: mockUser.id } },
      });
      expect(consultationRepo.findOne).toHaveBeenCalledWith({
        where: {
          id: createDto.consultationId,
          patient: { id: mockPatient.id },
        },
      });
      expect(acteRepo.save).toHaveBeenCalled();
      expect(result).toHaveProperty('id', 1);
    });

    it("devrait lancer une exception si le patient n'est pas trouvé", async () => {
      const createDto = { patientId: 1 } as any;
      jest.spyOn(patientRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(acteRepo, 'count').mockResolvedValue(0);

      await expect(
        service.create(createDto, mockMembership, mockUser.id),
      ).rejects.toThrow('Patient non trouvé');
    });

    it("devrait lancer une exception si la consultation n'est pas trouvée", async () => {
      jest.spyOn(acteRepo, 'count').mockResolvedValue(0);
      const createDto = {
        patientId: 1,
        consultationId: 1,
        assistantIds: [1, 2], // ✅ Fix: Ajouter assistantIds pour passer la validation
        anesthesisteIds: [3], // ✅ Fix: Ajouter anesthesisteIds pour passer la validation
      } as any;
      jest.spyOn(patientRepo, 'findOne').mockResolvedValue(mockPatient);
      jest.spyOn(consultationRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.create(createDto, mockMembership, mockUser.id),
      ).rejects.toThrow('Consultation liée non trouvée');
    });
  });

  describe('findAll', () => {
    it("devrait retourner une liste paginée d'actes chirurgicaux", async () => {
      const actes = [{ id: 1 }, { id: 2 }];
      const total = 2;
      const getManyAndCount = jest.fn().mockResolvedValue([actes, total]);
      const createQueryBuilder: any = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount,
      };
      jest
        .spyOn(acteRepo, 'createQueryBuilder')
        .mockReturnValue(createQueryBuilder);

      const result = await service.findAll(
        mockStaff,
        1,
        '2023-01-01',
        '2023-12-31',
        1,
        10,
      );

      expect(result.data).toEqual(actes);
      expect(result.total).toEqual(total);
    });

    it("devrait enrichir les actes avec le statut de facturation (batch)", async () => {
      const actes = [{ id: 1 }, { id: 2 }] as any[];
      const total = 2;
      const getManyAndCount = jest.fn().mockResolvedValue([actes, total]);
      const createQueryBuilder: any = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount,
      };
      jest
        .spyOn(acteRepo, 'createQueryBuilder')
        .mockReturnValue(createQueryBuilder);

      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest
        .mocked(facturationService.getStatutsFacturationActes)
        .mockResolvedValue({
          1: { factureId: 10, paye: true, statut: 'PAYEE' },
          2: { factureId: 11, paye: false, statut: 'NON_PAYEE' },
        });

      const result = await service.findAll(
        mockStaff,
        undefined,
        undefined,
        undefined,
        1,
        10,
      );

      expect(result.data[0].statutFacturation).toEqual({
        factureId: 10,
        paye: true,
        statut: 'PAYEE',
      });
      expect(result.data[1].statutFacturation).toEqual({
        factureId: 11,
        paye: false,
        statut: 'NON_PAYEE',
      });
      expect(facturationService.getStatutsFacturationActes).toHaveBeenCalledWith(
        [1, 2],
        mockUser.id,
      );
    });
  });

  describe('findOne', () => {
    it('devrait retourner un acte chirurgical par id', async () => {
      const mockActe = { id: 1, user: mockUser, patient: mockPatient } as any;
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockActe),
      };
      jest
        .spyOn(acteRepo, 'createQueryBuilder')
        .mockReturnValue(queryBuilder as any);

      const result = await service.findOne(1, mockStaff);
      expect(result).toEqual(mockActe);
      expect(acteRepo.createQueryBuilder).toHaveBeenCalledWith('a');
      expect(queryBuilder.where).toHaveBeenCalledWith('a.id = :id', { id: 1 });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('a.userId = :userId', {
        userId: mockUser.id,
      });
    });

    it("devrait lancer une exception si l'acte n'est pas trouvé", async () => {
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      jest
        .spyOn(acteRepo, 'createQueryBuilder')
        .mockReturnValue(queryBuilder as any);

      await expect(service.findOne(1, mockStaff)).rejects.toThrow(
        'Acte chirurgical introuvable',
      );
    });
  });

  describe('update', () => {
    it('devrait mettre à jour un acte chirurgical', async () => {
      const updateDto = { indication: 'nouvelle' };
      const mockActeWithAuthor = {
        id: 1,
        indication: 'ancienne',
        medecin: { id: 1 },
        createdByMembershipId: mockMembership.id,
        user: mockUser,
      } as any;
      jest.spyOn(service, 'findOne').mockResolvedValue(mockActeWithAuthor);
      jest
        .spyOn(acteRepo, 'save')
        .mockResolvedValue({ ...mockActeWithAuthor, ...updateDto } as any);

      const result = await service.update(
        1,
        updateDto,
        mockMembership,
        mockUser.id,
      );
      expect(result.indication).toEqual('nouvelle');
    });
  });

  describe('remove', () => {
    it('devrait supprimer un acte chirurgical', async () => {
      const adminStaff: StaffMembership = {
        id: 'admin-membership-id',
        identityId: 'admin-identity-id',
        structureId: 'structure-1',
        status: 'active',
        roles: [{ role: StaffRole.ADMIN_LOCAL, active: true }],
        getActiveRoles: () => [{ role: StaffRole.ADMIN_LOCAL, active: true }],
        isCurrentlyActive: () => true,
        hasAdminRoles: () => true,
      } as any;
      const mockActe = { id: 1, user: mockUser } as any;
      jest.spyOn(service, 'findOne').mockResolvedValue(mockActe);
      jest.spyOn(acteRepo, 'remove').mockResolvedValue(mockActe);
      await service.remove(1, adminStaff, mockUser.id);
      expect(acteRepo.remove).toHaveBeenCalledWith(mockActe);
    });
  });

  describe('validate', () => {
    it('devrait valider un acte et créer un nouveau dossier médical', async () => {
      const acte = {
        id: 1,
        patient: { id: 1 },
        indication: 'Appendicite',
        typeIntervention: 'Chirurgie',
        surveillancePostOp: 'RAS',
        constats: 'RAS',
        actesPoses: 'Appendicectomie',
      };
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);
      jest.spyOn(dossierRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(dossierRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(dossierRepo, 'save').mockResolvedValue({} as any);

      const mockActeWithUser = {
        id: 1,
        patient: { id: 1 },
        user: mockUser,
      } as any;
      jest.spyOn(service, 'findOne').mockResolvedValue(mockActeWithUser);
      const result = await service.validate(1, { user: { id: mockUser.id } });

      expect(dossierRepo.create).toHaveBeenCalled();
      expect(dossierRepo.save).toHaveBeenCalled();
      expect(result).toEqual({
        message: 'Acte validé et injecté dans le dossier médical.',
      });
    });

    it('devrait valider un acte et mettre à jour un dossier médical existant', async () => {
      const acte = {
        id: 1,
        patient: { id: 1 },
        user: mockUser, // ✅ Fix: Ajouter user pour que le test fonctionne
        indication: 'Appendicite',
        typeIntervention: 'Chirurgie',
        surveillancePostOp: 'RAS',
        constats: 'RAS',
        actesPoses: 'Appendicectomie',
      };
      const dossier = {
        id: 1,
        patient: { id: 1 },
        diagnosticsConfirmes: [],
        examensSignificatifs: [],
      };
      // ✅ Fix: Mocker findOne une seule fois avec toutes les propriétés nécessaires
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);
      jest.spyOn(dossierRepo, 'findOne').mockResolvedValue(dossier as any);
      jest.spyOn(dossierRepo, 'save').mockResolvedValue({} as any);

      await service.validate(1, { user: { id: mockUser.id } });

      expect(dossierRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          diagnosticsConfirmes: expect.arrayContaining([acte.constats]),
        }),
      );
    });
  });

  describe('validerActe', () => {
    it("devrait valider un acte et l'injecter dans le dossier", async () => {
      const acte = {
        id: 1,
        valide: false,
        injecteDansDossier: false,
        patient: { id: 1 },
        user: mockUser, // ✅ Fix: Ajouter user pour que le test fonctionne
        dateOperation: new Date(),
        chirurgienPrincipal: 'Dr. Strange',
        constats: 'RAS',
        surveillancePostOp: 'RAS',
      };
      // ✅ Fix: Mocker findOne une seule fois avec toutes les propriétés nécessaires
      jest.spyOn(acteRepo, 'findOne').mockResolvedValue(acte as any);
      jest.spyOn(dossierRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(dossierRepo, 'save').mockResolvedValue({} as any);
      jest.spyOn(acteRepo, 'save').mockResolvedValue({
        ...acte,
        valide: true,
        injecteDansDossier: true,
      } as any);

      const result = await service.validerActe(1, mockMembership, mockUser.id);

      expect(acteRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1, user: { id: mockUser.id } },
        relations: ['patient', 'medecinMembership'],
      });
      expect(dossierRepo.create).toHaveBeenCalled();
      expect(dossierRepo.save).toHaveBeenCalled();
      expect(acteRepo.save).toHaveBeenCalledWith({
        ...acte,
        valide: true,
        injecteDansDossier: true,
      });
      expect(result.valide).toBe(true);
      expect(result.injecteDansDossier).toBe(true);
    });

    it("devrait lancer une exception si l'acte à valider est introuvable", async () => {
      jest.spyOn(acteRepo, 'findOne').mockResolvedValue(null);
      await expect(
        service.validerActe(1, mockMembership, mockUser.id),
      ).rejects.toThrow('Acte non trouvé');
    });
  });

  // ============ WORKFLOW : VÉRIFICATION DU PAIEMENT ============

  describe('Workflow paiement (réalisation bloquée si non payé)', () => {
    const buildActe = (overrides: any = {}) => ({
      id: 1,
      statut: 'PROGRAMME',
      patient: { id: 1 },
      user: mockUser,
      createdByMembershipId: mockMembership.id,
      ...overrides,
    });

    beforeEach(() => {
      // Réinitialiser le mock de FacturationService pour chaque test
      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest.mocked(facturationService.getStatutFacturationActe).mockReset();
    });

    it("Scénario 2 — ne doit PAS passer en PREPARATION si la facture n'est pas payée", async () => {
      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest.mocked(facturationService.getStatutFacturationActe).mockResolvedValue({
        facture: { id: 10 } as any,
        paye: false,
        statut: 'NON_PAYEE',
      } as any);

      const acte = buildActe();
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);

      await expect(
        service.update(1, { statut: 'PREPARATION' } as any, mockMembership, mockUser.id),
      ).rejects.toThrow('paiement de l\'acte est requis');
    });

    it("Scénario 3 — doit permettre de passer en PREPARATION si la facture est payée", async () => {
      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest.mocked(facturationService.getStatutFacturationActe).mockResolvedValue({
        facture: { id: 10 } as any,
        paye: true,
        statut: 'PAYEE',
      } as any);

      const acte = buildActe({ statut: 'PROGRAMME' });
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);
      jest.spyOn(acteRepo, 'save').mockResolvedValue({
        ...acte,
        statut: 'PREPARATION',
      } as any);

      const result = await service.update(
        1,
        { statut: 'PREPARATION' } as any,
        mockMembership,
        mockUser.id,
      );
      expect(result.statut).toEqual('PREPARATION');
    });

    it("Scénario 2 — ne doit PAS valider l'acte si la facture n'est pas payée", async () => {
      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest.mocked(facturationService.getStatutFacturationActe).mockResolvedValue({
        facture: { id: 10 } as any,
        paye: false,
        statut: 'PARTIELLE',
      } as any);

      jest.spyOn(acteRepo, 'findOne').mockResolvedValue(buildActe() as any);

      await expect(
        service.validerActe(1, mockMembership, mockUser.id),
      ).rejects.toThrow('paiement complet de l\'acte est requis');
    });

    it("Scénario 2 — ne doit PAS passer en REALISE si la facture n'est pas payée", async () => {
      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest.mocked(facturationService.getStatutFacturationActe).mockResolvedValue({
        facture: { id: 10 } as any,
        paye: false,
        statut: 'NON_PAYEE',
      } as any);

      const acte = buildActe({ statut: 'PREPARATION' });
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);

      await expect(
        service.update(1, { statut: 'REALISE' } as any, mockMembership, mockUser.id),
      ).rejects.toThrow('paiement de l\'acte est requis');
    });

    it("Scénario 1 — doit permettre la mise à jour de la programmation sans facture (EN_ATTENTE)", async () => {
      const facturationService = testingModule.get<FacturationService>(
        FacturationService,
      );
      jest.mocked(facturationService.getStatutFacturationActe).mockResolvedValue({
        facture: null,
        paye: false,
        statut: 'EN_ATTENTE',
      });

      const acte = buildActe({ statut: 'PROGRAMME' });
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);
      jest.spyOn(acteRepo, 'save').mockResolvedValue({
        ...acte,
        salleBloc: 'Salle 3',
      } as any);

      const result = await service.update(
        1,
        { salleBloc: 'Salle 3' } as any,
        mockMembership,
        mockUser.id,
      );
      expect(result.salleBloc).toEqual('Salle 3');
    });

    it("Scénario 5 — doit refuser la modification par un non-créateur", async () => {
      const autreMembership: StaffMembership = {
        id: 'autre-membership',
        structureId: 'structure-1',
        hasAdminRoles: jest.fn().mockReturnValue(false),
      } as any;

      const acte = buildActe({ createdByMembershipId: 'creator-1' });
      jest.spyOn(service, 'findOne').mockResolvedValue(acte as any);

      await expect(
        service.update(1, { salleBloc: 'X' } as any, autreMembership, mockUser.id),
      ).rejects.toThrow('Seul le membership ayant créé le protocole peut le modifier.');
    });

    it("doit invalider le cache des actes après un paiement (PAIEMENT_ENREGISTRE)", async () => {
      const cacheManager = testingModule.get<Cache>(CACHE_MANAGER);
      const getSpy = jest
        .spyOn(cacheManager, 'get')
        .mockResolvedValue(1);
      const setSpy = jest
        .spyOn(cacheManager, 'set')
        .mockResolvedValue(undefined);

      await service.handlePaiementEnregistre({
        factureId: 10,
        userId: mockUser.id,
        montantPaye: 5000,
        montantRestantApres: 0,
        statutFacture: 'PAYEE',
        lignesFactureIds: [1],
      } as any);

      // La version du cache doit être bumpée (1 → 2) pour invalider les actes en cache
      expect(getSpy).toHaveBeenCalled();
      expect(setSpy).toHaveBeenCalledWith(
        'actes:cache-version:' + mockUser.id,
        2,
        24 * 60 * 60 * 1000,
      );
    });
  });
});
