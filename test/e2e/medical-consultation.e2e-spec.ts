import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';

describe('Medical Consultation E2E', () => {
  let app: INestApplication;
  let doctorToken: string;
  let patientId: number;
  let consultationId: number;
  let dossierMedicalId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // Setup: Créer un compte médecin
    await setupDoctorAccount();
  }, 120000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  async function setupDoctorAccount() {
    // 1. Inscription du médecin
    const registerResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        username: 'dr.martin',
        email: 'dr.martin@hopital.com',
        password: 'SecurePassword123!',
        name: 'Dr. Martin Dubois',
        country: 'France',
        city: 'Lyon',
      })
      .expect(201);

    doctorToken = registerResponse.body.access_token;

    // 2. Créer le profil staff du médecin
    await request(app.getHttpServer())
      .post('/staff')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        role: 'MEDECIN',
        specialite: 'Cardiologie',
        numeroOrdre: 'CARD123456',
      })
      .expect(201);
  }

  describe('Complete Medical Consultation Workflow', () => {
    it('should handle complete patient consultation journey', async () => {
      // 1. ENREGISTREMENT DU PATIENT
      console.log('🏥 Étape 1: Enregistrement du patient');

      const patientData = {
        nom: 'Martin',
        prenom: 'Sophie',
        dateNaissance: '1985-03-20',
        sexe: 'F',
        telephone: '0145678901',
        email: 'sophie.martin@email.com',
        adresse: '45 Avenue des Champs',
        ville: 'Lyon',
        codePostal: '69001',
        numeroSecuriteSociale: '2850320123456',
        profession: 'Professeure',
        situationFamiliale: 'Célibataire',
        personneContact: 'Marie Martin',
        telephoneContact: '0145678902',
        antecedentsMedicaux: 'Hypertension familiale',
        allergies: 'Pénicilline',
        traitementEnCours: 'Aucun',
      };

      const patientResponse = await request(app.getHttpServer())
        .post('/patients')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(patientData)
        .expect(201);

      patientId = patientResponse.body.id;
      expect(patientResponse.body.nom).toBe('Martin');
      expect(patientResponse.body.prenom).toBe('Sophie');

      // 2. CRÉATION DU DOSSIER MÉDICAL
      console.log('📋 Étape 2: Création du dossier médical');

      const dossierResponse = await request(app.getHttpServer())
        .get(`/dossier-medical/patient/${patientId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      dossierMedicalId = dossierResponse.body.id;
      expect(dossierResponse.body.patientId).toBe(patientId);

      // 3. CONSULTATION INITIALE
      console.log('🩺 Étape 3: Consultation initiale');

      const consultationData = {
        patientId: patientId,
        motifConsultation: 'Douleurs thoraciques',
        plaintesPrincipales: 'Douleurs dans la poitrine depuis 3 jours',
        histoireMaladie:
          'Douleurs apparues après effort physique, irradiant vers le bras gauche',
        antecedents: "Hypertension familiale, pas d'antécédents personnels",
        examenClinique:
          'TA: 140/90, FC: 85 bpm, auscultation cardiaque normale',
        signesVitaux: {
          tensionArterielle: '140/90',
          frequenceCardiaque: 85,
          temperature: 36.8,
          saturationOxygene: 98,
        },
        diagnosticsConfirmes: ['Douleurs thoraciques à explorer'],
        diagnosticsDifferentiels: [
          'Angor',
          'Douleurs musculaires',
          'Reflux gastro-oesophagien',
        ],
        planTraitement: 'ECG, bilan sanguin, consultation cardiologique',
        prescriptions: 'Paracétamol 1g x3/jour si douleurs',
        recommandations:
          'Éviter les efforts intenses, consulter en urgence si aggravation',
        dateProchainRdv: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      };

      const consultationResponse = await request(app.getHttpServer())
        .post('/consultations')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(consultationData)
        .expect(201);

      consultationId = consultationResponse.body.id;
      expect(consultationResponse.body.motifConsultation).toBe(
        'Douleurs thoraciques',
      );

      // 4. PRESCRIPTION D'EXAMENS
      console.log("🔬 Étape 4: Prescription d'examens");

      const examenData = {
        patientId: patientId,
        consultationId: consultationId,
        typeExamen: 'ECG',
        prescripteur: 'Dr. Martin Dubois',
        indication: 'Douleurs thoraciques',
        urgence: 'NORMAL',
        instructions: 'ECG 12 dérivations au repos',
        datePrevu: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      };

      const examenResponse = await request(app.getHttpServer())
        .post('/examens')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(examenData)
        .expect(201);

      expect(examenResponse.body.typeExamen).toBe('ECG');
      expect(examenResponse.body.patientId).toBe(patientId);

      // 5. SAISIE DES RÉSULTATS D'EXAMENS
      console.log('📊 Étape 5: Saisie des résultats');

      const resultatsExamen = {
        resultats: "ECG normal, pas de signe d'ischémie",
        interpretation: 'Tracé normal',
        conclusion: "Pas d'anomalie électrocardiographique",
        valide: true,
      };

      await request(app.getHttpServer())
        .patch(`/examens/${examenResponse.body.id}/valider`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(resultatsExamen)
        .expect(200);

      // 6. CONSULTATION DE SUIVI
      console.log('🔄 Étape 6: Consultation de suivi');

      const consultationSuiviData = {
        patientId: patientId,
        motifConsultation: 'Suivi douleurs thoraciques',
        plaintesPrincipales: 'Amélioration des douleurs',
        histoireMaladie: 'Douleurs diminuées depuis la dernière consultation',
        examenClinique: 'TA: 135/85, FC: 78 bpm, patient asymptomatique',
        diagnosticsConfirmes: ['Douleurs thoraciques résolues'],
        planTraitement: 'Surveillance, conseils hygiéno-diététiques',
        recommandations: 'Activité physique modérée, contrôle TA dans 3 mois',
      };

      const consultationSuiviResponse = await request(app.getHttpServer())
        .post('/consultations')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(consultationSuiviData)
        .expect(201);

      expect(consultationSuiviResponse.body.motifConsultation).toBe(
        'Suivi douleurs thoraciques',
      );

      // 7. GÉNÉRATION D'ORDONNANCE
      console.log("💊 Étape 7: Génération d'ordonnance");

      const ordonnanceData = {
        patientId: patientId,
        consultationId: consultationSuiviResponse.body.id,
        medicaments: [
          {
            nom: 'Paracétamol',
            dosage: '1000mg',
            frequence: '3 fois par jour',
            duree: '5 jours',
            instructions: 'En cas de douleurs',
          },
        ],
        instructions: "À prendre avec un grand verre d'eau",
        dateValidite: new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      };

      const ordonnanceResponse = await request(app.getHttpServer())
        .post('/ordonnances')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(ordonnanceData)
        .expect(201);

      expect(ordonnanceResponse.body.medicaments).toHaveLength(1);
      expect(ordonnanceResponse.body.medicaments[0].nom).toBe('Paracétamol');

      // 8. VÉRIFICATION DU DOSSIER MÉDICAL COMPLET
      console.log('📁 Étape 8: Vérification du dossier médical');

      const dossierCompletResponse = await request(app.getHttpServer())
        .get(`/dossier-medical/${dossierMedicalId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      expect(dossierCompletResponse.body.patientId).toBe(patientId);

      // 9. HISTORIQUE DES CONSULTATIONS
      console.log("📚 Étape 9: Consultation de l'historique");

      const historiqueResponse = await request(app.getHttpServer())
        .get(`/consultations?patientId=${patientId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      expect(historiqueResponse.body.data).toHaveLength(2);
      expect(historiqueResponse.body.data[0].motifConsultation).toContain(
        'thoraciques',
      );

      // 10. STATISTIQUES DU MÉDECIN
      console.log('📈 Étape 10: Consultation des statistiques');

      const statsResponse = await request(app.getHttpServer())
        .get('/dashboard/stats')
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      expect(statsResponse.body).toBeDefined();
      expect(statsResponse.body.totalPatients).toBeGreaterThan(0);
      expect(statsResponse.body.totalConsultations).toBeGreaterThan(0);

      console.log('✅ Workflow de consultation médicale terminé avec succès');
    });

    it('should handle emergency consultation workflow', async () => {
      // Scénario d'urgence
      console.log("🚨 Test: Consultation d'urgence");

      const urgentPatientData = {
        nom: 'Urgent',
        prenom: 'Patient',
        dateNaissance: '1970-01-01',
        sexe: 'M',
        telephone: '0600000000',
        email: 'urgent@test.com',
      };

      const urgentPatientResponse = await request(app.getHttpServer())
        .post('/patients')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(urgentPatientData)
        .expect(201);

      const urgentConsultationData = {
        patientId: urgentPatientResponse.body.id,
        motifConsultation: 'Douleur thoracique aiguë',
        plaintesPrincipales: 'Douleur thoracique intense, dyspnée',
        urgence: 'URGENT',
        examenClinique: 'Patient en détresse respiratoire',
        diagnosticsConfirmes: ['Suspicion SCA'],
        planTraitement: 'Hospitalisation immédiate',
      };

      const urgentConsultationResponse = await request(app.getHttpServer())
        .post('/consultations')
        .set('Authorization', `Bearer ${doctorToken}`)
        .send(urgentConsultationData)
        .expect(201);

      expect(urgentConsultationResponse.body.urgence).toBe('URGENT');
      expect(urgentConsultationResponse.body.motifConsultation).toBe(
        'Douleur thoracique aiguë',
      );
    });
  });

  describe('Data Integrity and Security', () => {
    it('should maintain data consistency across operations', async () => {
      // Vérifier que toutes les données sont cohérentes
      const patientDetails = await request(app.getHttpServer())
        .get(`/patients/${patientId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      const consultations = await request(app.getHttpServer())
        .get(`/consultations?patientId=${patientId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      const dossierMedical = await request(app.getHttpServer())
        .get(`/dossier-medical/patient/${patientId}`)
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      // Vérifications de cohérence
      expect(patientDetails.body.id).toBe(patientId);
      expect(consultations.body.data.length).toBeGreaterThan(0);
      expect(dossierMedical.body.patientId).toBe(patientId);
    });

    it('should enforce proper authorization', async () => {
      // Test sans token
      await request(app.getHttpServer())
        .get(`/patients/${patientId}`)
        .expect(401);

      // Test avec token invalide
      await request(app.getHttpServer())
        .get(`/patients/${patientId}`)
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle multiple concurrent operations', async () => {
      const promises: any[] = [];

      // Simuler plusieurs opérations simultanées
      for (let i = 0; i < 5; i++) {
        promises.push(
          request(app.getHttpServer())
            .get('/patients')
            .set('Authorization', `Bearer ${doctorToken}`),
        );
      }

      const responses = await Promise.all(promises);

      responses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body.data).toBeDefined();
      });
    });

    it('should handle large data sets efficiently', async () => {
      const start = Date.now();

      const response = await request(app.getHttpServer())
        .get('/patients?limit=100')
        .set('Authorization', `Bearer ${doctorToken}`)
        .expect(200);

      const duration = Date.now() - start;

      expect(duration).toBeLessThan(5000); // Moins de 5 secondes
      expect(response.body.data).toBeDefined();
      expect(response.body.meta).toBeDefined();
    });
  });
});
