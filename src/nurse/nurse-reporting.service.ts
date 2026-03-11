import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import {
  NurseAction,
  NurseActionStatus,
  NurseActionType,
} from './nurse-action.entity';
import {
  NurseObservation,
  ObservationParameterType,
} from './nurse-observation.entity';
import {
  NurseMedicationAdministration,
  MedicationAdministrationStatus,
} from './nurse-medication-administration.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';

export interface NursePerformanceReport {
  nurseId: string; // membershipId
  nurseName: string;
  period: { startDate: string; endDate: string };
  totalActions: number;
  completedActions: number;
  completionRate: number;
  averageActionDuration: number;
  medicationsAdministered: number;
  observationsRecorded: number;
  emergencyActionsHandled: number;
  patientsCarredFor: number;
  workDaysActive: number;
  performanceScore: number;
}

export interface PatientCareReport {
  patientId: number;
  patientName: string;
  period: { startDate: string; endDate: string };
  totalCareActions: number;
  vitalSignsChecks: number;
  medicationsReceived: number;
  abnormalObservations: number;
  careHoursTotal: number;
  primaryNurses: string[];
  careQualityScore: number;
  recommendations: string[];
}

export interface DepartmentAnalytics {
  period: { startDate: string; endDate: string };
  totalNurses: number;
  totalPatients: number;
  totalActions: number;
  actionsByType: Record<NurseActionType, number>;
  completionRates: {
    overall: number;
    byNurse: Array<{ nurseId: string; nurseName: string; rate: number }>;
  };
  workloadDistribution: {
    balanced: number;
    overloaded: number;
    underutilized: number;
  };
  qualityMetrics: {
    medicationErrors: number;
    incidentReports: number;
    patientSatisfaction: number;
  };
  trends: {
    dailyActionCounts: Array<{ date: string; count: number }>;
    peakHours: Array<{ hour: number; count: number }>;
  };
}

export interface VitalSignsTrend {
  patientId: number;
  patientName: string;
  parameter: ObservationParameterType;
  period: { startDate: string; endDate: string };
  measurements: Array<{
    date: string;
    value: string;
    unit: string;
    isAbnormal: boolean;
    nurse: string;
  }>;
  trend: 'IMPROVING' | 'STABLE' | 'DECLINING' | 'CRITICAL';
  averageValue: number;
  normalRange: { min: number; max: number };
  recommendations: string[];
}

@Injectable()
export class NurseReportingService {
  private readonly logger = new Logger(NurseReportingService.name);

  constructor(
    @InjectRepository(NurseAction)
    private readonly actionRepository: Repository<NurseAction>,
    @InjectRepository(NurseObservation)
    private readonly observationRepository: Repository<NurseObservation>,
    @InjectRepository(NurseMedicationAdministration)
    private readonly medicationRepository: Repository<NurseMedicationAdministration>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
  ) {}

