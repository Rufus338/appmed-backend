import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Complete Hospital Workflow E2E', () => {
  let app: INestApplication;

  // Tokens pour différents utilisateurs
  let urgentisteToken: string;
  let cardiologueToken: string;
  let infirmiereToken: string;
  let adminToken: string;

  // IDs des entités
  let patientId: number;
  let consultationUrgenceId: number;
  let consultationCardiologieId: number;
  let transferMessageId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // Setup des utilisateurs et staff
    await setupHospitalStaff();
  }, 120000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  async function setupHospitalStaff() {
    // 1. Créer urgentiste
    const urgentisteResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        username: 'urgentiste',
        email: 'urgentiste@hospital.com',
        password: 'UrgentistePassword123!',
        name: 'Dr. Urgentiste',
        country: 'France',
        city: 'Paris',
      })
      .expect(201);
    urgentisteToken = urgentisteResponse.body.access_token;

    await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${urgentisteToken}`)
      .send({
        role: 'MEDECIN',
        specialite: "Médecine d'urgence",
        numeroOrdre: 'URG123456',
      })
      .expect(201);

    // 2. Créer cardiologue
    const cardiologueResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        username: 'cardiologue',
        email: 'cardiologue@hospital.com',
        password: 'CardiologuePassword123!',
        name: 'Dr. Cardiologue',
        country: 'France',
        city: 'Paris',
      })
      .expect(201);
    cardiologueToken = cardiologueResponse.body.access_token;

    await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${cardiologueToken}`)
      .send({
        role: 'MEDECIN',
        specialite: 'Cardiologie',
        numeroOrdre: 'CARD123456',
      })
      .expect(201);

    // 3. Créer infirmière
    const infirmiereResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        username: 'infirmiere',
        email: 'infirmiere@hospital.com',
        password: 'InfirmierePassword123!',
        name: 'Infirmière Chef',
        country: 'France',
        city: 'Paris',
      })
      .expect(201);
    infirmiereToken = infirmiereResponse.body.access_token;

    await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${infirmiereToken}`)
      .send({
        role: 'INFIRMIERE',
        specialite: 'Soins intensifs',
        numeroOrdre: 'INF123456',
      })
      .expect(201);

    // 4. Créer admin
    const adminResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        username: 'admin',
        email: 'admin@hospital.com',
        password: 'AdminPassword123!',
        name: 'Admin Hospital',
        country: 'France',
        city: 'Paris',
      })
      .expect(201);
    adminToken = adminResponse.body.access_token;

    await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        role: 'ADMIN_LOCAL',
        specialite: 'Administration',
        numeroOrdre: 'ADMIN123456',
      })
      .expect(201);
  }

  describe('Emergency Admission and STEMI Management Workflow', () => {
    it('should handle complete STEMI patient journey from emergency to cardiology', async () => {
      console.log('🚨 PHASE 1: ADMISSION AUX URGENCES');

      // 1. ENREGISTREMENT DU PATIENT AUX URGENCES
      const patientData = {
        nom: 'Martin',
        prenom: 'Pierre',
        dateNaissance: '1965-03-15',
        sexe: 'M',
        telephone: '0145678901',
        email: 'pierre.martin@email.com',
        adresse: '25 Avenue Foch',
        ville: 'Paris',
        codePostal: '75016',
        numeroSecuriteSociale: '1650315123456',
        profession: 'Cadre',
        situationFamiliale: 'Marié',
        personneContact: 'Marie Martin',
        telephoneContact: '0145678902',
        antecedentsMedicaux: 'HTA, diabète type 2, tabagisme',
        allergies: 'Aucune allergie connue',
        traitementEnCours: 'Metformine, Amlodipine',
      };

      const patientResponse = await request(app.getHttpServer())
        .post('/patients')
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send(patientData)
        .expect(201);

      patientId = patientResponse.body.id;
      expect(patientResponse.body.nom).toBe('Martin');

      // 2. CONSULTATION D'URGENCE - SUSPICION STEMI
      console.log("🏥 PHASE 2: CONSULTATION D'URGENCE");

      const consultationUrgenceData = {
        patientId: patientId,
        departement: 'Urgences',
        nomMedecin: 'Dr. Urgentiste',
        motifConsultation: 'Douleur thoracique',
        plaintesPrincipales:
          'Douleur thoracique rétrosternale intense depuis 2h, irradiant vers le bras gauche',
        histoireMaladie:
          'Douleur apparue brutalement au repos, associée à sueurs, nausées',
        antecedents: 'HTA, diabète type 2, tabagisme 20 PA',
        etatGeneral: 'Patient anxieux, pâle, sueurs profuses',
        signesVitaux:
          'TA: 160/95, FC: 110 bpm, FR: 24/min, SpO2: 96%, T°: 37.2°C',
        thorax:
          'Auscultation cardiaque: rythme régulier, pas de souffle audible',
        hypothesesDiagnostiquesManuelles: 'STEMI probable, à confirmer par ECG',
        priseEnChargeManuelle: 'ECG urgent, troponines, transfert cardiologie',
      };

      const consultationUrgenceResponse = await request(app.getHttpServer())
        .post('/consultations')
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send(consultationUrgenceData)
        .expect(201);

      consultationUrgenceId = consultationUrgenceResponse.body.id;
      expect(consultationUrgenceResponse.body.motifConsultation).toBe(
        'Douleur thoracique',
      );

      // 3. PRESCRIPTION D'ECG URGENT
      console.log('⚡ PHASE 3: ECG URGENT');

      const ecgData = {
        patientId: patientId,
        consultationId: consultationUrgenceId,
        typeExamen: 'ECG',
        prescripteur: 'Dr. Urgentiste',
        indication: 'Douleur thoracique, suspicion STEMI',
        urgence: 'URGENT',
        instructions: 'ECG 12 dérivations immédiat',
        datePrevu: new Date().toISOString(),
      };

      const ecgResponse = await request(app.getHttpServer())
        .post('/examens')
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send(ecgData)
        .expect(201);

      // 4. VALIDATION ECG - CONFIRMATION STEMI
      const ecgValidationData = {
        resultats:
          'Sus-décalage ST en DII, DIII, aVF > 2mm, onde Q en territoire inférieur',
        interpretation: 'STEMI inférieur',
        conclusion:
          'Infarctus du myocarde ST+ inférieur, indication à coronarographie en urgence',
        diagnosticsConfirmes: ['STEMI inférieur', 'Infarctus du myocarde'],
        priseEnChargeManuelle: 'Coronarographie en urgence < 90 minutes',
        ordonnanceValidee: [
          {
            nom: 'Aspirine',
            dosage: '300mg',
            frequence: '1 prise immédiate',
          },
          {
            nom: 'Clopidogrel',
            dosage: '600mg',
            frequence: '1 prise immédiate',
          },
        ],
      };

      await request(app.getHttpServer())
        .patch(`/examens/${ecgResponse.body.id}/valider`)
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send(ecgValidationData)
        .expect(200);

      // 5. ORDONNANCE D'URGENCE
      console.log("💊 PHASE 4: TRAITEMENT D'URGENCE");

      const ordonnanceUrgenceData = {
        consultationId: consultationUrgenceId,
        medicaments: [
          {
            nom: 'Aspirine',
            forme: 'comprimé',
            dose: '300mg',
            frequence: '1 prise immédiate',
            duree: '1 jour',
            instructions: 'À croquer',
          },
          {
            nom: 'Clopidogrel',
            forme: 'comprimé',
            dose: '600mg',
            frequence: '1 prise immédiate',
            duree: '1 jour',
            instructions: 'Dose de charge',
          },
          {
            nom: 'Atorvastatine',
            forme: 'comprimé',
            dose: '80mg',
            frequence: '1 fois par jour',
            duree: '30 jours',
            instructions: 'Le soir',
          },
        ],
        remarques: 'Traitement pré-coronarographie, surveillance hémorragique',
        urgence: true,
      };

      await request(app.getHttpServer())
        .post('/ordonnances')
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send(ordonnanceUrgenceData)
        .expect(201);

      console.log('📞 PHASE 5: DEMANDE DE TRANSFERT CARDIOLOGIE');

      // 6. DEMANDE DE TRANSFERT VERS CARDIOLOGIE
      const transferData = {
        receiverUserId: 2, // ID du cardiologue (approximatif)
        patientId: patientId,
        type: 'TRANSFER',
        subject: 'STEMI inférieur - Coronarographie urgente',
        content: `Patient de 59 ans, STEMI inférieur confirmé par ECG.
                 Douleur depuis 2h, traitement antiagrégant débuté.
                 Demande coronarographie en urgence < 90 minutes.
                 GRACE Score élevé, patient stable hémodynamiquement.`,
      };

      const transferResponse = await request(app.getHttpServer())
        .post('/message-interstructure')
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send(transferData)
        .expect(201);

      transferMessageId = transferResponse.body.id;

      console.log('🏥 PHASE 6: PRISE EN CHARGE CARDIOLOGIE');

      // 7. ACCEPTATION DU TRANSFERT PAR LE CARDIOLOGUE
      await request(app.getHttpServer())
        .patch(`/message-interstructure/${transferMessageId}/status`)
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .send({
          status: 'ACCEPTED',
          response:
            'Patient accepté, salle de coronarographie préparée, arrivée prévue dans 15 minutes',
        })
        .expect(200);

      // 8. CONSULTATION CARDIOLOGIQUE
      const consultationCardiologieData = {
        patientId: patientId,
        departement: 'Cardiologie',
        nomMedecin: 'Dr. Cardiologue',
        motifConsultation: 'STEMI inférieur - Coronarographie',
        plaintesPrincipales: 'Transfert urgences pour STEMI inférieur',
        histoireMaladie:
          'Douleur thoracique rétrosternale depuis 2h30, ECG: STEMI inférieur',
        antecedents: 'HTA, diabète type 2, tabagisme 20 PA',
        etatGeneral: 'Patient stable, douleur résiduelle',
        signesVitaux: 'TA: 140/85, FC: 95 bpm, SpO2: 98%',
        thorax: 'Auscultation cardiaque normale',
        hypothesesDiagnostiquesManuelles:
          'STEMI inférieur, occlusion coronaire droite probable',
        priseEnChargeManuelle:
          'Coronarographie immédiate, angioplastie si indiquée',
      };

      const consultationCardiologieResponse = await request(app.getHttpServer())
        .post('/consultations')
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .send(consultationCardiologieData)
        .expect(201);

      consultationCardiologieId = consultationCardiologieResponse.body.id;

      console.log('🔬 PHASE 7: CORONAROGRAPHIE ET ANGIOPLASTIE');

      // 9. ACTE DE CORONAROGRAPHIE/ANGIOPLASTIE
      const angioplastieData = {
        patientId: patientId,
        consultationId: consultationCardiologieId,
        dateOperation: new Date().toISOString(),
        indication: 'STEMI inférieur',
        diagnosticPreOp: 'STEMI inférieur, occlusion coronaire droite probable',
        typeIntervention: 'Coronarographie + Angioplastie primaire',
        deroulement: `Abord radial droit, coronarographie:
                     - IVA: sténose 40% ostiale
                     - Circonflexe: normale
                     - Coronaire droite: occlusion thrombotique segment 2
                     Angioplastie CD segment 2, stent actif 3.0x18mm`,
        constats:
          'Occlusion thrombotique coronaire droite, flux TIMI 0 initial, TIMI 3 final',
        actesPoses:
          'Coronarographie, thrombo-aspiration, angioplastie CD + stent actif',
        surveillancePostOp:
          'Monitoring continu 24h, surveillance hémorragique, mobilisation H6',
        chirurgienPrincipal: 'Dr. Cardiologue',
        assistants: ['IDE cardiologie', 'Manipulateur radio'],
        anesthesiste: 'Anesthésie locale',
      };

      const angioplastieResponse = await request(app.getHttpServer())
        .post('/acte-chirurgical')
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .send(angioplastieData)
        .expect(201);

      // 10. VALIDATION DE L'ACTE
      await request(app.getHttpServer())
        .patch(`/acte-chirurgical/${angioplastieResponse.body.id}/valider`)
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .expect(200);

      console.log('💊 PHASE 8: TRAITEMENT POST-ANGIOPLASTIE');

      // 11. ORDONNANCE POST-ANGIOPLASTIE
      const ordonnancePostData = {
        consultationId: consultationCardiologieId,
        medicaments: [
          {
            nom: 'Aspirine',
            forme: 'comprimé',
            dose: '75mg',
            frequence: '1 fois par jour',
            duree: '365 jours',
            instructions: 'À vie sauf contre-indication',
          },
          {
            nom: 'Clopidogrel',
            forme: 'comprimé',
            dose: '75mg',
            frequence: '1 fois par jour',
            duree: '365 jours',
            instructions: 'Double antiagrégation 12 mois minimum',
          },
          {
            nom: 'Métoprolol',
            forme: 'comprimé',
            dose: '25mg',
            frequence: '2 fois par jour',
            duree: '30 jours',
            instructions: 'Augmentation progressive selon tolérance',
          },
          {
            nom: 'Ramipril',
            forme: 'comprimé',
            dose: '2.5mg',
            frequence: '1 fois par jour',
            duree: '30 jours',
            instructions: 'IEC, surveillance fonction rénale',
          },
        ],
        remarques:
          'Traitement post-IDM, contrôle lipidique, réadaptation cardiaque',
      };

      await request(app.getHttpServer())
        .post('/ordonnances')
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .send(ordonnancePostData)
        .expect(201);

      console.log('👩‍⚕️ PHASE 9: SURVEILLANCE INFIRMIÈRE');

      // 12. SURVEILLANCE INFIRMIÈRE POST-PROCÉDURE
      const surveillanceData = {
        patientId: patientId,
        consultationId: consultationCardiologieId,
        typeExamen: 'Surveillance post-angioplastie',
        prescripteur: 'Dr. Cardiologue',
        indication: 'Surveillance post-angioplastie primaire',
        urgence: 'NORMAL',
        instructions: 'Surveillance hémorragique, mobilisation progressive',
        datePrevu: new Date().toISOString(),
      };

      const surveillanceResponse = await request(app.getHttpServer())
        .post('/examens')
        .set('Authorization', `Bearer ${infirmiereToken}`)
        .send(surveillanceData)
        .expect(201);

      // 13. VALIDATION SURVEILLANCE
      const surveillanceValidation = {
        resultats:
          'Pas de saignement au point de ponction, patient stable, douleur résolutive',
        interpretation: 'Suites simples post-angioplastie',
        conclusion: 'Patient stable, mobilisation autorisée',
        diagnosticsConfirmes: ['Post-angioplastie primaire', 'Suites simples'],
        priseEnChargeManuelle:
          'Poursuite surveillance, éducation thérapeutique',
      };

      await request(app.getHttpServer())
        .patch(`/examens/${surveillanceResponse.body.id}/valider`)
        .set('Authorization', `Bearer ${infirmiereToken}`)
        .send(surveillanceValidation)
        .expect(200);

      console.log('📊 PHASE 10: VÉRIFICATION DOSSIER MÉDICAL COMPLET');

      // 14. VÉRIFICATION DU DOSSIER MÉDICAL INTÉGRÉ
      const dossierCompletResponse = await request(app.getHttpServer())
        .get(`/dossier-medical/patient/${patientId}`)
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .expect(200);

      const dossierEntries = dossierCompletResponse.body.data;
      expect(dossierEntries.length).toBeGreaterThanOrEqual(3);

      // Vérifier présence des différentes sources
      const sources = dossierEntries.map((d) => d.typeSource);
      expect(sources).toContain('ActeChirurgical');
      expect(sources).toContain('Examen');

      // Vérifier cohérence des données
      const acteDossier = dossierEntries.find(
        (d) => d.typeSource === 'ActeChirurgical',
      );
      expect(acteDossier).toBeDefined();
      expect(acteDossier.resume).toContain('Occlusion thrombotique');

      console.log('✅ WORKFLOW STEMI COMPLET RÉUSSI');
    });
  });

  describe('Multi-User Collaboration and Communication', () => {
    it('should handle complex multi-user medical collaboration', async () => {
      console.log('👥 TEST COLLABORATION MULTI-UTILISATEUR');

      // 1. Vérifier les messages de transfert
      const messagesResponse = await request(app.getHttpServer())
        .get('/message-interstructure')
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .expect(200);

      expect(messagesResponse.body.data).toHaveLength(1);
      expect(messagesResponse.body.data[0].status).toBe('ACCEPTED');

      // 2. Vérifier les consultations multiples
      const consultationsResponse = await request(app.getHttpServer())
        .get(`/consultations?patientId=${patientId}`)
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .expect(200);

      expect(consultationsResponse.body.data).toHaveLength(2); // Urgence + Cardiologie

      const consultationUrgence = consultationsResponse.body.data.find(
        (c) => c.departement === 'Urgences',
      );
      const consultationCardio = consultationsResponse.body.data.find(
        (c) => c.departement === 'Cardiologie',
      );

      expect(consultationUrgence).toBeDefined();
      expect(consultationCardio).toBeDefined();
      expect(consultationUrgence.nomMedecin).toBe('Dr. Urgentiste');
      expect(consultationCardio.nomMedecin).toBe('Dr. Cardiologue');

      // 3. Vérifier les ordonnances multiples
      const ordonnancesResponse = await request(app.getHttpServer())
        .get('/ordonnances')
        .set('Authorization', `Bearer ${cardiologueToken}`)
        .expect(200);

      expect(ordonnancesResponse.body.data.length).toBeGreaterThanOrEqual(2);

      // Vérifier ordonnance urgence vs cardiologie
      const ordonnanceUrgence = ordonnancesResponse.body.data.find((o) =>
        o.medicaments.some((m) => m.dose === '300mg' && m.nom === 'Aspirine'),
      );
      const ordonnanceCardio = ordonnancesResponse.body.data.find((o) =>
        o.medicaments.some((m) => m.dose === '75mg' && m.nom === 'Aspirine'),
      );

      expect(ordonnanceUrgence).toBeDefined();
      expect(ordonnanceCardio).toBeDefined();
    });
  });

  describe('Administrative Management and Statistics', () => {
    it('should provide comprehensive administrative oversight', async () => {
      console.log('📈 TEST GESTION ADMINISTRATIVE');

      // 1. Statistiques globales
      const statsResponse = await request(app.getHttpServer())
        .get('/dashboard/stats')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(statsResponse.body.totalPatients).toBeGreaterThanOrEqual(1);
      expect(statsResponse.body.totalConsultations).toBeGreaterThanOrEqual(2);

      // 2. Liste du personnel
      const staffResponse = await request(app.getHttpServer())
        .get('/staff')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(staffResponse.body.data).toHaveLength(4); // Urgentiste, Cardiologue, Infirmière, Admin

      const roles = staffResponse.body.data.map((s) => s.role);
      expect(roles).toContain('MEDECIN');
      expect(roles).toContain('INFIRMIERE');
      expect(roles).toContain('ADMIN_LOCAL');

      // 3. Messages inter-services
      const messagesAdminResponse = await request(app.getHttpServer())
        .get('/message-interstructure')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(messagesAdminResponse.body.data).toHaveLength(1);
      expect(messagesAdminResponse.body.data[0].type).toBe('TRANSFER');
    });
  });

  describe('Security and Access Control Validation', () => {
    it('should enforce proper access controls across the workflow', async () => {
      console.log("🔒 TEST CONTRÔLES D'ACCÈS");

      // 1. L'infirmière ne peut pas créer d'actes chirurgicaux
      await request(app.getHttpServer())
        .post('/acte-chirurgical')
        .set('Authorization', `Bearer ${infirmiereToken}`)
        .send({
          patientId: patientId,
          dateOperation: new Date().toISOString(),
          indication: 'Test unauthorized',
          diagnosticPreOp: 'Test',
          typeIntervention: 'Test',
          deroulement: 'Test',
          constats: 'Test',
          actesPoses: 'Test',
          surveillancePostOp: 'Test',
          chirurgienPrincipal: 'Test',
          assistants: ['Test'],
          anesthesiste: 'Test',
        })
        .expect(403);

      // 2. L'urgentiste ne peut pas modifier les consultations du cardiologue
      await request(app.getHttpServer())
        .patch(`/consultations/${consultationCardiologieId}`)
        .set('Authorization', `Bearer ${urgentisteToken}`)
        .send({
          motifConsultation: 'Modification non autorisée',
        })
        .expect(403);

      // 3. Accès sans token refusé
      await request(app.getHttpServer())
        .get(`/patients/${patientId}`)
        .expect(401);

      // 4. Token invalide refusé
      await request(app.getHttpServer())
        .get(`/patients/${patientId}`)
        .set('Authorization', 'Bearer invalid_token')
        .expect(401);
    });
  });

  describe('Data Integrity and Audit Trail', () => {
    it('should maintain complete audit trail and data integrity', async () => {
      console.log('🔍 TEST INTÉGRITÉ DES DONNÉES');

      // 1. Vérifier l'intégrité du dossier médical
      const dossierResponse = await request(app.getHttpServer())
        .get(`/dossier-medical/patient/${patientId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const dossierEntries = dossierResponse.body.data;

      // Vérifier que toutes les opérations sont trackées
      expect(dossierEntries.length).toBeGreaterThanOrEqual(3);

      // Vérifier cohérence temporelle
      const timestamps = dossierEntries.map((d) => new Date(d.createdAt));
      for (let i = 1; i < timestamps.length; i++) {
        expect(timestamps[i].getTime()).toBeGreaterThanOrEqual(
          timestamps[i - 1].getTime(),
        );
      }

      // 2. Vérifier les relations patient-consultations
      const patientResponse = await request(app.getHttpServer())
        .get(`/patients/${patientId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(patientResponse.body.id).toBe(patientId);
      expect(patientResponse.body.nom).toBe('Martin');

      // 3. Export PDF pour archivage
      const exportResponse = await request(app.getHttpServer())
        .get(`/dossier-medical/patient/${patientId}/export/pdf`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(exportResponse.headers['content-type']).toContain(
        'application/pdf',
      );

      console.log(
        '✅ TOUS LES TESTS E2E RÉUSSIS - WORKFLOW HOSPITALIER COMPLET VALIDÉ',
      );
    });
  });
});
