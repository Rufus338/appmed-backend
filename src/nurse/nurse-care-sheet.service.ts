import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { NurseActionService } from './nurse-action.service';
import { NurseMedicationAdministrationService } from './nurse-medication-administration.service';
import { NurseObservationService } from './nurse-observation.service';
import { NurseCareSheetResponseDto } from './dto/nurse-care-sheet.dto';
import { NurseActionStatus } from './nurse-action.entity';
import { MedicationAdministrationStatus } from './nurse-medication-administration.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Injectable()
export class NurseCareSheetService {
  constructor(
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    private readonly nurseActionService: NurseActionService,
    private readonly medicationAdminService: NurseMedicationAdministrationService,
    private readonly observationService: NurseObservationService,
  ) {}

  async generateCareSheet(
    patientId: number,
    date: string,
    membership: StaffMembership,
  ): Promise<NurseCareSheetResponseDto> {
    // Vérifier que le patient existe
    const patient = await this.patientRepository.findOne({
      where: {
        id: patientId,
        user: { publicId: membership.structureId },
      },
    });
    if (!patient) {
      throw new NotFoundException(`Patient avec l'ID ${patientId} non trouvé`);
    }

    // Récupérer toutes les données pour la date donnée
    const [actions, medicationAdministrations, observations] =
      await Promise.all([
        this.nurseActionService.findByPatientAndDate(patientId, date, membership),
        this.medicationAdminService.findByPatientAndDate(
          patientId,
          date,
          membership,
        ),
        this.observationService.findByPatientAndDate(
          patientId,
          date,
          membership,
        ),
      ]);

    // Calculer les statistiques
    const totalActions = actions.length;
    const completedActions = actions.filter(
      (action) => action.statut === NurseActionStatus.DONE,
    ).length;
    const pendingActions = actions.filter(
      (action) => action.statut === NurseActionStatus.PENDING,
    ).length;

    const totalMedications = medicationAdministrations.length;
    const administeredMedications = medicationAdministrations.filter(
      (med) => med.statut === MedicationAdministrationStatus.ADMINISTERED,
    ).length;
    const missedMedications = medicationAdministrations.filter(
      (med) => med.statut === MedicationAdministrationStatus.MISSED,
    ).length;

    return {
      patientId,
      patientName: `${patient.firstName} ${patient.lastName}`,
      date,
      actions: actions as any,
      medicationAdministrations: medicationAdministrations as any,
      observations: observations as any,
      totalActions,
      completedActions,
      pendingActions,
      totalMedications,
      administeredMedications,
      missedMedications,
    };
  }

  async getCareSheetSummary(
    patientId: number,
    startDate: string,
    endDate: string,
    membership: StaffMembership,
  ) {
    // Vérifier que le patient existe
    const patient = await this.patientRepository.findOne({
      where: {
        id: patientId,
        user: { publicId: membership.structureId },
      },
    });
    if (!patient) {
      throw new NotFoundException(`Patient avec l'ID ${patientId} non trouvé`);
    }

    const dateRange = this.generateDateRange(startDate, endDate);
    const summaries: any[] = [];

    for (const date of dateRange) {
      const careSheet = await this.generateCareSheet(
        patientId,
        date,
        membership,
      );
      summaries.push({
        date,
        totalActions: careSheet.totalActions,
        completedActions: careSheet.completedActions,
        pendingActions: careSheet.pendingActions,
        totalMedications: careSheet.totalMedications,
        administeredMedications: careSheet.administeredMedications,
        missedMedications: careSheet.missedMedications,
      });
    }

    return {
      patientId,
      patientName: `${patient.firstName} ${patient.lastName}`,
      period: { startDate, endDate },
      dailySummaries: summaries,
    };
  }

  private generateDateRange(startDate: string, endDate: string): string[] {
    const dates: string[] = [];
    const start = new Date(startDate);
    const end = new Date(endDate);

    for (let dt = new Date(start); dt <= end; dt.setDate(dt.getDate() + 1)) {
      const dateStr = dt.toISOString().split('T')[0];
      if (dateStr) {
        dates.push(dateStr);
      }
    }

    return dates;
  }
}
