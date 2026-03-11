// 📁 src/schedule/periodic/services/schedule-validation.service.ts
// Service de validation des règles métier CHU strictes
// Conflits, supervision, charge humaine

import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { PeriodicDailyAssignment } from '../entities/periodic-daily-assignment.entity';
import { ScheduleSlot, ScheduleSlotCode } from '../entities/schedule-slot.entity';
import { BlocAssignment, BlocNumber } from '../entities/bloc-assignment.entity';
import { SlotStaffAssignment } from '../entities/slot-staff-assignment.entity';
import { BlocStaffAssignment } from '../entities/bloc-staff-assignment.entity';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

@Injectable()
export class ScheduleValidationService {
  constructor(
    @InjectRepository(PeriodicDailyAssignment)
    private readonly dailyAssignmentRepository: Repository<PeriodicDailyAssignment>,
    @InjectRepository(ScheduleSlot)
    private readonly scheduleSlotRepository: Repository<ScheduleSlot>,
    @InjectRepository(BlocAssignment)
    private readonly blocAssignmentRepository: Repository<BlocAssignment>,
  ) {}

  /**
   * Valider les conflits pour un jour donné
   * ⚠️ RÈGLES STRICTES CHU
   */
  async validateDayConflicts(
    dailyAssignmentId: number,
    date: Date,
  ): Promise<ValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Récupérer toutes les assignations du jour
    const dailyAssignment = await this.dailyAssignmentRepository.findOne({
      where: { id: dailyAssignmentId },
      relations: [
        'slots',
        'slots.supervisorMembership',
        'slots.staffAssignments',
        'slots.staffAssignments.staffMembership',
        'blocAssignments',
        'blocAssignments.supervisorMembership',
        'blocAssignments.staffAssignments',
        'blocAssignments.staffAssignments.staffMembership',
      ],
    });

    if (!dailyAssignment) {
      return { isValid: false, errors: ['Assignation du jour non trouvée'], warnings: [] };
    }

    // Collecter tous les staffs assignés avec leurs créneaux
    const staffSlots = new Map<string, Set<ScheduleSlotCode>>(); // membershipId → Set<slotCodes>
    const staffBlocs = new Map<string, Set<number>>(); // membershipId → Set<blocIds>
    const supervisors = new Set<string>(); // membershipIds des superviseurs

    // Analyser les créneaux
    for (const slot of dailyAssignment.slots || []) {
      // Superviseur
      if (slot.supervisorMembershipId) {
        supervisors.add(slot.supervisorMembershipId);
        if (!staffSlots.has(slot.supervisorMembershipId)) {
          staffSlots.set(slot.supervisorMembershipId, new Set());
        }
        staffSlots.get(slot.supervisorMembershipId)!.add(slot.code);
      }

      // Collaborateurs
      for (const assignment of slot.staffAssignments || []) {
        if (assignment.staffMembershipId) {
          if (!staffSlots.has(assignment.staffMembershipId)) {
            staffSlots.set(assignment.staffMembershipId, new Set());
          }
          staffSlots.get(assignment.staffMembershipId)!.add(slot.code);
        }
      }
    }

    // Analyser les blocs
    for (const bloc of dailyAssignment.blocAssignments || []) {
      // Superviseur
      if (bloc.supervisorMembershipId) {
        supervisors.add(bloc.supervisorMembershipId);
        if (!staffBlocs.has(bloc.supervisorMembershipId)) {
          staffBlocs.set(bloc.supervisorMembershipId, new Set());
        }
        staffBlocs.get(bloc.supervisorMembershipId)!.add(bloc.id);
      }

      // Collaborateurs
      for (const assignment of bloc.staffAssignments || []) {
        if (assignment.staffMembershipId) {
          if (!staffBlocs.has(assignment.staffMembershipId)) {
            staffBlocs.set(assignment.staffMembershipId, new Set());
          }
          staffBlocs.get(assignment.staffMembershipId)!.add(bloc.id);
        }
      }
    }

    // ========================================
    // VALIDATION DES CONFLITS STRICTS
    // ========================================

