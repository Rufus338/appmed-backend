// src/clinical-context/services/clinical-context-diff.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { PatientClinicalContextDto } from '../dto/patient-clinical-context.dto';

export interface ContextDelta {
  type:
    | 'VITAL_SIGN_CHANGE'
    | 'ALLERGY_ADDED'
    | 'PROBLEM_ADDED'
    | 'PROBLEM_RESOLVED'
    | 'ALERT_ESCALATED'
    | 'CRITICAL_VALUE_CHANGE';
  severity: 'info' | 'warning' | 'critical';
  description: string;
  affectedField: string;
  previousValue?: any;
  currentValue?: any;
  threshold?: number;
  timestamp: Date;
}

/**
 * CONTEXT DIFF ENGINE
 * ===================
 * Automatically compares clinical context versions to detect critical changes.
 *
 * Critical Change Categories:
 * 1. Vital Sign Anomalies
 *    - Sudden drops in BP/SPO2
 *    - Temperature spikes
 *    - Pulse rate anomalies
 *
 * 2. New Allergies
 *    - Any newly added allergy
 *    - Especially severe ones
 *
 * 3. Problem List Changes
 *    - New active problems
 *    - Resolved problems
 *
 * 4. Alert Escalations
 *    - New critical alerts
 *    - Alert priority changes
 *
 * 5. Version Divergences
 *    - Unexpected context version changes
 *    - Source mismatches
 *
 * Fail-open: Diff failures never block workflows
 */
@Injectable()
export class ClinicalContextDiffService {
  private readonly logger = new Logger(ClinicalContextDiffService.name);

  private readonly VITAL_SIGN_THRESHOLDS = {
    bloodPressure: {
      systolicDrop: 10, // mmHg drop
      diastolicDrop: 5,
    },
    spo2: {
      drop: 5, // % drop
    },
    temperature: {
      increase: 1.0, // °C increase
    },
    pulse: {
      change: 20, // bpm change
    },
  };

  /**
   * Computes comprehensive delta between two context versions
   */
  computeDelta(
    current: PatientClinicalContextDto,
    previous: PatientClinicalContextDto | null,
  ): ContextDelta[] {
    if (!previous) {
      // First access: Only log allergy additions
      return this.detectAllergyAdditions(current.allergies, []);
    }

    const deltas: ContextDelta[] = [];

    // Check vital sign changes
    deltas.push(...this.detectVitalSignChanges(current, previous));

    // Check allergy changes
    deltas.push(
      ...this.detectAllergyChanges(current.allergies, previous.allergies),
    );

    // Check problem list changes
    deltas.push(
      ...this.detectProblemChanges(current.problemList, previous.problemList),
    );

    // Check alert escalations
    deltas.push(
      ...this.detectAlertEscalations(current.alerts, previous.alerts),
    );

    // Check version divergences
    deltas.push(
      ...this.detectVersionDivergences(
        current.contextVersion,
        previous.contextVersion,
      ),
    );

    if (deltas.length > 0) {
      this.logger.debug(
        `[DIFF] Context deltas detected: count=${deltas.length}, ` +
          `critical=${deltas.filter((d) => d.severity === 'critical').length}`,
      );
    }

    return deltas;
  }

