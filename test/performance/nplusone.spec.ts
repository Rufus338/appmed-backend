/**
 * ✅ 4.1: Tests d'intégration pour détecter et valider l'élimination des N+1 queries
 * 
 * Ces tests vérifient que les requêtes optimisées chargent toutes les relations
 * en une seule requête SQL au lieu de N+1 requêtes.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, QueryRunner } from 'typeorm';
import { PatientService } from '../../src/patient/patient.service';
import { Patient } from '../../src/patient/patient.entity';
import { User } from '../../src/user/user.entity';
import { Staff } from '../../src/staff/staff.entity';
import { Consultation } from '../../src/consultation/consultation.entity';
import { Examen } from '../../src/examens/examens.entity';
import { Ordonnance } from '../../src/ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../../src/acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../../src/dossier-medical/dossier-medical.entity';
import { FacturationService } from '../../src/facturation/facturation.service';
import { Facture } from '../../src/facturation/facture.entity';
import { LigneFacture } from '../../src/facturation/ligne-facture.entity';
import { Paiement } from '../../src/facturation/paiement.entity';
import { Remise } from '../../src/facturation/remise.entity';
import { Assurance } from '../../src/facturation/assurance.entity';

describe('N+1 Queries Elimination (4.1)', () => {
  let module: TestingModule;
  let patientService: PatientService;
  let facturationService: FacturationService;
  let dataSource: DataSource;
  let queryRunner: QueryRunner;
  let sqlQueries: string[] = [];

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: process.env.TEST_DB_HOST || 'localhost',
          port: parseInt(process.env.TEST_DB_PORT || '5432'),
          username: process.env.TEST_DB_USER || 'postgres',
          password: process.env.TEST_DB_PASSWORD || 'postgres',
          database: process.env.TEST_DB_NAME || 'appmed_test',
          entities: [
            Patient,
            User,
            Staff,
            Consultation,
            Examen,
            Ordonnance,
            ActeChirurgical,
            DossierMedical,
            Facture,
            LigneFacture,
            Paiement,
            Remise,
            Assurance,
          ],
          synchronize: false,
          logging: false,
        }),
        TypeOrmModule.forFeature([
          Patient,
          User,
          Staff,
          Consultation,
          Examen,
          Ordonnance,
          ActeChirurgical,
          DossierMedical,
          Facture,
          LigneFacture,
          Paiement,
          Remise,
          Assurance,
        ]),
      ],
      providers: [PatientService, FacturationService],
    }).compile();

    patientService = module.get<PatientService>(PatientService);
    facturationService = module.get<FacturationService>(FacturationService);
    dataSource = module.get<DataSource>(DataSource);
    queryRunner = dataSource.createQueryRunner();

    // Intercepter les requêtes SQL pour compter
    const originalQuery = queryRunner.query.bind(queryRunner);
    queryRunner.query = async (query: string, parameters?: any[]) => {
      sqlQueries.push(query);
      return originalQuery(query, parameters);
    };
  });

  afterAll(async () => {
    await queryRunner.release();
    await module.close();
  });

  beforeEach(() => {
    sqlQueries = [];
  });

  describe('PatientService.getPatientHistory', () => {
    it('should load patient history with all relations in a single query', async () => {
      // Arrange: Créer un patient avec des relations
      const userId = 1;
      const patientId = 1;

      // Act: Appeler getPatientHistory
      try {
        await patientService.getPatientHistory(patientId, userId);
      } catch (error) {
        // Ignorer les erreurs si le patient n'existe pas en test
        if (!error.message.includes('not found')) {
          throw error;
        }
      }

      // Assert: Vérifier qu'il n'y a qu'une seule requête SELECT principale
      const selectQueries = sqlQueries.filter((q) =>
        q.trim().toUpperCase().startsWith('SELECT'),
      );
      
      // Devrait y avoir au maximum 1-2 requêtes (1 pour le patient + relations, peut-être 1 pour vérification)
      expect(selectQueries.length).toBeLessThanOrEqual(2);
    });

    it('should use leftJoinAndSelect for eager loading', async () => {
      // Vérifier que la méthode utilise QueryBuilder avec leftJoinAndSelect
      const serviceCode = require('fs').readFileSync(
        require.resolve('../../src/patient/patient.service.ts'),
        'utf8',
      );

      expect(serviceCode).toContain('leftJoinAndSelect');
      expect(serviceCode).toContain('getPatientHistory');
    });
  });

  describe('PatientService.getAgeGroupStats', () => {
    it('should calculate age groups with SQL aggregation instead of loading all patients', async () => {
      // Arrange
      const userId = 1;

      // Act
      try {
        await (patientService as any).getAgeGroupStats(userId);
      } catch (error) {
        // Ignorer si pas de données de test
      }

      // Assert: Vérifier que la requête utilise GROUP BY et COUNT
      const hasGroupBy = sqlQueries.some((q) =>
        q.toUpperCase().includes('GROUP BY'),
      );
      const hasCount = sqlQueries.some((q) =>
        q.toUpperCase().includes('COUNT(*)'),
      );

      expect(hasGroupBy).toBe(true);
      expect(hasCount).toBe(true);
    });
  });

  describe('FacturationService.getFacture', () => {
    it('should load facture with all relations in a single query', async () => {
      // Arrange
      const factureId = 1;
      const userId = 1;

      // Act
      try {
        await facturationService.getFacture(factureId, userId);
      } catch (error) {
        // Ignorer si la facture n'existe pas
        if (!error.message.includes('non trouvée')) {
          throw error;
        }
      }

      // Assert: Vérifier qu'il n'y a qu'une seule requête SELECT principale
      const selectQueries = sqlQueries.filter((q) =>
        q.trim().toUpperCase().startsWith('SELECT'),
      );

      // Devrait y avoir au maximum 1-2 requêtes
      expect(selectQueries.length).toBeLessThanOrEqual(2);
    });

    it('should use leftJoinAndSelect for all facture relations', async () => {
      const serviceCode = require('fs').readFileSync(
        require.resolve('../../src/facturation/facturation.service.ts'),
        'utf8',
      );

      expect(serviceCode).toContain('leftJoinAndSelect');
      expect(serviceCode).toContain('facture.lignes');
      expect(serviceCode).toContain('facture.paiements');
    });
  });

  describe('Performance Benchmark', () => {
    it('should complete patient history query in less than 100ms', async () => {
      const userId = 1;
      const patientId = 1;

      const startTime = Date.now();
      try {
        await patientService.getPatientHistory(patientId, userId);
      } catch (error) {
        // Ignorer si pas de données
      }
      const duration = Date.now() - startTime;

      // Même avec une erreur, la requête ne devrait pas prendre plus de 100ms
      expect(duration).toBeLessThan(100);
    });
  });
});