    // ❌ Conflit AB + A/B/C
    for (const [staffId, slotCodes] of staffSlots.entries()) {
      if (slotCodes.has(ScheduleSlotCode.AB)) {
        if (slotCodes.has(ScheduleSlotCode.A) || slotCodes.has(ScheduleSlotCode.B) || slotCodes.has(ScheduleSlotCode.C)) {
          errors.push(`Staff ${staffId} ne peut pas être en AB (Journée) ET en A/B/C le même jour`);
        }
      }
    }

    // ❌ Conflit C + A/B
    for (const [staffId, slotCodes] of staffSlots.entries()) {
      if (slotCodes.has(ScheduleSlotCode.C)) {
        if (slotCodes.has(ScheduleSlotCode.A) || slotCodes.has(ScheduleSlotCode.B)) {
          errors.push(`Staff ${staffId} ne peut pas être en C (Garde) ET en A/B le même jour`);
        }
      }
    }

    // ❌ Conflit 2 créneaux différents (A et B, A et C, B et C)
    for (const [staffId, slotCodes] of staffSlots.entries()) {
      const codesArray = Array.from(slotCodes);
      if (codesArray.length > 1 && !slotCodes.has(ScheduleSlotCode.AB)) {
        // Si le staff a plusieurs créneaux et ce n'est pas AB, c'est un conflit
        if (slotCodes.has(ScheduleSlotCode.A) && slotCodes.has(ScheduleSlotCode.B)) {
          errors.push(`Staff ${staffId} ne peut pas être en A ET en B le même jour`);
        }
        if (slotCodes.has(ScheduleSlotCode.A) && slotCodes.has(ScheduleSlotCode.C)) {
          errors.push(`Staff ${staffId} ne peut pas être en A ET en C le même jour`);
        }
        if (slotCodes.has(ScheduleSlotCode.B) && slotCodes.has(ScheduleSlotCode.C)) {
          errors.push(`Staff ${staffId} ne peut pas être en B ET en C le même jour`);
        }
      }
    }

    // ❌ Conflit Bloc opératoire : un staff ne peut être que dans UN bloc
    for (const [staffId, blocIds] of staffBlocs.entries()) {
      if (blocIds.size > 1) {
        errors.push(`Staff ${staffId} ne peut être assigné qu'à UN seul bloc opératoire par jour`);
      }
    }

    // ❌ Superviseur ne peut superviser qu'un seul bloc
    const supervisorBlocCount = new Map<string, number>();
    for (const bloc of dailyAssignment.blocAssignments || []) {
      if (bloc.supervisorMembershipId) {
        supervisorBlocCount.set(
          bloc.supervisorMembershipId,
          (supervisorBlocCount.get(bloc.supervisorMembershipId) || 0) + 1,
        );
      }
    }
    for (const [supervisorId, count] of supervisorBlocCount.entries()) {
      if (count > 1) {
        errors.push(`Superviseur ${supervisorId} ne peut superviser qu'UN seul bloc opératoire par jour`);
      }
    }

    // ❌ Superviseur ne peut pas être collaborateur ailleurs le même jour
    for (const supervisorId of supervisors) {
      // Vérifier si le superviseur est aussi collaborateur dans un autre créneau/bloc
      for (const slot of dailyAssignment.slots || []) {
        if (slot.supervisorMembershipId !== supervisorId) {
          // Ce slot a un autre superviseur, vérifier si notre superviseur est collaborateur
          for (const assignment of slot.staffAssignments || []) {
            if (assignment.staffMembershipId === supervisorId) {
              errors.push(`Superviseur ${supervisorId} ne peut pas être collaborateur dans un autre créneau le même jour`);
            }
          }
        }
      }

      for (const bloc of dailyAssignment.blocAssignments || []) {
        if (bloc.supervisorMembershipId !== supervisorId) {
          // Ce bloc a un autre superviseur, vérifier si notre superviseur est collaborateur
          for (const assignment of bloc.staffAssignments || []) {
            if (assignment.staffMembershipId === supervisorId) {
              errors.push(`Superviseur ${supervisorId} ne peut pas être collaborateur dans un autre bloc le même jour`);
            }
          }
        }
      }
    }

