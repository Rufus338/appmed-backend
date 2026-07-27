import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  HospitalizationFollowUp,
  FollowUpType,
} from './hospitalization-followup.entity';
import {
  Hospitalization,
  HospitalizationStatus,
} from './hospitalization.entity';
import { CreateFollowUpDto } from './dto/create-followup.dto';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { User } from '../user/user.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HospitalizationGateway } from './hospitalization.gateway';
import { AuditService } from '../audit/audit.service';
import { assertDepartmentAccess } from '../staff/utils/department-access.util';
import { QuotaService } from '../quota/services/quota.service';
import { QuotaModuleType } from '../quota/quota.types';
import { ClinicalContextShadowWriteService } from '../clinical-context/services/clinical-context-shadow-write.service';

@Injectable()
export class HospitalizationFollowUpService {
  private readonly logger = new Logger(HospitalizationFollowUpService.name);

  constructor(
    @InjectRepository(HospitalizationFollowUp)
    private followUpRepository: Repository<HospitalizationFollowUp>,
    @InjectRepository(Hospitalization)
    private hospitalizationRepository: Repository<Hospitalization>,
    @InjectRepository(StaffMembership)
    private membershipRepository: Repository<StaffMembership>,
    private eventEmitter: EventEmitter2,
    private auditService: AuditService,
    private readonly gateway: HospitalizationGateway,
    private readonly quotaService: QuotaService,
    @Optional()
    @Inject(forwardRef(() => ClinicalContextShadowWriteService))
    private readonly clinicalContextShadowWriteService?: ClinicalContextShadowWriteService,
  ) {}