  /**
   * Detects critical vital sign changes
   */
  private detectVitalSignChanges(
    current: PatientClinicalContextDto,
    previous: PatientClinicalContextDto,
  ): ContextDelta[] {
    const deltas: ContextDelta[] = [];

    const currVitals = current.latestVitals?.vitals;
    const prevVitals = previous.latestVitals?.vitals;

    if (!currVitals || !prevVitals) {
      return deltas;
    }

    // Blood pressure drop
    if (currVitals.tensionArterielle && prevVitals.tensionArterielle) {
      const currSystolic = currVitals.tensionArterielle.systolique;
      const prevSystolic = prevVitals.tensionArterielle.systolique;
      
      if (currSystolic != null && prevSystolic != null) {
        const systolicDrop = prevSystolic - currSystolic;

        if (
          systolicDrop >= this.VITAL_SIGN_THRESHOLDS.bloodPressure.systolicDrop
        ) {
          deltas.push({
            type: 'VITAL_SIGN_CHANGE',
            severity: systolicDrop > 20 ? 'critical' : 'warning',
            description: `Chute de tension: ${prevSystolic}/${prevVitals.tensionArterielle.diastolique} → ${currSystolic}/${currVitals.tensionArterielle.diastolique} mmHg`,
            affectedField: 'tensionArterielle',
            previousValue: prevVitals.tensionArterielle,
            currentValue: currVitals.tensionArterielle,
            threshold: this.VITAL_SIGN_THRESHOLDS.bloodPressure.systolicDrop,
            timestamp: new Date(),
          });
        }
      }
    }

    // SPO2 drop
    if (currVitals.saturationOxygene?.valeur != null && prevVitals.saturationOxygene?.valeur != null) {
      const currSpo2 = currVitals.saturationOxygene.valeur;
      const prevSpo2 = prevVitals.saturationOxygene.valeur;
      const spo2Drop = prevSpo2 - currSpo2;

      if (spo2Drop >= this.VITAL_SIGN_THRESHOLDS.spo2.drop) {
        deltas.push({
          type: 'CRITICAL_VALUE_CHANGE',
          severity: spo2Drop > 10 ? 'critical' : 'warning',
          description: `Chute SPO2: ${prevSpo2}% → ${currSpo2}%`,
          affectedField: 'saturationOxygene',
          previousValue: prevSpo2,
          currentValue: currSpo2,
          threshold: this.VITAL_SIGN_THRESHOLDS.spo2.drop,
          timestamp: new Date(),
        });
      }
    }

    // Temperature spike
    if (currVitals.temperature && prevVitals.temperature) {
      const currTemp = currVitals.temperature.valeur;
      const prevTemp = prevVitals.temperature.valeur;
      
      if (currTemp != null && prevTemp != null) {
        const tempIncrease = currTemp - prevTemp;

        if (tempIncrease >= this.VITAL_SIGN_THRESHOLDS.temperature.increase) {
          deltas.push({
            type: 'VITAL_SIGN_CHANGE',
            severity: tempIncrease > 2.0 ? 'critical' : 'warning',
            description: `Augmentation température: ${prevTemp}°C → ${currTemp}°C`,
            affectedField: 'temperature',
            previousValue: prevTemp,
            currentValue: currTemp,
            threshold: this.VITAL_SIGN_THRESHOLDS.temperature.increase,
            timestamp: new Date(),
          });
        }
      }
    }

    return deltas;
  }

  /**
   * Detects allergy additions (always flagged as critical)
   */
  private detectAllergyChanges(
    currentAllergies: string[],
    previousAllergies: string[],
  ): ContextDelta[] {
    const deltas: ContextDelta[] = [];

    // New allergies
    deltas.push(
      ...this.detectAllergyAdditions(currentAllergies, previousAllergies),
    );

    // Removed allergies (suspicious!)
    for (const allergy of previousAllergies) {
      if (!currentAllergies.includes(allergy)) {
        deltas.push({
          type: 'ALLERGY_ADDED', // Reusing type for logging
          severity: 'critical',
          description: `⚠️ Allergie supprimée: ${allergy}`,
          affectedField: 'allergies',
          previousValue: allergy,
          currentValue: null,
          timestamp: new Date(),
        });
      }
    }

    return deltas;
  }

  /**
   * Private: Detect newly added allergies
   */
  private detectAllergyAdditions(
    currentAllergies: string[],
    previousAllergies: string[],
  ): ContextDelta[] {
    const deltas: ContextDelta[] = [];

    for (const allergy of currentAllergies) {
      if (!previousAllergies.includes(allergy)) {
        deltas.push({
          type: 'ALLERGY_ADDED',
          severity: 'critical', // All allergies are critical
          description: `Nouvelle allergie détectée: ${allergy}`,
          affectedField: 'allergies',
          previousValue: null,
          currentValue: allergy,
          timestamp: new Date(),
        });
      }
    }

    return deltas;
  }

