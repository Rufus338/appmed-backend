// src/clinical-context/tests/clinical-context-diff.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ClinicalContextDiffService } from '../services/clinical-context-diff.service';
import { PatientClinicalContextDto } from '../dto/patient-clinical-context.dto';
import {
  ClinicalCriticalityLevel,
  ClinicalFactCategory,
  ClinicalFactPermanence,
  ClinicalFactStatus,
  ObservationType,
  ObservationValidationStatus,
} from '../enums/clinical-context.enums';

describe('ClinicalContextDiffService', () => {
  let service: ClinicalContextDiffService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ClinicalContextDiffService],
    }).compile();

    service = module.get<ClinicalContextDiffService>(
      ClinicalContextDiffService,
    );
  });

  const createMockContext = (overrides = {}): PatientClinicalContextDto =>
    ({
      patientId: 42,
      tenantId: 1,
      generatedAt: new Date(),
      contextVersion: 'v1.0',
      contextSummary: 'Résumé clinique de test',
      patientSummary: {
        fullName: 'Jean Dupont',
        age: 45,
        bloodType: 'O+',
        allergiesCount: 1,
        problemCount: 1,
      },
      allergies: ['Penicilline'],
      problemList: [
        {
          id: 1,
          category: ClinicalFactCategory.CHRONIC_CONDITION,
          label: 'Hypertension',
          normalizedKey: 'hypertension',
          status: ClinicalFactStatus.ACTIVE,
          permanence: ClinicalFactPermanence.PERSISTENT,
          criticality: ClinicalCriticalityLevel.HIGH,
          sourceType: 'CONSULTATION',
          sourceId: '1',
          isStructured: true,
        } as any,
      ],
      latestVitals: {
        vitals: {
          tensionArterielle: { systolique: 140, diastolique: 90 },
          temperature: { valeur: 37.0 },
        },
        recordedAt: new Date(),
        sourceType: 'CONSULTATION',
        sourceId: '1',
        summary: 'TA 140/90, température 37.0°C',
      } as any,
      recentObservations: [],
      alerts: [
        {
          code: 'HIGH_BP',
          label: 'Tension Élevée',
          criticality: ClinicalCriticalityLevel.HIGH,
        } as any,
      ],
      capabilities: {
        engineEnabled: true,
        readEnabled: true,
        shadowWriteEnabled: false,
        cacheEnabled: true,
        alertsEnabled: true,
        snapshotsEnabled: false,
        problemListEnabled: true,
        triageEnabled: true,
      },
      sources: {
        usedStructuredFacts: true,
        usedStructuredObservations: true,
        usedLegacyFallback: false,
        latestVitalsSourceType: 'CONSULTATION',
        latestVitalsSourceId: '1',
      },
      isStale: false,
      ...overrides,
    }) as any;

  describe('computeDelta', () => {
    it('should detect first-access (no previous)', () => {
      const current = createMockContext({
        allergies: ['Penicilline', 'Latex'],
      });

      const deltas = service.computeDelta(current, null);

      expect(deltas.length).toBeGreaterThan(0);
      expect(deltas.some((d) => d.type === 'ALLERGY_ADDED')).toBe(true);
    });

    it('should detect blood pressure drop', () => {
      const current = createMockContext({
        latestVitals: {
          vitals: {
            tensionArterielle: { systolique: 120, diastolique: 80 },
            temperature: { valeur: 37.0 },
          },
          recordedAt: new Date(),
          sourceType: 'CONSULTATION',
          sourceId: '1',
          summary: 'TA 120/80, température 37.0°C',
        } as any,
      });

      const previous = createMockContext({
        latestVitals: {
          vitals: {
            tensionArterielle: { systolique: 150, diastolique: 95 },
            temperature: { valeur: 37.0 },
          },
          recordedAt: new Date(),
          sourceType: 'CONSULTATION',
          sourceId: '1',
          summary: 'TA 150/95, température 37.0°C',
        } as any,
      });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.type === 'VITAL_SIGN_CHANGE')).toBe(true);
    });

    it('should detect new allergy additions', () => {
      const current = createMockContext({
        allergies: ['Penicilline', 'Latex'],
      });
      const previous = createMockContext({
        allergies: ['Penicilline'],
      });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.type === 'ALLERGY_ADDED')).toBe(true);
      expect(deltas.find((d) => d.type === 'ALLERGY_ADDED')?.currentValue).toBe(
        'Latex',
      );
    });

    it('should detect suspicious allergy removal', () => {
      const current = createMockContext({
        allergies: [],
      });
      const previous = createMockContext({
        allergies: ['Penicilline'],
      });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.description.includes('supprimée'))).toBe(
        true,
      );
    });

    it('should detect new problem additions', () => {
      const current = createMockContext({
        problemList: [
          { id: 1, label: 'Hypertension', criticality: 'HIGH' },
          { id: 2, label: 'Diabète', criticality: 'MODERATE' },
        ],
      });
      const previous = createMockContext({
        problemList: [{ id: 1, label: 'Hypertension', criticality: 'HIGH' }],
      });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.type === 'PROBLEM_ADDED')).toBe(true);
    });

    it('should detect problem resolution', () => {
      const current = createMockContext({
        problemList: [],
      });
      const previous = createMockContext({
        problemList: [{ id: 1, label: 'Hypertension', criticality: 'HIGH' }],
      });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.type === 'PROBLEM_RESOLVED')).toBe(true);
    });

    it('should detect new critical alerts', () => {
      const current = createMockContext({
        alerts: [
          { code: 'HIGH_BP', label: 'Tension Élevée' },
          { code: 'DRUG_INTERACTION', label: 'Interaction Médicamenteuse' },
        ],
      });
      const previous = createMockContext({
        alerts: [{ code: 'HIGH_BP', label: 'Tension Élevée' }],
      });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.type === 'ALERT_ESCALATED')).toBe(true);
    });

    it('should detect version divergence', () => {
      const current = createMockContext({ contextVersion: 'v2.0' });
      const previous = createMockContext({ contextVersion: 'v1.0' });

      const deltas = service.computeDelta(current, previous);

      expect(deltas.some((d) => d.previousValue === 'v1.0')).toBe(true);
    });
  });

  describe('requiresUIRefresh', () => {
    it('should require refresh for critical changes', () => {
      const deltas = [
        {
          type: 'ALLERGY_ADDED' as const,
          severity: 'critical' as const,
          description: 'New critical allergy',
          affectedField: 'allergies',
          currentValue: 'Latex',
          timestamp: new Date(),
        },
      ];

      const result = service.requiresUIRefresh(deltas);

      expect(result).toBe(true);
    });

    it('should not require refresh for minor changes', () => {
      const deltas = [
        {
          type: 'PROBLEM_RESOLVED' as const,
          severity: 'info' as const,
          description: 'Problem resolved',
          affectedField: 'problemList',
          previousValue: 'Old problem',
          timestamp: new Date(),
        },
      ];

      const result = service.requiresUIRefresh(deltas);

      expect(result).toBe(false);
    });
  });

  describe('generateChangesSummary', () => {
    it('should generate readable summary', () => {
      const deltas = [
        {
          type: 'ALLERGY_ADDED' as const,
          severity: 'critical' as const,
          description: 'Nouvelle allergie: Latex',
          affectedField: 'allergies',
          currentValue: 'Latex',
          timestamp: new Date(),
        },
        {
          type: 'VITAL_SIGN_CHANGE' as const,
          severity: 'warning' as const,
          description: 'Chute de tension: 150/95 → 120/80',
          affectedField: 'tensionArterielle',
          timestamp: new Date(),
        },
      ];

      const summary = service.generateChangesSummary(deltas);

      expect(summary).toContain('🔴');
      expect(summary).toContain('Latex');
      expect(summary).toContain('tension');
    });

    it('should return empty message when no changes', () => {
      const summary = service.generateChangesSummary([]);

      expect(summary).toContain('Aucun changement');
    });
  });

  describe('critical change detection', () => {
    it('should mark severe BP drop as critical', () => {
      const current = createMockContext({
        latestVitals: {
          vitals: {
            tensionArterielle: { systolique: 90, diastolique: 60 },
            temperature: { valeur: 37.0 },
          },
          recordedAt: new Date(),
        } as any,
      });
      const previous = createMockContext({
        latestVitals: {
          vitals: {
            tensionArterielle: { systolique: 150, diastolique: 95 },
            temperature: { valeur: 37.0 },
          },
          recordedAt: new Date(),
        } as any,
      });

      const deltas = service.computeDelta(current, previous);
      const critical = deltas.filter((d) => d.severity === 'critical');

      expect(critical.length).toBeGreaterThan(0);
    });

    it('should mark temperature spike as critical', () => {
      const current = createMockContext({
        latestVitals: {
          vitals: {
            tensionArterielle: { systolique: 140, diastolique: 90 },
            temperature: { valeur: 40.5 },
          },
          recordedAt: new Date(),
          sourceType: 'CONSULTATION',
          sourceId: '1',
          summary: 'TA 140/90, température 40.5°C',
        } as any,
      });
      const previous = createMockContext({
        latestVitals: {
          vitals: {
            tensionArterielle: { systolique: 140, diastolique: 90 },
            temperature: { valeur: 37.0 },
          },
          recordedAt: new Date(),
          sourceType: 'CONSULTATION',
          sourceId: '1',
          summary: 'TA 140/90, température 37.0°C',
        } as any,
      });

      const deltas = service.computeDelta(current, previous);
      const temp = deltas.find((d) => d.affectedField === 'temperature');

      expect(temp?.severity).toBe('critical');
    });
  });
});