    // ========================================
    // WARNINGS (Charge humaine)
    // ========================================

    // ⚠️ Gardes consécutives (vérifier avec le jour précédent)
    const previousDay = new Date(date);
    previousDay.setDate(previousDay.getDate() - 1);

    const previousAssignment = await this.dailyAssignmentRepository.findOne({
      where: {
        periodicScheduleId: dailyAssignment.periodicScheduleId,
        date: previousDay,
      },
      relations: ['slots', 'slots.supervisorMembership', 'slots.staffAssignments', 'slots.staffAssignments.staffMembership'],
    });

    if (previousAssignment) {
      const previousDayStaffsWithC = new Set<string>();
      for (const slot of previousAssignment.slots || []) {
        if (slot.code === ScheduleSlotCode.C) {
          if (slot.supervisorMembershipId) previousDayStaffsWithC.add(slot.supervisorMembershipId);
          for (const assignment of slot.staffAssignments || []) {
            if (assignment.staffMembershipId) previousDayStaffsWithC.add(assignment.staffMembershipId);
          }
        }
      }

      const todayStaffsWithC = new Set<string>();
      for (const slot of dailyAssignment.slots || []) {
        if (slot.code === ScheduleSlotCode.C) {
          if (slot.supervisorMembershipId) todayStaffsWithC.add(slot.supervisorMembershipId);
          for (const assignment of slot.staffAssignments || []) {
            if (assignment.staffMembershipId) todayStaffsWithC.add(assignment.staffMembershipId);
          }
        }
      }

      // Détecter les gardes consécutives
      for (const staffId of previousDayStaffsWithC) {
        if (todayStaffsWithC.has(staffId)) {
          warnings.push(`Staff ${staffId} a une garde (C) consécutive - attention à la charge de travail`);
        }
      }
    }

