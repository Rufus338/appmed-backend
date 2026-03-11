import { Injectable, Logger, Optional, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, Between } from 'typeorm';
import {
  NurseAction,
  NurseActionStatus,
  NurseActionPriority,
} from './nurse-action.entity';
import {
  NurseObservation,
  ObservationSeverity,
} from './nurse-observation.entity';
import {
  NurseMedicationAdministration,
  MedicationAdministrationStatus,
} from './nurse-medication-administration.entity';
import { Patient } from '../patient/patient.entity';
import { NotificationService } from '../notification/notification.service';
import { NotificationType, NotificationPriority } from '../notification/notification.entity';

export interface NotificationAlert {
  id: string;
  type:
    | 'ACTION_OVERDUE'
    | 'MEDICATION_MISSED'
    | 'VITAL_SIGNS_ABNORMAL'
    | 'FOLLOW_UP_DUE'
    | 'URGENT_ACTION';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  title: string;
  message: string;
  patientId: number;
  patientName: string;
  membershipId?: string;
  entityId: number;
  entityType: 'action' | 'observation' | 'medication';
  createdAt: Date;
  isRead: boolean;
  requiresAction: boolean;
}

export interface DashboardStats {
  totalActions: number;
  overdueActions: number;
  urgentActions: number;
  abnormalObservations: number;
  missedMedications: number;
  followUpsDue: number;
  workloadScore: number; // Score de charge de travail (0-100)
}

@Injectable()
export class NurseNotificationService {
  private readonly logger = new Logger(NurseNotificationService.name);

  constructor(
    @InjectRepository(NurseAction)
    private readonly actionRepository: Repository<NurseAction>,
    @InjectRepository(NurseObservation)
    private readonly observationRepository: Repository<NurseObservation>,
    @InjectRepository(NurseMedicationAdministration)
    private readonly medicationRepository: Repository<NurseMedicationAdministration>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    @Optional() @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
  ) {}