  async create(
    createFollowUpDto: CreateFollowUpDto,
    membership: StaffMembership,
    userId: number,
  ): Promise<HospitalizationFollowUp> {
    await this.quotaService.checkQuota(userId, QuotaModuleType.FOLLOWUPS);

    // Vérifier si l'hospitalisation existe
    const hospitalization = await this.hospitalizationRepository.findOne({
      where: {
        id: createFollowUpDto.hospitalizationId,
        user: { id: userId } as any,
      },
      relations: [
        'patient',
        'patient.user',
        'responsibleDoctorMembership',
        'department',
        'user',
      ],
    });

    if (!hospitalization) {
      throw new NotFoundException(
        `Hospitalisation avec l'ID ${createFollowUpDto.hospitalizationId} non trouvée`,
      );
    }

    assertDepartmentAccess(
      membership,
      hospitalization.department?.id,
      `l'hospitalisation ${createFollowUpDto.hospitalizationId}`,
    );

    // Vérifier si l'hospitalisation est active (pas sortie ni transférée)
    if (
      hospitalization.status === HospitalizationStatus.DISCHARGED ||
      hospitalization.status === HospitalizationStatus.TRANSFERRED
    ) {
      throw new BadRequestException(
        "Impossible d'ajouter un suivi: hospitalisation clôturée (sortie/transferée)",
      );
    }

    // Vérifier si le membership est autorisé (médecin ou infirmier)
    if (
      !membership.hasMedicalRoles() &&
      !membership.hasNursingRoles() &&
      !membership.hasAdminRoles()
    ) {
      throw new ForbiddenException(
        'Seuls les médecins, infirmiers et administrateurs peuvent ajouter des suivis',
      );
    }

    // Créer le suivi
    const followUpData: any = {
      hospitalization,
      staffMembership: { id: membership.id } as StaffMembership,
      staffMembershipId: membership.id,
      // ✅ SÉCURITÉ CRÉATEUR-ONLY: Enregistrer le créateur
      createdByMembershipId: membership.id,
      dateTime: createFollowUpDto.dateTime || new Date(),
      type: createFollowUpDto.type || FollowUpType.ROUTINE,
      notes: createFollowUpDto.notes,
      alertDoctor: createFollowUpDto.alertDoctor || false,
    };

    // Ajouter les propriétés optionnelles seulement si elles existent
    if (createFollowUpDto.temperature !== undefined)
      followUpData.temperature = createFollowUpDto.temperature;
    if (createFollowUpDto.bloodPressure !== undefined)
      followUpData.bloodPressure = createFollowUpDto.bloodPressure;
    if (createFollowUpDto.heartRate !== undefined)
      followUpData.heartRate = createFollowUpDto.heartRate;
    if (createFollowUpDto.respiratoryRate !== undefined)
      followUpData.respiratoryRate = createFollowUpDto.respiratoryRate;
    if (createFollowUpDto.oxygenSaturation !== undefined)
      followUpData.oxygenSaturation = createFollowUpDto.oxygenSaturation;
    if (createFollowUpDto.glucoseLevel !== undefined)
      followUpData.glucoseLevel = createFollowUpDto.glucoseLevel;
    if (createFollowUpDto.painLevel !== undefined)
      followUpData.painLevel = createFollowUpDto.painLevel;
    if (createFollowUpDto.medicationAdministered !== undefined)
      followUpData.medicationAdministered =
        createFollowUpDto.medicationAdministered;
    if (createFollowUpDto.medicationNotes !== undefined)
      followUpData.medicationNotes = createFollowUpDto.medicationNotes;
    if (createFollowUpDto.careProvided !== undefined)
      followUpData.careProvided = createFollowUpDto.careProvided;
    if (createFollowUpDto.careNotes !== undefined)
      followUpData.careNotes = createFollowUpDto.careNotes;
    if (createFollowUpDto.patientState !== undefined)
      followUpData.patientState = createFollowUpDto.patientState;
    if (createFollowUpDto.alertReason !== undefined)
      followUpData.alertReason = createFollowUpDto.alertReason;

    // Ajouter l'analyse IA
    if (createFollowUpDto.analyseIA !== undefined)
      followUpData.analyseIA = createFollowUpDto.analyseIA;

    const isOwner = !!(membership as any).isOwner;

    const savedFollowUp = await this.quotaService.executeWithQuota(
      userId,
      QuotaModuleType.FOLLOWUPS,
      async (tx) => {
        const followUp = tx
          .getRepository(HospitalizationFollowUp)
          .create(followUpData);
        const _saved = await tx
          .getRepository(HospitalizationFollowUp)
          .save(followUp);
        return _saved as unknown as HospitalizationFollowUp;
      },
      { bypassLimit: isOwner },
    );

    this.logger.log(
      `Suivi ${savedFollowUp.id} créé pour l'hospitalisation ${hospitalization.id}`,
    );

    // ✅ Événement de facturation automatique du suivi d'hospitalisation
    try {
      this.eventEmitter.emit('hospitalisation.suivi.facturable', {
        followupId: savedFollowUp.id,
        hospitalizationId: hospitalization.id,
        patientId: hospitalization.patient?.id,
        typeSuivi: savedFollowUp.type,
        userId,
        membershipId: membership.id,
        dateSuivi: savedFollowUp.dateTime || new Date(),
      });
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation suivi #${savedFollowUp.id}: ${eventErr.message}`);
    }

    // Si l'option "alertDoctor" est activée, notifier le médecin responsable
    if (savedFollowUp.alertDoctor) {
      this.eventEmitter.emit('hospitalization.alert', {
        followUpId: savedFollowUp.id,
        hospitalizationId: hospitalization.id,
        patientId: hospitalization.patient.id,
        patientName: `${hospitalization.patient.firstName} ${hospitalization.patient.lastName}`,
        membershipId: membership.id, // ✅ Utiliser membership ID
        staffName: membership.identity?.email || 'Staff',
        doctorId: hospitalization.responsibleDoctorMembership?.id,
        alertReason:
          savedFollowUp.alertReason || 'Intervention médicale requise',
        dateTime: savedFollowUp.dateTime,
      });
    }

    try {
      this.gateway.notifyHospitalizationUpdate(hospitalization.id, {
        action: 'followup',
        id: savedFollowUp.id,
      });
    } catch {}

    // Enregistrer l'action dans l'audit
    await this.auditService.log({
      action: 'HOSPITALIZATION_FOLLOWUP_CREATED',
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      metadata: {
        followUpId: savedFollowUp.id,
        hospitalizationId: hospitalization.id,
        patientId: hospitalization.patient.id,
        type: savedFollowUp.type,
      },
    });

    this.clinicalContextShadowWriteService?.scheduleHospitalizationFollowUpShadowWrite(
      {
        followUp: savedFollowUp as HospitalizationFollowUp,
        hospitalization,
      },
    );

    return savedFollowUp;
  }

  async findAllByHospitalization(
    hospitalizationId: number,
    membership?: StaffMembership,
    userId?: number,
  ): Promise<HospitalizationFollowUp[]> {
    const hospitalization = await this.hospitalizationRepository.findOne({
      where: userId
        ? { id: hospitalizationId, user: { id: userId } as any }
        : { id: hospitalizationId },
      relations: ['department', 'user'],
    });

    if (!hospitalization) {
      throw new NotFoundException(
        `Hospitalisation avec l'ID ${hospitalizationId} non trouvée`,
      );
    }

    if (membership) {
      assertDepartmentAccess(
        membership,
        hospitalization.department?.id,
        `l'hospitalisation ${hospitalizationId}`,
      );
    }

    return this.followUpRepository.find({
      where: { hospitalization: { id: hospitalizationId } },
      relations: [
        'staffMembership',
        'staffMembership.identity',
        'hospitalization',
        'examens',
        'ordonnances',
      ],
      order: { dateTime: 'DESC' },
    });
  }

