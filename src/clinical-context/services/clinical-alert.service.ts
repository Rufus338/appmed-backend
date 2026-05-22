import { Injectable } from '@nestjs/common';
import { SignesVitauxDto } from '../../consultation/dto/signes-vitaux.dto';
import { ClinicalCriticalityLevel } from '../enums/clinical-context.enums';
import { ClinicalAlert } from '../interfaces/clinical-context.interfaces';
import { PatientClinicalFactProjection } from '../projections/patient-clinical-context.projection';

@Injectable()
export class ClinicalAlertService {
  buildAlerts(params: {
    activeFacts: PatientClinicalFactProjection[];
    latestVitals?: SignesVitauxDto | null;
    latestVitalsSourceType?: string | null;
    latestVitalsSourceId?: string | null;
  }): ClinicalAlert[] {
    const alerts: ClinicalAlert[] = [];
    const {
      activeFacts,
      latestVitals,
      latestVitalsSourceId,
      latestVitalsSourceType,
    } = params;

    for (const fact of activeFacts) {
      if (
        fact.criticality === ClinicalCriticalityLevel.CRITICAL ||
        fact.criticality === ClinicalCriticalityLevel.HIGH
      ) {
        alerts.push({
          code: `FACT_${fact.normalizedKey}`,
          label: fact.label,
          criticality: fact.criticality,
          sourceType: fact.sourceType,
          sourceId: fact.sourceId,
          metadata: {
            category: fact.category,
            status: fact.status,
          },
        });
      }
    }

    const systolic = latestVitals?.tensionArterielle?.systolique;
    const diastolic = latestVitals?.tensionArterielle?.diastolique;
    const temperature = latestVitals?.temperature?.valeur;
    const spo2 = latestVitals?.saturationOxygene?.valeur;
    const heartRate = latestVitals?.frequenceCardiaque?.valeur;
    const painScore = latestVitals?.douleur?.score;

    if (typeof systolic === 'number' && typeof diastolic === 'number') {
      if (systolic >= 180 || diastolic >= 120) {
        alerts.push({
          code: 'BP_CRITICAL_HIGH',
          label: `TA critique ${systolic}/${diastolic}`,
          criticality: ClinicalCriticalityLevel.CRITICAL,
          sourceType: latestVitalsSourceType,
          sourceId: latestVitalsSourceId,
        });
      } else if (systolic <= 80 || diastolic <= 50) {
        alerts.push({
          code: 'BP_CRITICAL_LOW',
          label: `Hypotension ${systolic}/${diastolic}`,
          criticality: ClinicalCriticalityLevel.HIGH,
          sourceType: latestVitalsSourceType,
          sourceId: latestVitalsSourceId,
        });
      }
    }

    if (typeof temperature === 'number') {
      if (temperature >= 39) {
        alerts.push({
          code: 'TEMP_HIGH',
          label: `Hyperthermie ${temperature}°C`,
          criticality: ClinicalCriticalityLevel.HIGH,
          sourceType: latestVitalsSourceType,
          sourceId: latestVitalsSourceId,
        });
      } else if (temperature <= 35) {
        alerts.push({
          code: 'TEMP_LOW',
          label: `Hypothermie ${temperature}°C`,
          criticality: ClinicalCriticalityLevel.HIGH,
          sourceType: latestVitalsSourceType,
          sourceId: latestVitalsSourceId,
        });
      }
    }

    if (typeof spo2 === 'number' && spo2 < 92) {
      alerts.push({
        code: 'SPO2_LOW',
        label: `SpO₂ basse ${spo2}%`,
        criticality:
          spo2 < 88
            ? ClinicalCriticalityLevel.CRITICAL
            : ClinicalCriticalityLevel.HIGH,
        sourceType: latestVitalsSourceType,
        sourceId: latestVitalsSourceId,
      });
    }

    if (typeof heartRate === 'number') {
      if (heartRate > 130) {
        alerts.push({
          code: 'HEART_RATE_HIGH',
          label: `Tachycardie ${heartRate}/min`,
          criticality: ClinicalCriticalityLevel.HIGH,
          sourceType: latestVitalsSourceType,
          sourceId: latestVitalsSourceId,
        });
      } else if (heartRate < 40) {
        alerts.push({
          code: 'HEART_RATE_LOW',
          label: `Bradycardie ${heartRate}/min`,
          criticality: ClinicalCriticalityLevel.HIGH,
          sourceType: latestVitalsSourceType,
          sourceId: latestVitalsSourceId,
        });
      }
    }

    if (typeof painScore === 'number' && painScore >= 8) {
      alerts.push({
        code: 'PAIN_SEVERE',
        label: `Douleur sévère ${painScore}/10`,
        criticality: ClinicalCriticalityLevel.MODERATE,
        sourceType: latestVitalsSourceType,
        sourceId: latestVitalsSourceId,
      });
    }

    return this.dedupeAlerts(alerts);
  }

  private dedupeAlerts(alerts: ClinicalAlert[]): ClinicalAlert[] {
    const seen = new Set<string>();
    return alerts.filter((alert) => {
      const key = `${alert.code}:${alert.sourceType ?? 'na'}:${alert.sourceId ?? 'na'}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }
}