  async generateNursePerformanceReport(
    nurseId: string,
    startDate: string,
    endDate: string,
  ): Promise<NursePerformanceReport> {
    const nurseMembership = await this.membershipRepository.findOne({
      where: { id: nurseId },
      relations: ['identity'],
    });
    if (!nurseMembership) throw new Error('Infirmier non trouvé');

    const period = { startDate, endDate };
    const dateRange = {
      start: new Date(startDate),
      end: new Date(endDate),
    };

    // Actions de l'infirmier sur la période
    const actions = await this.actionRepository.find({
      where: {
        staffMembershipId: nurseId,
        dateTime: Between(dateRange.start, dateRange.end),
      },
      relations: ['patient'],
    });

    const totalActions = actions.length;
    const completedActions = actions.filter(
      (a) => a.statut === NurseActionStatus.DONE,
    ).length;
    const completionRate =
      totalActions > 0
        ? Math.round((completedActions / totalActions) * 100)
        : 0;

    // Durée moyenne des actions
    const actionsWithDuration = actions.filter((a) => a.dureeMinutes);
    const averageActionDuration =
      actionsWithDuration.length > 0
        ? Math.round(
            actionsWithDuration.reduce(
              (sum, a) => sum + (a.dureeMinutes || 0),
              0,
            ) / actionsWithDuration.length,
          )
        : 0;

    // Médicaments administrés
    const medicationsAdministered = await this.medicationRepository.count({
      where: {
        nurseMembershipId: nurseId,
        heureAdministration: Between(dateRange.start, dateRange.end),
        statut: MedicationAdministrationStatus.ADMINISTERED,
      },
    });

    // Observations enregistrées
    const observationsRecorded = await this.observationRepository.count({
      where: {
        nurseMembershipId: nurseId,
        dateTime: Between(dateRange.start, dateRange.end),
      },
    });

    // Actions d'urgence gérées
    const emergencyActionsHandled = actions.filter(
      (a) => a.isUrgent && a.statut === NurseActionStatus.DONE,
    ).length;

    // Patients soignés (unique)
    const uniquePatients = new Set(actions.map((a) => a.patient.id));
    const patientsCarredFor = uniquePatients.size;

    // Jours de travail actifs
    const activeDates = new Set(actions.map((a) => a.dateTime.toDateString()));
    const workDaysActive = activeDates.size;

    // Score de performance (algorithme personnalisé)
    const performanceScore = this.calculatePerformanceScore({
      completionRate,
      averageActionDuration,
      emergencyActionsHandled,
      totalActions,
      medicationsAdministered,
      observationsRecorded,
    });

    return {
      nurseId,
      nurseName: nurseMembership.identity?.fullName || nurseMembership.identityId,
      period,
      totalActions,
      completedActions,
      completionRate,
      averageActionDuration,
      medicationsAdministered,
      observationsRecorded,
      emergencyActionsHandled,
      patientsCarredFor,
      workDaysActive,
      performanceScore,
    };
  }

