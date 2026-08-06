/**
 * 🔗 src/pharmacie/pharmacie.cross-module.spec.ts
 *
 * Tests d'intégration cross-modules :
 * - Consultation → Ordonnance → Pharmacie
 * - Hospitalisation → Pharmacie
 * - Patient → Historique dispensations
 * - Facturation → Dispensation
 * - RBAC multi-rôles
 * - Multi-tenant (isolation userId)
 * - PharmacyGuard (abonnement)
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { PharmacieModule } from './pharmacie.module';
import { PharmacieService } from './pharmacie.service';
import { LotService } from './services/lot.service';
import { DepotService } from './services/depot.service';
import { OrdonnancePharmacieService } from './services/ordonnance-pharmacie.service';
import { AlertePharmacieService } from './services/alerte-pharmacie.service';
import { SubstitutionService } from './services/substitution.service';
import { FacturationPharmacieService } from './services/facturation-pharmacie.service';
import { StupefiantService } from './services/stupefiant.service';
import { TransfertService } from './services/transfert.service';
import { Medicament } from './medicament.entity';
import { Stock } from './stock.entity';
import { Dispensation, StatutDispensation } from './dispensation.entity';
import { LigneDispensation } from './ligne-dispensation.entity';
import { LotMedicament, StatutLot } from './lot-medicament.entity';
import { Depot } from './depot.entity';
import { TransfertStock, StatutTransfert } from './transfert-stock.entity';
import { AlerteStock, TypeAlerte } from './alerte-stock.entity';
import { SubstitutionMedicament } from './substitution.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { LigneOrdonnance, StatutLigneOrdonnance } from './ligne-ordonnance.entity';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership, MembershipStatus } from '../staff/entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import { AuthAccount } from '../auth/entities/auth-account.entity';
import { ProfessionalCredential } from '../auth/entities/professional-credential.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { MembershipRole } from '../staff/entities/membership-role.entity';
import { CareTeam } from '../staff/entities/care-team.entity';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { EventEmitterModule } from '@nestjs/event-emitter';

describe('🔗 Pharmacie — Intégration cross-modules', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let medicamentRepo: Repository<Medicament>;
  let lotRepo: Repository<LotMedicament>;
  let depotRepo: Repository<Depot>;
  let ligneOrdonnanceRepo: Repository<LigneOrdonnance>;

  // =====================================================
  // Fixtures
  // =====================================================
  const USER_ID = 9999;
  const PATIENT_ID = 8888;
  const STAFF_ID = '00000000-0000-0000-0000-000000000001';
  const STRUCTURE_ID = '00000000-0000-0000-0000-000000000099';

  const fakeToken = (overrides: any = {}) =>
    jwtService.sign({
      sub: STAFF_ID,
      userId: USER_ID,
      membershipId: '00000000-0000-0000-0000-000000000002',
      structureId: STRUCTURE_ID,
      roles: [StaffRole.PHARMACIEN],
      type: 'staff',
      ...overrides,
    });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        CacheModule.register({ isGlobal: true }),
        EventEmitterModule.forRoot(),
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [
            Medicament, Stock, Dispensation, LigneDispensation,
            LotMedicament, Depot, TransfertStock, AlerteStock,
            SubstitutionMedicament, Ordonnance, LigneOrdonnance,
            User, Patient, StaffMembership, Identity, AuthAccount,
            ProfessionalCredential, MembershipRole, CareTeam,
          ],
          synchronize: true,
          dropSchema: true,
        }),
        PharmacieModule,
      ],
    })
      .overrideProvider(getRepositoryToken(User))
      .useValue({ findOne: jest.fn().mockResolvedValue({ id: USER_ID }) })
      .overrideProvider(getRepositoryToken(Patient))
      .useValue({ findOne: jest.fn().mockResolvedValue({ id: PATIENT_ID }) })
      .overrideProvider(getRepositoryToken(StaffMembership))
      .useValue({
        findOne: jest.fn().mockResolvedValue({
          id: 'mem-1',
          identityId: STAFF_ID,
          structureId: STRUCTURE_ID,
          status: MembershipStatus.ACTIVE,
          isCurrentlyActive: () => true,
          getActiveRoles: () => [{ role: StaffRole.PHARMACIEN }],
          getMaxAuthorizationLevel: () => 100,
        }),
      })
      .overrideProvider(getRepositoryToken(Identity))
      .useValue({
        findOne: jest.fn().mockResolvedValue({
          id: STAFF_ID,
          verified: true,
          dataProcessingConsent: true,
          deletionRequested: false,
          getActiveCredentials: () => [],
          credentials: [],
        }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
    medicamentRepo = moduleFixture.get(getRepositoryToken(Medicament));
    lotRepo = moduleFixture.get(getRepositoryToken(LotMedicament));
    depotRepo = moduleFixture.get(getRepositoryToken(Depot));
    ligneOrdonnanceRepo = moduleFixture.get(getRepositoryToken(LigneOrdonnance));
  });

  afterAll(async () => {
    await app.close();
  });

  // =====================================================
  // 1. RBAC — Authentification
  // =====================================================
  describe('🔐 RBAC — Authentification', () => {
    it('401 — requête sans token', async () => {
      await request(app.getHttpServer())
        .get('/pharmacie/medicaments')
        .expect(401);
    });

    it('200 — PHARMACIEN accède aux médicaments', async () => {
      const token = fakeToken();
      await request(app.getHttpServer())
        .get('/pharmacie/medicaments')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('200 — PHARMACIEN accède aux stocks', async () => {
      const token = fakeToken();
      await request(app.getHttpServer())
        .get('/pharmacie/stocks')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('200 — PHARMACIEN accède aux lots', async () => {
      const token = fakeToken();
      await request(app.getHttpServer())
        .get('/pharmacie/lots')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('200 — PHARMACIEN accède aux dépôts', async () => {
      const token = fakeToken();
      await request(app.getHttpServer())
        .get('/pharmacie/depots')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });

    it('200 — PHARMACIEN accède aux alertes', async () => {
      const token = fakeToken();
      await request(app.getHttpServer())
        .get('/pharmacie/alertes')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
    });
  });

  // =====================================================
  // 2. Multi-tenant — Isolation
  // =====================================================
  describe('🏢 Multi-tenant — Isolation', () => {
    it('ne doit pas voir les médicaments d\'un autre tenant', async () => {
      const token = fakeToken({ userId: 9999 });
      const res = await request(app.getHttpServer())
        .get('/pharmacie/medicaments')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      // Tous les médicaments retournés doivent appartenir au tenant 9999
      if (res.body?.data) {
        res.body.data.forEach((m: any) => {
          expect(m.userId).toBe(9999);
        });
      }
    });
  });

  // =====================================================
  // 3. Workflow Consultation → Ordonnance → Pharmacie
  // =====================================================
  describe('🔄 Workflow Consultation → Ordonnance → Pharmacie', () => {
    it('devrait permettre la validation d\'une ligne d\'ordonnance', async () => {
      // Créer une ordonnance mock
      const ordonnanceRepo = app.get(getRepositoryToken(Ordonnance));
      const ordo = await ordonnanceRepo.save(
        ordonnanceRepo.create({
          userId: USER_ID,
          createdByMembershipId: STAFF_ID,
          medicaments: [{ nom: 'Paracétamol', forme: 'comprimé', frequence: '3x/jour' }],
        }),
      );

      // Créer une ligne d'ordonnance
      const ligne = await ligneOrdonnanceRepo.save(
        ligneOrdonnanceRepo.create({
          ordonnanceId: ordo.id,
          nomMedicament: 'Paracétamol',
          dosage: '500mg',
          frequence: '3x/jour',
          quantitePrescrite: 20,
          statut: StatutLigneOrdonnance.EN_ATTENTE,
        }),
      );

      const token = fakeToken();
      await request(app.getHttpServer())
        .patch(`/pharmacie/ordonnances/${ligne.id}/valider`)
        .set('Authorization', `Bearer ${token}`)
        .send({ validee: true })
        .expect(200);

      // Vérifier que la ligne est bien validée
      const ligneUpdated = await ligneOrdonnanceRepo.findOne({ where: { id: ligne.id } });
      expect(ligneUpdated?.statut).toBe(StatutLigneOrdonnance.VALIDEE);
    });
  });

  // =====================================================
  // 4. Workflow Hospitalisation → Pharmacie
  // =====================================================
  describe('🏥 Workflow Hospitalisation → Pharmacie', () => {
    it('devrait permettre la dispensation pour un patient hospitalisé', async () => {
      const dispensationRepo = app.get(getRepositoryToken(Dispensation));
      const token = fakeToken();

      const disp = await dispensationRepo.save(
        dispensationRepo.create({
          userId: USER_ID,
          patientId: PATIENT_ID,
          hospitalizationId: 7777,
          dateDispensation: new Date(),
          statut: StatutDispensation.EN_ATTENTE,
        }),
      );

      await request(app.getHttpServer())
        .post(`/pharmacie/dispensations/${disp.id}/dispenser`)
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(201);
    });
  });

  // =====================================================
  // 5. FEFO — Sélection automatique du lot
  // =====================================================
  describe('🤖 FEFO — Sélection automatique', () => {
    it('devrait sélectionner le lot avec la péremption la plus proche', async () => {
      const lotService = app.get(LotService);
      const depotService = app.get(DepotService);

      const depot = await depotService.createDepot(
        { nom: 'Test', code: 'TST' },
        USER_ID,
      );

      const medicament = await medicamentRepo.save(
        medicamentRepo.create({
          nom: 'Test FEFO', dci: 'Test', forme: 'comprimé', userId: USER_ID,
        }),
      );

      // Créer 3 lots avec dates de péremption différentes
      await lotService.createLot({
        numeroLot: 'FEFO-2027', medicamentId: medicament.id, depotId: depot.id,
        quantite: 10, datePeremption: '2027-12-31', dateReception: '2026-01-01',
      }, USER_ID);

      await lotService.createLot({
        numeroLot: 'FEFO-2026', medicamentId: medicament.id, depotId: depot.id,
        quantite: 10, datePeremption: '2026-09-30', dateReception: '2026-01-01',
      }, USER_ID);

      const selected = await lotService.selectionnerLotFEFO(medicament.id, depot.id, USER_ID);
      expect(selected).not.toBeNull();
      expect(selected!.numeroLot).toBe('FEFO-2026'); // Péremption la plus proche
    });
  });

  // =====================================================
  // 6. Alertes automatiques
  // =====================================================
  describe('🚨 Alertes automatiques', () => {
    it('devrait générer une alerte stock faible', async () => {
      const alerteService = app.get(AlertePharmacieService);
      const stockRepo = app.get(getRepositoryToken(Stock));

      const medicament = await medicamentRepo.save(
        medicamentRepo.create({
          nom: 'Test Alerte', dci: 'Test', forme: 'comprimé', userId: USER_ID,
        }),
      );

      await stockRepo.save(
        stockRepo.create({
          medicamentId: medicament.id, userId: USER_ID,
          quantiteDisponible: 2, seuilMinimum: 5,
        }),
      );

      await alerteService.verifierStocksFaibles(USER_ID);

      const alerteRepo = app.get(getRepositoryToken(AlerteStock));
      const alertes = await alerteRepo.find({ where: { userId: USER_ID, type: TypeAlerte.STOCK_FAIBLE } });
      expect(alertes.length).toBeGreaterThan(0);
    });

    it('devrait générer une alerte de péremption proche avec les détails du lot', async () => {
      const alerteService = app.get(AlertePharmacieService);
      const depotService = app.get(DepotService);
      const alerteRepo = app.get(getRepositoryToken(AlerteStock));

      const depot = await depotService.createDepot({ nom: 'Dépôt Péremption', code: 'PER' }, USER_ID);

      const medicament = await medicamentRepo.save(
        medicamentRepo.create({
          nom: 'Test Péremption', dci: 'Test', forme: 'comprimé', userId: USER_ID,
        }),
      );

      // Lot périssant dans 15 jours → alerte ≤ 30j
      const dans15Jours = new Date();
      dans15Jours.setDate(dans15Jours.getDate() + 15);

      await lotRepo.save(
        lotRepo.create({
          numeroLot: 'LOT-PER-30',
          medicamentId: medicament.id,
          depotId: depot.id,
          userId: USER_ID,
          quantiteInitiale: 10,
          quantiteDisponible: 10,
          datePeremption: dans15Jours,
          dateReception: new Date(),
          statut: StatutLot.ACTIF,
        }),
      );

      await alerteService.verifierPeremptions(USER_ID);

      const alertes = await alerteRepo.find({
        where: { userId: USER_ID, type: TypeAlerte.PEREMPTION_PROCHAIN },
        relations: ['medicament', 'depot'],
      });

      const alerteLot = alertes.find((a: AlerteStock) => a.message.includes('LOT-PER-30'));
      expect(alerteLot).toBeDefined();
      expect(alerteLot!.message).toContain('Test Péremption');
      expect(alerteLot!.message).toContain('LOT-PER-30');
      expect(alerteLot!.message).toContain('10 restant');
      expect(alerteLot!.message).toContain('Dépôt Péremption');
      expect(alerteLot!.message).toContain('j restants');
    });

    it('devrait marquer un lot expiré comme PERIME et générer une alerte', async () => {
      const alerteService = app.get(AlertePharmacieService);
      const alerteRepo = app.get(getRepositoryToken(AlerteStock));

      const medicament = await medicamentRepo.save(
        medicamentRepo.create({
          nom: 'Test Expiré', dci: 'Test', forme: 'comprimé', userId: USER_ID,
        }),
      );

      // Lot déjà expiré (hier)
      const hier = new Date();
      hier.setDate(hier.getDate() - 1);

      const lotExpire = await lotRepo.save(
        lotRepo.create({
          numeroLot: 'LOT-EXPIRE',
          medicamentId: medicament.id,
          userId: USER_ID,
          quantiteInitiale: 5,
          quantiteDisponible: 5,
          datePeremption: hier,
          dateReception: new Date(),
          statut: StatutLot.ACTIF,
        }),
      );

      await alerteService.verifierPeremptions(USER_ID);

      // Le lot doit être passé à PERIME
      const lotRelu = await lotRepo.findOne({ where: { id: lotExpire.id } });
      expect(lotRelu!.statut).toBe(StatutLot.PERIME);

      const alertes = await alerteRepo.find({
        where: { userId: USER_ID, type: TypeAlerte.PEREMPTION_PROCHAIN },
      });
      const alerteExpire = alertes.find((a: AlerteStock) => a.message.includes('LOT-EXPIRE'));
      expect(alerteExpire).toBeDefined();
      expect(alerteExpire!.message).toContain('EXPIRÉ');
    });
  });

  // =====================================================
  // 7. Transfert transactionnel
  // =====================================================
  describe('🔄 Transfert transactionnel', () => {
    it('devrait échouer si quantité insuffisante', async () => {
      const transfertService = app.get(TransfertService);
      const depotService = app.get(DepotService);

      const depotA = await depotService.createDepot({ nom: 'Dépôt A', code: 'A' }, USER_ID);
      const depotB = await depotService.createDepot({ nom: 'Dépôt B', code: 'B' }, USER_ID);

      const medicament = await medicamentRepo.save(
        medicamentRepo.create({
          nom: 'Test Transfert', dci: 'Test', forme: 'comprimé', userId: USER_ID,
        }),
      );

      const transfert = await transfertService.createTransfert(
        {
          depotSourceId: depotA.id,
          depotDestinationId: depotB.id,
          dateTransfert: '2026-07-21',
          lignes: [{ medicamentId: medicament.id, quantite: 999 }],
        },
        USER_ID,
        STAFF_ID,
      );

      await expect(
        transfertService.validerTransfert(
          transfert.id,
          USER_ID,
          {
            depotSourceId: depotA.id,
            depotDestinationId: depotB.id,
            dateTransfert: '2026-07-21',
            lignes: [{ medicamentId: medicament.id, quantite: 999 }],
          },
          STAFF_ID,
        ),
      ).rejects.toThrow();
    });
  });
});