  async generateAlerts(membershipId?: string): Promise<NotificationAlert[]> {
    const alerts: NotificationAlert[] = [];

    // Actions en retard
    const overdueActions = await this.getOverdueActions(membershipId);
    alerts.push(
      ...overdueActions.map((action) => this.createActionOverdueAlert(action)),
    );

    // Médicaments manqués
    const missedMedications = await this.getMissedMedications(membershipId);
    alerts.push(
      ...missedMedications.map((med) => this.createMedicationMissedAlert(med)),
    );

    // Observations anormales récentes
    const abnormalObservations = await this.getRecentAbnormalObservations();
    alerts.push(
      ...abnormalObservations.map((obs) =>
        this.createAbnormalObservationAlert(obs),
      ),
    );

    // Actions urgentes
    const urgentActions = await this.getUrgentActions(membershipId);
    alerts.push(
      ...urgentActions.map((action) => this.createUrgentActionAlert(action)),
    );

    // Suivis dus
    const followUpsDue = await this.getFollowUpsDue();
    alerts.push(
      ...followUpsDue.map((action) => this.createFollowUpAlert(action)),
    );

    // Trier par sévérité et date
    return alerts.sort((a, b) => {
      const severityOrder = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
      if (severityOrder[a.severity] !== severityOrder[b.severity]) {
        return severityOrder[b.severity] - severityOrder[a.severity];
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  async getDashboardStats(membershipId?: string): Promise<DashboardStats> {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const whereClause: any = {
      dateTime: Between(today, tomorrow),
    };

    if (membershipId) {
      whereClause.staffMembershipId = membershipId;
    }

    const [
      totalActions,
      overdueActions,
      urgentActions,
      abnormalObservations,
      missedMedications,
      followUpsDue,
    ] = await Promise.all([
      this.actionRepository.count({ where: whereClause }),
      this.actionRepository.count({
        where: {
          ...whereClause,
          dateTime: LessThan(now),
          statut: NurseActionStatus.PENDING,
        },
      }),
      this.actionRepository.count({
        where: {
          ...whereClause,
          priority: NurseActionPriority.URGENT,
          statut: NurseActionStatus.PENDING,
        },
      }),
      this.observationRepository.count({
        where: {
          isAbnormal: true,
          dateTime: Between(today, tomorrow),
          ...(membershipId && { nurseMembershipId: membershipId }),
        },
      }),
      this.medicationRepository.count({
        where: {
          statut: MedicationAdministrationStatus.MISSED,
          heureAdministration: Between(today, tomorrow),
          ...(membershipId && { nurseMembershipId: membershipId }),
        },
      }),
      this.actionRepository.count({
        where: {
          needsFollowUp: true,
          followUpDate: Between(today, tomorrow),
          statut: NurseActionStatus.DONE,
          ...(membershipId && { staffMembershipId: membershipId }),
        },
      }),
    ]);

    // Calculer le score de charge de travail
    const workloadScore = this.calculateWorkloadScore({
      totalActions,
      overdueActions,
      urgentActions,
      abnormalObservations,
    });

    return {
      totalActions,
      overdueActions,
      urgentActions,
      abnormalObservations,
      missedMedications,
      followUpsDue,
      workloadScore,
    };
  }

  async sendAlert(alert: NotificationAlert): Promise<void> {
    this.logger.warn(
      `ALERTE [${alert.severity}]: ${alert.title} - ${alert.message}`,
    );

    // ✅ Intégration avec le système de notification central
    if (this.notificationService && alert.membershipId) {
      try {
        // Mapper la sévérité vers la priorité
        const priority = this.mapSeverityToPriority(alert.severity);
        
        // Mapper le type d'alerte vers le type de notification
        const notificationType = this.mapAlertTypeToNotificationType(alert.type);

        await this.notificationService.createNotification({
          membershipId: alert.membershipId,
          type: notificationType,
          priority,
          title: alert.title,
          message: alert.message,
          data: {
            alertId: alert.id,
            alertType: alert.type,
            patientId: alert.patientId,
            patientName: alert.patientName,
            entityId: alert.entityId,
            entityType: alert.entityType,
            requiresAction: alert.requiresAction,
          },
          link: this.getAlertLink(alert),
        });
      } catch (notifError) {
        this.logger.error(`Erreur notification alerte infirmière: ${notifError instanceof Error ? notifError.message : String(notifError)}`);
      }
    }

    // Si c'est critique, notifier tous les médecins disponibles
    if (alert.severity === 'CRITICAL') {
      // TODO: implémenter notification médecins via StaffMembership (nouveau système)
      this.logger.warn('Alerte CRITICAL: notification médecins à implémenter (StaffMembership)');
    }
  }

  /**
   * Mapper la sévérité d'alerte vers la priorité de notification
   */
  private mapSeverityToPriority(severity: NotificationAlert['severity']): NotificationPriority {
    switch (severity) {
      case 'CRITICAL':
        return NotificationPriority.URGENT;
      case 'HIGH':
        return NotificationPriority.HIGH;
      case 'MEDIUM':
        return NotificationPriority.MEDIUM;
      case 'LOW':
      default:
        return NotificationPriority.LOW;
    }
  }

  /**
   * Mapper le type d'alerte vers le type de notification
   */
  private mapAlertTypeToNotificationType(alertType: NotificationAlert['type']): NotificationType {
    switch (alertType) {
      case 'ACTION_OVERDUE':
        return NotificationType.ACTION_OVERDUE;
      case 'MEDICATION_MISSED':
        return NotificationType.MEDICATION_MISSED;
      case 'VITAL_SIGNS_ABNORMAL':
        return NotificationType.VITAL_SIGNS_ABNORMAL;
      case 'URGENT_ACTION':
        return NotificationType.NURSE_ALERT;
      case 'FOLLOW_UP_DUE':
        return NotificationType.REMINDER;
      default:
        return NotificationType.NURSE_ALERT;
    }
  }

  /**
   * Générer le lien vers l'entité concernée
   */
  private getAlertLink(alert: NotificationAlert): string {
    switch (alert.entityType) {
      case 'action':
        return `/nurse/actions/${alert.entityId}`;
      case 'medication':
        return `/nurse/medications/${alert.entityId}`;
      case 'observation':
        return `/nurse/observations/${alert.entityId}`;
      default:
        return `/patients/${alert.patientId}`;
    }
  }

  async markAlertAsRead(alertId: string, membershipId: string): Promise<void> {
    // Implémentation pour marquer une alerte comme lue
    // Dans une vraie application, on stockerait les alertes en base
    this.logger.log(`Alerte ${alertId} marquée comme lue par membership ${membershipId}`);
  }

  private async getOverdueActions(membershipId?: string): Promise<NurseAction[]> {
    const now = new Date();
    const whereClause: any = {
      dateTime: LessThan(now),
      statut: NurseActionStatus.PENDING,
    };

    if (membershipId) {
      whereClause.staffMembershipId = membershipId;
    }

    return await this.actionRepository.find({
      where: whereClause,
      relations: ['patient', 'staffMembership', 'staffMembership.identity'],
      order: { dateTime: 'ASC' },
      take: 10,
    });
  }

  private async getMissedMedications(
    membershipId?: string,
  ): Promise<NurseMedicationAdministration[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const now = new Date();

    const whereClause: any = {
      heurePrescrite: Between(today, now),
      statut: MedicationAdministrationStatus.MISSED,
    };

    if (membershipId) {
      whereClause.nurseMembershipId = membershipId;
    }

    return await this.medicationRepository.find({
      where: whereClause,
      relations: ['patient', 'nurseMembership', 'nurseMembership.identity'],
      order: { heurePrescrite: 'ASC' },
      take: 10,
    });
  }

  private async getRecentAbnormalObservations(): Promise<NurseObservation[]> {
    const oneHourAgo = new Date();
    oneHourAgo.setHours(oneHourAgo.getHours() - 1);

    return await this.observationRepository.find({
      where: {
        isAbnormal: true,
        severity: ObservationSeverity.SEVERE,
        dateTime: Between(oneHourAgo, new Date()),
      },
      relations: ['patient', 'nurseMembership', 'nurseMembership.identity'],
      order: { dateTime: 'DESC' },
      take: 5,
    });
  }

  private async getUrgentActions(membershipId?: string): Promise<NurseAction[]> {
    const whereClause: any = {
      priority: NurseActionPriority.URGENT,
      statut: NurseActionStatus.PENDING,
    };

    if (membershipId) {
      whereClause.staffMembershipId = membershipId;
    }

    return await this.actionRepository.find({
      where: whereClause,
      relations: ['patient', 'staffMembership', 'staffMembership.identity'],
      order: { dateTime: 'ASC' },
      take: 5,
    });
  }

  private async getFollowUpsDue(): Promise<NurseAction[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    return await this.actionRepository.find({
      where: {
        needsFollowUp: true,
        followUpDate: Between(today, tomorrow),
        statut: NurseActionStatus.DONE,
      },
      relations: ['patient', 'staffMembership', 'staffMembership.identity'],
      order: { followUpDate: 'ASC' },
      take: 10,
    });
  }

  private createActionOverdueAlert(action: NurseAction): NotificationAlert {
    const minutesOverdue = Math.floor(
      (new Date().getTime() - action.dateTime.getTime()) / 60000,
    );

    return {
      id: `action_overdue_${action.id}`,
      type: 'ACTION_OVERDUE',
      severity: minutesOverdue > 60 ? 'HIGH' : 'MEDIUM',
      title: 'Action en retard',
      message: `Action "${action.description}" en retard de ${minutesOverdue} minutes`,
      patientId: action.patient.id,
      patientName: `${action.patient.firstName} ${action.patient.lastName}`,
      membershipId: action.staffMembershipId,
      entityId: action.id,
      entityType: 'action',
      createdAt: new Date(),
      isRead: false,
      requiresAction: true,
    };
  }

  private createMedicationMissedAlert(
    medication: NurseMedicationAdministration,
  ): NotificationAlert {
    return {
      id: `medication_missed_${medication.id}`,
      type: 'MEDICATION_MISSED',
      severity: 'HIGH',
      title: 'Médicament manqué',
      message: `Médicament "${medication.medicationName}" non administré à l'heure prévue`,
      patientId: medication.patient.id,
      patientName: `${medication.patient.firstName} ${medication.patient.lastName}`,
      membershipId: medication.nurseMembershipId,
      entityId: medication.id,
      entityType: 'medication',
      createdAt: new Date(),
      isRead: false,
      requiresAction: true,
    };
  }

  private createAbnormalObservationAlert(
    observation: NurseObservation,
  ): NotificationAlert {
    const severity =
      observation.severity === ObservationSeverity.CRITICAL
        ? 'CRITICAL'
        : 'HIGH';

    return {
      id: `observation_abnormal_${observation.id}`,
      type: 'VITAL_SIGNS_ABNORMAL',
      severity,
      title: 'Signes vitaux anormaux',
      message: `${observation.parametre}: ${observation.valeur} ${observation.unite || ''} (${observation.severity})`,
      patientId: observation.patient.id,
      patientName: `${observation.patient.firstName} ${observation.patient.lastName}`,
      membershipId: observation.nurseMembershipId,
      entityId: observation.id,
      entityType: 'observation',
      createdAt: new Date(),
      isRead: false,
      requiresAction: severity === 'CRITICAL',
    };
  }

  private createUrgentActionAlert(action: NurseAction): NotificationAlert {
    return {
      id: `action_urgent_${action.id}`,
      type: 'URGENT_ACTION',
      severity: 'HIGH',
      title: 'Action urgente',
      message: `Action urgente à effectuer: ${action.description}`,
      patientId: action.patient.id,
      patientName: `${action.patient.firstName} ${action.patient.lastName}`,
      membershipId: action.staffMembershipId,
      entityId: action.id,
      entityType: 'action',
      createdAt: new Date(),
      isRead: false,
      requiresAction: true,
    };
  }

  private createFollowUpAlert(action: NurseAction): NotificationAlert {
    return {
      id: `followup_due_${action.id}`,
      type: 'FOLLOW_UP_DUE',
      severity: 'MEDIUM',
      title: 'Suivi dû',
      message: `Suivi nécessaire pour l'action: ${action.description}`,
      patientId: action.patient.id,
      patientName: `${action.patient.firstName} ${action.patient.lastName}`,
      membershipId: action.staffMembershipId,
      entityId: action.id,
      entityType: 'action',
      createdAt: new Date(),
      isRead: false,
      requiresAction: true,
    };
  }

  private calculateWorkloadScore(stats: Partial<DashboardStats>): number {
    // Algorithme de calcul du score de charge de travail
    let score = 0;

    // Base: nombre total d'actions
    score += (stats.totalActions || 0) * 2;

    // Pénalités pour les retards et urgences
    score += (stats.overdueActions || 0) * 10;
    score += (stats.urgentActions || 0) * 8;
    score += (stats.abnormalObservations || 0) * 5;

    // Normaliser sur 100
    return Math.min(100, Math.round(score));
  }

}