  async generatePatientCareReport(
    patientId: number,
    startDate: string,
    endDate: string,
  ): Promise<PatientCareReport> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new Error('Patient non trouvé');
    }

    const period = { startDate, endDate };
    const dateRange = {
      start: new Date(startDate),
      end: new Date(endDate),
    };

    // Actions de soins pour ce patient
    const careActions = await this.actionRepository.find({
      where: {
        patient: { id: patientId },
        dateTime: Between(dateRange.start, dateRange.end),
      },
      relations: ['staffMembership', 'staffMembership.identity'],
    });

    const totalCareActions = careActions.length;

    // Prises de constantes vitales
    const vitalSignsChecks = await this.observationRepository.count({
      where: {
        patient: { id: patientId },
        dateTime: Between(dateRange.start, dateRange.end),
        parametre: ObservationParameterType.VITAL_SIGNS,
      },
    });

    // Médicaments reçus
    const medicationsReceived = await this.medicationRepository.count({
      where: {
        patient: { id: patientId },
        heureAdministration: Between(dateRange.start, dateRange.end),
        statut: MedicationAdministrationStatus.ADMINISTERED,
      },
    });

    // Observations anormales
    const abnormalObservations = await this.observationRepository.count({
      where: {
        patient: { id: patientId },
        dateTime: Between(dateRange.start, dateRange.end),
        isAbnormal: true,
      },
    });

    // Heures totales de soins
    const actionsWithDuration = careActions.filter((a) => a.dureeMinutes);
    const careHoursTotal =
      actionsWithDuration.length > 0
        ? Math.round(
            (actionsWithDuration.reduce(
              (sum, a) => sum + (a.dureeMinutes || 0),
              0,
            ) /
              60) *
              10,
          ) / 10
        : 0;

    // Infirmiers principaux
    const nurseFrequency = new Map<string, { name: string; count: number }>();
    careActions.forEach((action) => {
      const nurseId = action.staffMembershipId;
      const nurseName =
        action.staffMembership?.identity?.fullName || action.staffMembershipId;
      if (nurseFrequency.has(nurseId)) {
        nurseFrequency.get(nurseId)!.count++;
      } else {
        nurseFrequency.set(nurseId, { name: nurseName, count: 1 });
      }
    });

    const primaryNurses = Array.from(nurseFrequency.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
      .map((n) => n.name);

    // Score de qualité des soins
    const careQualityScore = this.calculateCareQualityScore({
      totalCareActions,
      medicationsReceived,
      abnormalObservations,
      careHoursTotal,
    });

    // Recommandations basées sur l'analyse
    const recommendations = this.generateCareRecommendations({
      totalCareActions,
      abnormalObservations,
      careHoursTotal,
      medicationsReceived,
    });

    return {
      patientId,
      patientName: `${patient.firstName} ${patient.lastName}`,
      period,
      totalCareActions,
      vitalSignsChecks,
      medicationsReceived,
      abnormalObservations,
      careHoursTotal,
      primaryNurses,
      careQualityScore,
      recommendations,
    };
  }

  async generateDepartmentAnalytics(
    startDate: string,
    endDate: string,
  ): Promise<DepartmentAnalytics> {
    const period = { startDate, endDate };
    const dateRange = {
      start: new Date(startDate),
      end: new Date(endDate),
    };

    // Métriques de base
    const [totalPatients, allActions] = await Promise.all([
      this.patientRepository.count(),
      this.actionRepository.find({
        where: { dateTime: Between(dateRange.start, dateRange.end) },
        relations: ['staffMembership', 'staffMembership.identity'],
      }),
    ]);
    const totalNurses = new Set(allActions.map((a) => a.staffMembershipId)).size;

    const totalActions = allActions.length;

    // Actions par type
    const actionsByType = Object.values(NurseActionType).reduce(
      (acc, type) => {
        acc[type] = allActions.filter((a) => a.typeAction === type).length;
        return acc;
      },
      {} as Record<NurseActionType, number>,
    );

    // Taux de completion global
    const completedActions = allActions.filter(
      (a) => a.statut === NurseActionStatus.DONE,
    ).length;
    const overallCompletionRate =
      totalActions > 0
        ? Math.round((completedActions / totalActions) * 100)
        : 0;

    // Taux de completion par infirmier
    const nurseActionMap = new Map<
      string,
      { nurseId: string; nurseName: string; total: number; completed: number }
    >();
    allActions.forEach((action) => {
      const nurseId = action.staffMembershipId;
      const nurseName =
        action.staffMembership?.identity?.fullName || action.staffMembershipId;
      if (!nurseActionMap.has(nurseId)) {
        nurseActionMap.set(nurseId, {
          nurseId,
          nurseName,
          total: 0,
          completed: 0,
        });
      }
      const entry = nurseActionMap.get(nurseId)!;
      entry.total++;
      if (action.statut === NurseActionStatus.DONE) {
        entry.completed++;
      }
    });

    const completionRatesByNurse = Array.from(nurseActionMap.values()).map(
      (entry) => ({
        nurseId: entry.nurseId,
        nurseName: entry.nurseName,
        rate:
          entry.total > 0
            ? Math.round((entry.completed / entry.total) * 100)
            : 0,
      }),
    );

    // Distribution de la charge de travail
    const workloadDistribution = this.analyzeWorkloadDistribution(
      completionRatesByNurse,
      allActions,
    );

    // Métriques de qualité
    const qualityMetrics = await this.calculateQualityMetrics(dateRange);

    // Tendances
    const trends = await this.calculateTrends(allActions, dateRange);

    return {
      period,
      totalNurses,
      totalPatients,
      totalActions,
      actionsByType,
      completionRates: {
        overall: overallCompletionRate,
        byNurse: completionRatesByNurse,
      },
      workloadDistribution,
      qualityMetrics,
      trends,
    };
  }

  async generateVitalSignsTrend(
    patientId: number,
    parameter: ObservationParameterType,
    days: number = 7,
  ): Promise<VitalSignsTrend> {
    const patient = await this.patientRepository.findOne({
      where: { id: patientId },
    });
    if (!patient) {
      throw new Error('Patient non trouvé');
    }

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const observations = await this.observationRepository.find({
      where: {
        patient: { id: patientId },
        parametre: parameter,
        dateTime: Between(startDate, endDate),
      },
      relations: ['nurseMembership', 'nurseMembership.identity'],
      order: { dateTime: 'ASC' },
    });

    const measurements = observations.map((obs) => ({
      date: obs.dateTime.toISOString(),
      value: obs.valeur,
      unit: obs.unite || '',
      isAbnormal: obs.isAbnormal,
      nurse: obs.nurseMembership?.identity?.fullName || obs.nurseMembershipId,
    }));

    // Calculer la tendance
    const numericValues = observations
      .map((obs) => parseFloat(obs.valeur))
      .filter((val) => !isNaN(val));

    const trend = this.calculateTrend(numericValues);
    const averageValue =
      numericValues.length > 0
        ? Math.round(
            (numericValues.reduce((sum, val) => sum + val, 0) /
              numericValues.length) *
              100,
          ) / 100
        : 0;

    const normalRange = this.getNormalRange(parameter);
    const recommendations = this.generateVitalSignsRecommendations(
      parameter,
      trend,
      averageValue,
      normalRange,
    );

    return {
      patientId,
      patientName: `${patient.firstName} ${patient.lastName}`,
      parameter,
      period: {
        startDate: startDate.toISOString().split('T')[0] || '',
        endDate: endDate.toISOString().split('T')[0] || '',
      },
      measurements,
      trend,
      averageValue,
      normalRange,
      recommendations,
    };
  }

  private calculatePerformanceScore(metrics: any): number {
    let score = 0;

    // Taux de completion (40% du score)
    score += (metrics.completionRate / 100) * 40;

    // Efficacité (durée moyenne) (20% du score)
    const efficiencyScore =
      metrics.averageActionDuration > 0
        ? Math.max(0, 20 - (metrics.averageActionDuration / 60) * 5)
        : 10;
    score += efficiencyScore;

    // Gestion des urgences (25% du score)
    const emergencyScore = Math.min(25, metrics.emergencyActionsHandled * 5);
    score += emergencyScore;

    // Volume d'activité (15% du score)
    const volumeScore = Math.min(15, (metrics.totalActions / 10) * 15);
    score += volumeScore;

    return Math.round(Math.min(100, score));
  }

  private calculateCareQualityScore(metrics: any): number {
    let score = 100;

    // Pénaliser si trop peu d'actions de soins
    if (metrics.totalCareActions < 5) score -= 20;

    // Pénaliser les observations anormales excessives
    if (metrics.abnormalObservations > metrics.totalCareActions * 0.3)
      score -= 15;

    // Bonus pour les soins réguliers
    if (metrics.careHoursTotal > 2) score += 10;

    return Math.max(0, Math.min(100, score));
  }

  private generateCareRecommendations(metrics: any): string[] {
    const recommendations: string[] = [];

    if (metrics.totalCareActions < 5) {
      recommendations.push('Augmenter la fréquence des soins');
    }

    if (metrics.abnormalObservations > 3) {
      recommendations.push('Surveillance médicale renforcée recommandée');
    }

    if (metrics.careHoursTotal < 1) {
      recommendations.push('Temps de soins insuffisant');
    }

    return recommendations;
  }

  private analyzeWorkloadDistribution(nurses: any[], actions: any[]) {
    const avgActionsPerNurse = actions.length / nurses.length;

    let balanced = 0;
    let overloaded = 0;
    let underutilized = 0;

    nurses.forEach((nurse) => {
      const nurseActions = actions.filter(
        (a) => a.staffMembershipId === nurse.nurseId,
      ).length;
      const ratio = nurseActions / avgActionsPerNurse;

      if (ratio >= 0.8 && ratio <= 1.2) balanced++;
      else if (ratio > 1.2) overloaded++;
      else underutilized++;
    });

    return { balanced, overloaded, underutilized };
  }

  private async calculateQualityMetrics(dateRange: any) {
    // Simples métriques de qualité - à adapter selon les besoins
    const medicationErrors = await this.medicationRepository.count({
      where: {
        statut: MedicationAdministrationStatus.CONTRAINDICATED,
        heureAdministration: Between(dateRange.start, dateRange.end),
      },
    });

    const incidentReports = await this.actionRepository.count({
      where: {
        statut: NurseActionStatus.INCIDENT,
        dateTime: Between(dateRange.start, dateRange.end),
      },
    });

    return {
      medicationErrors,
      incidentReports,
      patientSatisfaction: 85, // Valeur fictive - à intégrer avec un système de satisfaction
    };
  }

  private async calculateTrends(actions: any[], dateRange: any) {
    // Comptes quotidiens
    const dailyCounts = new Map<string, number>();
    const hourlyCounts = new Map<number, number>();

    actions.forEach((action) => {
      const date = action.dateTime.toISOString().split('T')[0];
      const hour = action.dateTime.getHours();

      dailyCounts.set(date, (dailyCounts.get(date) || 0) + 1);
      hourlyCounts.set(hour, (hourlyCounts.get(hour) || 0) + 1);
    });

    const dailyActionCounts = Array.from(dailyCounts.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const peakHours = Array.from(hourlyCounts.entries())
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return { dailyActionCounts, peakHours };
  }

  private calculateTrend(
    values: number[],
  ): 'IMPROVING' | 'STABLE' | 'DECLINING' | 'CRITICAL' {
    if (values.length < 3) return 'STABLE';

    const firstHalf = values.slice(0, Math.floor(values.length / 2));
    const secondHalf = values.slice(Math.floor(values.length / 2));

    const firstAvg =
      firstHalf.reduce((sum, val) => sum + val, 0) / firstHalf.length;
    const secondAvg =
      secondHalf.reduce((sum, val) => sum + val, 0) / secondHalf.length;

    const change = ((secondAvg - firstAvg) / firstAvg) * 100;

    if (Math.abs(change) < 5) return 'STABLE';
    if (change > 15) return 'CRITICAL';
    if (change > 0) return 'DECLINING'; // Pour les signes vitaux, une augmentation peut être inquiétante
    return 'IMPROVING';
  }

  private getNormalRange(parameter: ObservationParameterType): {
    min: number;
    max: number;
  } {
    const ranges: any = {
      [ObservationParameterType.TEMPERATURE]: { min: 36.1, max: 37.2 },
      [ObservationParameterType.HEART_RATE]: { min: 60, max: 100 },
      [ObservationParameterType.BLOOD_PRESSURE]: { min: 90, max: 140 }, // Systolique
      [ObservationParameterType.OXYGEN_SATURATION]: { min: 95, max: 100 },
      [ObservationParameterType.RESPIRATORY_RATE]: { min: 12, max: 20 },
      [ObservationParameterType.PAIN_SCALE]: { min: 0, max: 10 },
    };

    return ranges[parameter] || { min: 0, max: 100 };
  }

  private generateVitalSignsRecommendations(
    parameter: ObservationParameterType,
    trend: string,
    averageValue: number,
    normalRange: { min: number; max: number },
  ): string[] {
    const recommendations: string[] = [];

    if (trend === 'CRITICAL') {
      recommendations.push('Consultation médicale urgente recommandée');
    }

    if (averageValue < normalRange.min) {
      recommendations.push(
        `${parameter} en dessous de la normale - surveillance accrue`,
      );
    } else if (averageValue > normalRange.max) {
      recommendations.push(
        `${parameter} au-dessus de la normale - évaluation médicale`,
      );
    }

    if (trend === 'DECLINING') {
      recommendations.push('Tendance préoccupante - révision du plan de soins');
    }

    return recommendations;
  }
}