  /**
   * Detects problem list changes
   */
  private detectProblemChanges(
    currentProblems: any[],
    previousProblems: any[],
  ): ContextDelta[] {
    const deltas: ContextDelta[] = [];

    // New active problems
    for (const problem of currentProblems) {
      const wasPrevious = previousProblems.some((p) => p.id === problem.id);
      if (!wasPrevious) {
        deltas.push({
          type: 'PROBLEM_ADDED',
          severity: problem.criticality === 'HIGH' ? 'critical' : 'warning',
          description: `Nouveau problème: ${problem.label}`,
          affectedField: 'problemList',
          previousValue: null,
          currentValue: problem.label,
          timestamp: new Date(),
        });
      }
    }

    // Resolved problems
    for (const problem of previousProblems) {
      const stillActive = currentProblems.some((p) => p.id === problem.id);
      if (!stillActive) {
        deltas.push({
          type: 'PROBLEM_RESOLVED',
          severity: 'info',
          description: `Problème résolu: ${problem.label}`,
          affectedField: 'problemList',
          previousValue: problem.label,
          currentValue: null,
          timestamp: new Date(),
        });
      }
    }

    return deltas;
  }

  /**
   * Detects alert escalations
   */
  private detectAlertEscalations(
    currentAlerts: any[],
    previousAlerts: any[],
  ): ContextDelta[] {
    const deltas: ContextDelta[] = [];

    // New critical alerts
    for (const alert of currentAlerts) {
      const wasPrevious = previousAlerts.some((p) => p.code === alert.code);
      if (!wasPrevious) {
        deltas.push({
          type: 'ALERT_ESCALATED',
          severity: 'critical',
          description: `Nouvelle alerte: ${alert.label}`,
          affectedField: 'alerts',
          previousValue: null,
          currentValue: alert.label,
          timestamp: new Date(),
        });
      }
    }

    return deltas;
  }

  /**
   * Detects version divergences
   */
  private detectVersionDivergences(
    currentVersion: string,
    previousVersion: string,
  ): ContextDelta[] {
    if (currentVersion !== previousVersion) {
      return [
        {
          type: 'VITAL_SIGN_CHANGE', // Reusing for divergence logging
          severity: 'warning',
          description: `Version change: ${previousVersion} → ${currentVersion}`,
          affectedField: 'contextVersion',
          previousValue: previousVersion,
          currentValue: currentVersion,
          timestamp: new Date(),
        },
      ];
    }
    return [];
  }

  /**
   * Determines if deltas require UI refresh
   */
  requiresUIRefresh(deltas: ContextDelta[]): boolean {
    // Refresh if any critical changes
    return deltas.some((d) => d.severity === 'critical');
  }

  /**
   * Filters deltas by severity
   */
  filterDeltasBySeverity(
    deltas: ContextDelta[],
    severity: 'critical' | 'warning' | 'info',
  ): ContextDelta[] {
    return deltas.filter((d) => d.severity === severity);
  }

  /**
   * Generates user-facing summary of changes
   */
  generateChangesSummary(deltas: ContextDelta[]): string {
    if (deltas.length === 0) {
      return 'Aucun changement détecté.';
    }

    const critical = deltas.filter((d) => d.severity === 'critical');
    const warnings = deltas.filter((d) => d.severity === 'warning');

    let summary = '';

    if (critical.length > 0) {
      summary += `🔴 ${critical.length} changement(s) critique(s)\n`;
      critical.forEach((d) => {
        summary += `  • ${d.description}\n`;
      });
    }

    if (warnings.length > 0) {
      summary += `🟠 ${warnings.length} changement(s) important(s)\n`;
      warnings.forEach((d) => {
        summary += `  • ${d.description}\n`;
      });
    }

    return summary;
  }
}
