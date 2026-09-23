// 📁 src/schedule/schedule.events.ts
// Événements du module Schedule pour les notifications asynchrones
// UN SEUL SYSTÈME : PeriodicSchedule

import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { PeriodicSchedule } from './periodic/entities/periodic-schedule.entity';
import { PeriodicDailyAssignment } from './periodic/entities/periodic-daily-assignment.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

// Types d'événements (adaptés pour PeriodicSchedule)
export interface ScheduleCreatedEvent {
  scheduleId: number;
  departmentId: number;
  startDate: string;
  endDate: string;
  type: string;
}

export interface ScheduleConfirmedEvent {
  scheduleId: number;
}

export interface ScheduleActivatedEvent {
  scheduleId: number;
}

export interface ScheduleCancelledEvent {
  scheduleId: number;
}

export interface StaffAssignedEvent {
  scheduleId: number;
  dailyAssignmentId: number;
  staffMembershipId: string;
  scheduleRole?: string;
  category?: string; // PERMANENT ou GARDIEN
  shiftType?: string;
}

/**
 * Listener pour les événements du module Schedule
 * Permet de gérer les notifications de manière asynchrone
 * UN SEUL SYSTÈME : PeriodicSchedule
 */
@Injectable()
export class ScheduleEventListener {
  constructor(
    @InjectRepository(PeriodicSchedule)
    private readonly scheduleRepository: Repository<PeriodicSchedule>,

    @InjectRepository(PeriodicDailyAssignment)
    private readonly dailyAssignmentRepository: Repository<PeriodicDailyAssignment>,

    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,

    // TODO: Injecter NotificationService quand disponible
    // private readonly notificationService: NotificationService,
  ) {}

  /**
   * Événement déclenché lors de la création d'un programme
   */
  @OnEvent('schedule.created')
  async handleScheduleCreated(event: ScheduleCreatedEvent) {
    Logger.log(`[Schedule] Programme créé: ${event.scheduleId} du ${event.startDate} au ${event.endDate}`);
    
    const schedule = await this.scheduleRepository.findOne({
      where: { id: event.scheduleId },
      relations: ['department', 'createdByMembership', 'createdByMembership.identity'],
    });

    if (!schedule) return;

    // TODO: Notifier les admins locaux du département
    // this.notificationService.notifyAdmins(...);
  }

  /**
   * Événement déclenché lors de la confirmation d'un programme
   * → Notifier tous les staffs assignés (via dailyAssignments)
   */
  @OnEvent('schedule.confirmed')
  async handleScheduleConfirmed(event: ScheduleConfirmedEvent) {
    Logger.log(`[Schedule] Programme confirmé: ${event.scheduleId}`);

    const schedule = await this.scheduleRepository.findOne({
      where: { id: event.scheduleId },
      relations: [
        'department',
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

    if (!schedule) return;

    // Collecter tous les memberships uniques assignés dans le programme (via créneaux et blocs)
    const assignedMembershipIds = new Set<string>();

    for (const dailyAssignment of schedule.dailyAssignments || []) {
      // Staffs des créneaux (PERMANENCE/GARDE)
      for (const slot of dailyAssignment.slots || []) {
        if (slot.supervisorMembershipId) assignedMembershipIds.add(slot.supervisorMembershipId);
        for (const staffAssignment of slot.staffAssignments || []) {
          if (staffAssignment.staffMembershipId) assignedMembershipIds.add(staffAssignment.staffMembershipId);
        }
      }

      // Staffs des blocs opératoires
      for (const bloc of dailyAssignment.blocAssignments || []) {
        if (bloc.supervisorMembershipId) assignedMembershipIds.add(bloc.supervisorMembershipId);
        for (const staffAssignment of bloc.staffAssignments || []) {
          if (staffAssignment.staffMembershipId) assignedMembershipIds.add(staffAssignment.staffMembershipId);
        }
      }
    }

    const membershipIds = Array.from(assignedMembershipIds);
    if (membershipIds.length === 0) return;

    // Charger les emails via Identity
    const memberships = await this.membershipRepository.find({
      where: { id: In(membershipIds) },
      relations: ['identity'],
    });

    for (const m of memberships) {
      const email = m.identity?.email;
      if (!email) continue;
      // TODO: Utiliser NotificationService
      Logger.log(
        `[Schedule] Notification envoyée à ${email}: ` +
        `Assignation au programme ${schedule.type} du ${schedule.startDate} au ${schedule.endDate}`,
      );
    }
  }

  /**
   * Événement déclenché lors de l'activation d'un programme
   * → Le programme devient référence officielle
   */
  @OnEvent('schedule.activated')
  async handleScheduleActivated(event: ScheduleActivatedEvent) {
    Logger.log(`[Schedule] Programme activé: ${event.scheduleId}`);
    
    const schedule = await this.scheduleRepository.findOne({
      where: { id: event.scheduleId },
      relations: ['department'],
    });

    if (!schedule) return;

    // TODO: Envoyer un rappel aux staffs assignés
    // Le programme est maintenant ACTIF = référence officielle
    // this.notificationService.sendActivationReminder(...);
  }

  /**
   * Événement déclenché lors de l'annulation d'un programme
   * → Notifier tous les staffs concernés
   */
  @OnEvent('schedule.cancelled')
  async handleScheduleCancelled(event: ScheduleCancelledEvent) {
    Logger.log(`[Schedule] Programme annulé: ${event.scheduleId}`);

    const schedule = await this.scheduleRepository.findOne({
      where: { id: event.scheduleId },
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

    if (!schedule) return;

    // Collecter tous les memberships uniques assignés (via créneaux et blocs)
    const assignedMembershipIds = new Set<string>();

    for (const dailyAssignment of schedule.dailyAssignments || []) {
      // Staffs des créneaux (PERMANENCE/GARDE)
      for (const slot of dailyAssignment.slots || []) {
        if (slot.supervisorMembershipId) assignedMembershipIds.add(slot.supervisorMembershipId);
        for (const staffAssignment of slot.staffAssignments || []) {
          if (staffAssignment.staffMembershipId) assignedMembershipIds.add(staffAssignment.staffMembershipId);
        }
      }

      // Staffs des blocs opératoires
      for (const bloc of dailyAssignment.blocAssignments || []) {
        if (bloc.supervisorMembershipId) assignedMembershipIds.add(bloc.supervisorMembershipId);
        for (const staffAssignment of bloc.staffAssignments || []) {
          if (staffAssignment.staffMembershipId) assignedMembershipIds.add(staffAssignment.staffMembershipId);
        }
      }
    }

    const membershipIds = Array.from(assignedMembershipIds);
    if (membershipIds.length === 0) return;

    const memberships = await this.membershipRepository.find({
      where: { id: In(membershipIds) },
      relations: ['identity'],
    });

    for (const m of memberships) {
      const email = m.identity?.email;
      if (!email) continue;
      Logger.log(`[Schedule] Notification d'annulation envoyée à ${email}`);
    }
  }

  /**
   * Événement déclenché lors de l'assignation d'un staff
   */
  @OnEvent('staff.assigned')
  async handleStaffAssigned(event: StaffAssignedEvent) {
    Logger.log(`[Schedule] Staff (membership) assigné: ${event.staffMembershipId} au programme ${event.scheduleId}`);

    const membership = await this.membershipRepository.findOne({
      where: { id: event.staffMembershipId },
      relations: ['identity'],
    });
    const email = membership?.identity?.email;
    if (!email) return;

    // TODO: Utiliser NotificationService
    // this.notificationService.notifyStaffAssignment(staff, event);
  }
}