  async findOne(
    id: number,
    membership?: StaffMembership,
    userId?: number,
  ): Promise<HospitalizationFollowUp> {
    const followUp = await this.followUpRepository.findOne({
      where: { id },
      relations: [
        'hospitalization',
        'hospitalization.user',
        'hospitalization.department',
        'staffMembership',
        'staffMembership.identity',
        'hospitalization.patient',
        'hospitalization.patient.user',
        'examens',
        'ordonnances',
      ],
    });

    if (!followUp) {
      throw new NotFoundException(`Suivi avec l'ID ${id} non trouvé`);
    }

    if (userId && followUp.hospitalization?.user?.id !== userId) {
      throw new NotFoundException(`Suivi avec l'ID ${id} non trouvé`);
    }

    if (membership) {
      assertDepartmentAccess(
        membership,
        followUp.hospitalization?.department?.id,
        `le suivi ${id}`,
      );
    }

    return followUp;
  }

  async update(
    id: number,
    updateData: Partial<CreateFollowUpDto>,
    membership: StaffMembership,
    userId: number,
  ): Promise<HospitalizationFollowUp> {
    const followUp = await this.findOne(id, membership, userId);
    const oldValue = JSON.stringify(followUp);

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier que seul le créateur peut modifier
    const isCreator =
      followUp.createdByMembershipId === membership.id ||
      followUp.staffMembershipId === membership.id;
    const isMedecin = membership.hasMedicalRoles();
    const isAdmin = membership.hasAdminRoles();

    if (!isCreator && !isMedecin && !isAdmin) {
      throw new ForbiddenException(
        'Seul le membership ayant créé ce suivi peut le modifier.',
      );
    }

    // Bloquer la modification si l'hospitalisation est sortie ou transférée
    if (
      followUp.hospitalization?.status === HospitalizationStatus.DISCHARGED ||
      followUp.hospitalization?.status === HospitalizationStatus.TRANSFERRED
    ) {
      throw new ForbiddenException(
        'Hospitalisation clôturée (sortie/transferée) - modification de suivi interdite',
      );
    }

    // Mettre à jour les propriétés
    Object.assign(followUp, updateData);

    await this.followUpRepository.save(followUp);
    this.logger.log(`Suivi ${id} mis à jour`);

    // Si l'option "alertDoctor" est activée, notifier le médecin responsable
    if (followUp.alertDoctor) {
      this.eventEmitter.emit('hospitalization.alert', {
        followUpId: followUp.id,
        hospitalizationId: followUp.hospitalization.id,
        patientId: followUp.hospitalization.patient.id,
        patientName: `${followUp.hospitalization.patient.firstName} ${followUp.hospitalization.patient.lastName}`,
        membershipId: membership.id, // ✅ Utiliser membership ID
        staffName: membership.identity?.email || 'Staff',
        doctorId: followUp.hospitalization.responsibleDoctorMembership?.id,
        alertReason:
          followUp.alertReason || 'Intervention médicale requise (mise à jour)',
        dateTime: followUp.dateTime,
      });
    }

    try {
      this.gateway.notifyHospitalizationUpdate(followUp.hospitalization.id, {
        action: 'followup_update',
        id: followUp.id,
      });
    } catch {}

    // Enregistrer l'action dans l'audit
    await this.auditService.log({
      action: 'HOSPITALIZATION_FOLLOWUP_UPDATED',
      membershipId: membership.id,
      userId: userId,
      metadata: {
        followUpId: followUp.id,
        hospitalizationId: followUp.hospitalization.id,
        patientId: followUp.hospitalization.patient.id,
        type: followUp.type,
      },
    });

    this.clinicalContextShadowWriteService?.scheduleHospitalizationFollowUpShadowWrite(
      {
        followUp,
        hospitalization: followUp.hospitalization,
      },
    );

    return followUp;
  }

  async delete(
    id: number,
    membership: StaffMembership,
    userId: number,
  ): Promise<{ message: string }> {
    const followUp = await this.findOne(id, membership, userId);
    await this.followUpRepository.remove(followUp);
    try {
      this.gateway.notifyHospitalizationUpdate(followUp.hospitalization.id, {
        action: 'followup_deleted',
        id,
      });
    } catch {}
    return { message: 'Suivi supprimé avec succès' };
  }

  async getLatestVitalSigns(
    hospitalizationId: number,
  ): Promise<HospitalizationFollowUp | null> {
    const latestVitals = await this.followUpRepository.findOne({
      where: [
        {
          hospitalization: { id: hospitalizationId },
          type: FollowUpType.VITAL_SIGNS,
        },
      ],
      order: { dateTime: 'DESC' },
      relations: ['staffMembership'],
    });

    return latestVitals;
  }

  async getMedicationHistory(
    hospitalizationId: number,
  ): Promise<HospitalizationFollowUp[]> {
    return this.followUpRepository.find({
      where: {
        hospitalization: { id: hospitalizationId },
        type: FollowUpType.MEDICATION,
      },
      relations: ['staffMembership'],
      order: { dateTime: 'DESC' },
    });
  }
}
