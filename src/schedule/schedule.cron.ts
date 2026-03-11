// 📁 src/schedule/schedule.cron.ts
// Tâches planifiées pour le module Schedule
// UN SEUL SYSTÈME : PeriodicSchedule

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { PeriodicSchedule } from './periodic/entities/periodic-schedule.entity';
import { ScheduleStatus } from './entities/schedule-enums.entity';

@Injectable()
export class ScheduleCronService {
  private readonly logger = new Logger(ScheduleCronService.name);

  constructor(
    @InjectRepository(PeriodicSchedule)
    private readonly scheduleRepository: Repository<PeriodicSchedule>,
  ) {}

  /**
   * Archive automatiquement les programmes terminés
   * Exécuté tous les jours à 00:30
   * Marque les programmes ACTIFS ou COMPLETED dont la date de fin est passée comme ARCHIVED
   */
  @Cron('30 0 * * *') // 00:30 chaque jour
  async autoArchiveFinishedSchedules() {
    this.logger.log('Démarrage de l\'archivage automatique des programmes...');

    try {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(23, 59, 59, 59);

      // Récupérer tous les programmes ACTIFS ou COMPLETED dont la date de fin est passée
      const finishedSchedules = await this.scheduleRepository.find({
        where: [
          {
            status: ScheduleStatus.ACTIVE,
            endDate: LessThan(yesterday),
          },
          {
            status: ScheduleStatus.COMPLETED,
            endDate: LessThan(yesterday),
          },
        ],
      });

      let count = 0;
      for (const schedule of finishedSchedules) {
        schedule.status = ScheduleStatus.ARCHIVED;
        await this.scheduleRepository.save(schedule);
        count++;
      }

      this.logger.log(`${count} programme(s) archivé(s) automatiquement`);
    } catch (error) {
      this.logger.error(
        'Erreur lors de l\'archivage automatique des programmes',
        error,
      );
    }
  }

  /**
   * Envoie des rappels pour les programmes du jour
   * Exécuté tous les jours à 06:00
   * Utilise getTodaySchedule() pour récupérer les programmes actifs
   */
  @Cron('0 6 * * *') // 06:00 chaque jour
  async sendDailyReminders() {
    this.logger.log('Envoi des rappels du jour...');

    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Récupérer tous les programmes ACTIFS qui couvrent aujourd'hui
      const activeSchedules = await this.scheduleRepository.find({
        where: {
          status: ScheduleStatus.ACTIVE,
          startDate: LessThanOrEqual(today),
          endDate: MoreThanOrEqual(today),
        },
        relations: [
          'dailyAssignments',
          'dailyAssignments.slots',
          'dailyAssignments.slots.supervisorMembership',
          'dailyAssignments.slots.supervisorMembership.identity',
          'dailyAssignments.slots.staffAssignments',
          'dailyAssignments.slots.staffAssignments.staffMembership',
          'dailyAssignments.slots.staffAssignments.staffMembership.identity',
          'dailyAssignments.blocAssignments',
          'dailyAssignments.blocAssignments.supervisorMembership',
          'dailyAssignments.blocAssignments.supervisorMembership.identity',
          'dailyAssignments.blocAssignments.staffAssignments',
          'dailyAssignments.blocAssignments.staffAssignments.staffMembership',
          'dailyAssignments.blocAssignments.staffAssignments.staffMembership.identity',
        ],
      });

      // Pour chaque programme, récupérer les dailyAssignments d'aujourd'hui
      for (const schedule of activeSchedules) {
        const todayAssignment = schedule.dailyAssignments?.find(
          (assignment) => {
            const assignmentDate = new Date(assignment.date);
            assignmentDate.setHours(0, 0, 0, 0);
            return assignmentDate.getTime() === today.getTime();
          }
        );

        if (todayAssignment) {
          // Notifier les superviseurs et collaborateurs des créneaux (PERMANENCE/GARDE)
          for (const slot of todayAssignment.slots || []) {
            if (slot.supervisorMembership) {
              const supervisorName =
                slot.supervisorMembership.identity?.fullName ||
                slot.supervisorMembership.identity?.email ||
                slot.supervisorMembership.id;
              this.logger.log(
                `[Rappel] Superviseur créneau ${slot.code}: ${supervisorName}`,
              );
            }
            for (const staffAssignment of slot.staffAssignments || []) {
              if (staffAssignment.staffMembership) {
                const staffName =
                  staffAssignment.staffMembership.identity?.fullName ||
                  staffAssignment.staffMembership.identity?.email ||
                  staffAssignment.staffMembership.id;
                this.logger.log(
                  `[Rappel] Collaborateur créneau ${slot.code}: ${staffName}`
                );
              }
            }
          }

          // Notifier les superviseurs et collaborateurs des blocs opératoires
          for (const bloc of todayAssignment.blocAssignments || []) {
            if (bloc.supervisorMembership) {
              const supervisorName =
                bloc.supervisorMembership.identity?.fullName ||
                bloc.supervisorMembership.identity?.email ||
                bloc.supervisorMembership.id;
              this.logger.log(
                `[Rappel] Superviseur ${bloc.blocNumber}: ${supervisorName}`
              );
            }
            for (const staffAssignment of bloc.staffAssignments || []) {
              if (staffAssignment.staffMembership) {
                const staffName =
                  staffAssignment.staffMembership.identity?.fullName ||
                  staffAssignment.staffMembership.identity?.email ||
                  staffAssignment.staffMembership.id;
                this.logger.log(
                  `[Rappel] Collaborateur ${bloc.blocNumber}: ${staffName}`
                );
              }
            }
          }
        }
      }

      this.logger.log('Rappels du jour envoyés');
    } catch (error) {
      this.logger.error('Erreur lors de l\'envoi des rappels', error);
    }
  }
}