    // ⚠️ Garde → Matin direct (C hier, A aujourd'hui)
    if (previousAssignment) {
      const previousDayStaffsWithC = new Set<string>();
      for (const slot of previousAssignment.slots || []) {
        if (slot.code === ScheduleSlotCode.C) {
          if (slot.supervisorMembershipId) previousDayStaffsWithC.add(slot.supervisorMembershipId);
          for (const assignment of slot.staffAssignments || []) {
            if (assignment.staffMembershipId) previousDayStaffsWithC.add(assignment.staffMembershipId);
          }
        }
      }

      const todayStaffsWithA = new Set<string>();
      for (const slot of dailyAssignment.slots || []) {
        if (slot.code === ScheduleSlotCode.A) {
          if (slot.supervisorMembershipId) todayStaffsWithA.add(slot.supervisorMembershipId);
          for (const assignment of slot.staffAssignments || []) {
            if (assignment.staffMembershipId) todayStaffsWithA.add(assignment.staffMembershipId);
          }
        }
      }

      for (const staffId of previousDayStaffsWithC) {
        if (todayStaffsWithA.has(staffId)) {
          warnings.push(`Staff ${staffId} passe de garde (C) à matin (A) - attention au repos`);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Valider avant d'ajouter un créneau
   */
  async validateSlotBeforeAdd(
    dailyAssignmentId: number,
    slotCode: ScheduleSlotCode,
    supervisorMembershipId: string,
    collaboratorMembershipIds: string[],
  ): Promise<ValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Récupérer le jour
    const dailyAssignment = await this.dailyAssignmentRepository.findOne({
      where: { id: dailyAssignmentId },
      relations: [
        'slots',
        'slots.supervisorMembership',
        'slots.staffAssignments',
        'slots.staffAssignments.staffMembership',
      ],
    });

    if (!dailyAssignment) {
      return { isValid: false, errors: ['Assignation du jour non trouvée'], warnings: [] };
    }

    // Vérifier si le code de créneau existe déjà
    const existingSlot = dailyAssignment.slots?.find((s) => s.code === slotCode);
    if (existingSlot) {
      errors.push(`Le créneau ${slotCode} existe déjà pour ce jour`);
    }

    // Vérifier les conflits avec les créneaux existants
    const allStaffIds = [supervisorMembershipId, ...collaboratorMembershipIds];
    for (const staffId of allStaffIds) {
      for (const existingSlot of dailyAssignment.slots || []) {
        const existingStaffIds = [
          existingSlot.supervisorMembershipId,
          ...(existingSlot.staffAssignments?.map((a) => a.staffMembershipId).filter(Boolean) || []),
        ];

        if (existingStaffIds.includes(staffId)) {
          // Vérifier les conflits selon les règles
          if (slotCode === ScheduleSlotCode.AB && existingSlot.code !== ScheduleSlotCode.AB) {
            errors.push(`Staff ${staffId} ne peut pas être en AB (Journée) ET en ${existingSlot.code} le même jour`);
          }
          if (slotCode !== ScheduleSlotCode.AB && existingSlot.code === ScheduleSlotCode.AB) {
            errors.push(`Staff ${staffId} ne peut pas être en ${slotCode} ET en AB (Journée) le même jour`);
          }
          if (slotCode === ScheduleSlotCode.C && (existingSlot.code === ScheduleSlotCode.A || existingSlot.code === ScheduleSlotCode.B)) {
            errors.push(`Staff ${staffId} ne peut pas être en C (Garde) ET en ${existingSlot.code} le même jour`);
          }
          if ((slotCode === ScheduleSlotCode.A || slotCode === ScheduleSlotCode.B) && existingSlot.code === ScheduleSlotCode.C) {
            errors.push(`Staff ${staffId} ne peut pas être en ${slotCode} ET en C (Garde) le même jour`);
          }
          if (slotCode !== ScheduleSlotCode.AB && existingSlot.code !== ScheduleSlotCode.AB && slotCode !== existingSlot.code) {
            errors.push(`Staff ${staffId} ne peut pas être en ${slotCode} ET en ${existingSlot.code} le même jour`);
          }
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Valider avant d'ajouter un bloc
   */
  async validateBlocBeforeAdd(
    dailyAssignmentId: number,
    blocNumber: BlocNumber,
    supervisorMembershipId: string,
    collaboratorMembershipIds: string[],
  ): Promise<ValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Récupérer le jour
    const dailyAssignment = await this.dailyAssignmentRepository.findOne({
      where: { id: dailyAssignmentId },
      relations: [
        'blocAssignments',
        'blocAssignments.supervisorMembership',
        'blocAssignments.staffAssignments',
        'blocAssignments.staffAssignments.staffMembership',
      ],
    });

    if (!dailyAssignment) {
      return { isValid: false, errors: ['Assignation du jour non trouvée'], warnings: [] };
    }

    // Vérifier si le bloc existe déjà
    const existingBloc = dailyAssignment.blocAssignments?.find((b) => b.blocNumber === blocNumber);
    if (existingBloc) {
      errors.push(`Le bloc ${blocNumber} existe déjà pour ce jour`);
    }

    // Vérifier si le superviseur supervise déjà un autre bloc
    for (const existingBloc of dailyAssignment.blocAssignments || []) {
      if (existingBloc.supervisorMembershipId === supervisorMembershipId) {
        errors.push(`Superviseur ${supervisorMembershipId} supervise déjà le bloc ${existingBloc.blocNumber}`);
      }
    }

    // Vérifier si un collaborateur est déjà dans un autre bloc
    for (const collaboratorId of collaboratorMembershipIds) {
      for (const existingBloc of dailyAssignment.blocAssignments || []) {
        const existingCollaboratorIds =
          existingBloc.staffAssignments?.map((a) => a.staffMembershipId).filter(Boolean) || [];
        if (existingCollaboratorIds.includes(collaboratorId)) {
          errors.push(`Staff ${collaboratorId} est déjà assigné au bloc ${existingBloc.blocNumber}`);
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }
}

