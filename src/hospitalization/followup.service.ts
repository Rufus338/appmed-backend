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
import { normalizeExamResultats } from '../examens/utils/normalize-resultats';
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
import { ClinicalDiagnosisService } from '../clinical-diagnosis/clinical-diagnosis.service';
import { DiagnosisInputDto } from '../clinical-diagnosis/dto/diagnosis-input.dto';
import {
  DiagnosisCertainty,
  DiagnosisClinicalStatus,
  DiagnosisEncounterType,
  DiagnosisRole,
  DiagnosisSourceType,
} from '../clinical-diagnosis/enums/clinical-diagnosis.enums';
import { ClinicalCriticalityLevel } from '../clinical-context/enums/clinical-context.enums';
import { FeatureFlagService } from '../common/services/feature-flag.service';
import { EntityManager } from 'typeorm';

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
    @Optional()
    private readonly clinicalDiagnosisService?: ClinicalDiagnosisService,
    @Optional()
    private readonly featureFlags?: FeatureFlagService,
  ) {}

  /**
   * 🧠 Normalisation des diagnostics SOAP du suivi (optionnel, non bloquant).
   * Derrière `CLINICAL_DIAGNOSIS_ENABLED` (off par défaut).
   */
  private async syncFollowUpDiagnoses(params: {
    tenantId: number;
    followUp: HospitalizationFollowUp;
    membershipId: string;
    manager?: EntityManager;
  }): Promise<void> {
    if (!this.featureFlags?.isEnabled('CLINICAL_DIAGNOSIS_ENABLED')) {
      return;
    }
    if (!this.clinicalDiagnosisService) {
      return;
    }

    const hospitalization = params.followUp.hospitalization;
    const diagnostics = params.followUp.soap?.appreciation?.diagnostics ?? [];
    if (!hospitalization || diagnostics.length === 0) {
      return;
    }

    const evolution = params.followUp.soap?.appreciation?.evolution;
    const defaultCertainty =
      evolution && evolution !== 'STATIONNAIRE'
        ? DiagnosisCertainty.CONFIRMED
        : DiagnosisCertainty.SUSPECTED;

    const diagnoses: DiagnosisInputDto[] = diagnostics
      .filter((d) => d && typeof d.libelle === 'string' && d.libelle.trim())
      .map((d) => ({
        label: d.libelle,
        dictionaryId: (d as any).dictionaryId,
        cim10Code: (d as any).cim10Code,
        role: this.mapDiagnosisRole(d.type),
        certainty: (d as any).certainty ?? defaultCertainty,
        clinicalStatus:
          (d as any).clinicalStatus ?? DiagnosisClinicalStatus.ACTIVE,
        criticality: (d as any).criticality ?? ClinicalCriticalityLevel.UNKNOWN,
      }));

    if (diagnoses.length === 0) {
      return;
    }

    try {
      await this.clinicalDiagnosisService.replaceForEncounter({
        tenantId: params.tenantId,
        patientId: hospitalization.patient?.id ?? (hospitalization as any).patientId,
        encounterType: DiagnosisEncounterType.HOSPITALIZATION_FOLLOWUP,
        encounterId: params.followUp.id,
        hospitalizationId: hospitalization.id,
        departmentId: hospitalization.department?.id ?? null,
        practitionerMembershipId: params.membershipId,
        diagnosedAt: params.followUp.dateTime ?? params.followUp.createdAt,
        sourceType: DiagnosisSourceType.FORM_TEXT,
        diagnoses,
        manager: params.manager,
      });
    } catch (error) {
      this.logger.error(
        `Échec de la normalisation diagnostique (suivi #${params.followUp.id}) : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private mapDiagnosisRole(
    type: 'PRINCIPAL' | 'ASSOCIE' | 'COMPLICATION' | undefined,
  ): DiagnosisRole {
    switch (type) {
      case 'ASSOCIE':
        return DiagnosisRole.ASSOCIE;
      case 'COMPLICATION':
        return DiagnosisRole.COMPLICATION;
      default:
        return DiagnosisRole.PRINCIPAL;
    }
  }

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

    // Vérifier si le membership est autorisé (clinique/admin/super-admin)
    const isSuperAdmin =
      typeof (membership as any).hasRole === 'function' &&
      (membership as any).hasRole(StaffRole.SUPER_ADMIN);

    if (
      !membership.hasMedicalRoles() &&
      !membership.hasNursingRoles() &&
      !membership.hasAdminRoles() &&
      !isSuperAdmin
    ) {
      throw new ForbiddenException(
        'Seuls les médecins, infirmiers, administrateurs et super administrateurs peuvent ajouter des suivis',
      );
    }

    // Créer le suivi (v6.0 — SOAP)
    const followUpData: any = {
      hospitalization,
      staffMembership: { id: membership.id } as StaffMembership,
      staffMembershipId: membership.id,
      createdByMembershipId: membership.id,
      dateTime: createFollowUpDto.dateTime || new Date(),
      notes: createFollowUpDto.notes,
      alertDoctor: createFollowUpDto.alertDoctor || false,
    };

    // Priorité au SOAP structuré
    if (createFollowUpDto.soap) {
      followUpData.soap = createFollowUpDto.soap;
    }

    // v6.0: Si notes absent, dériver un résumé depuis le SOAP (rétrocompat affichage)
    if (!followUpData.notes && followUpData.soap) {
      const s = followUpData.soap;
      const parts: string[] = [];
      if (s.subjectif?.plaintePrincipale) parts.push(`Plainte: ${s.subjectif.plaintePrincipale}`);
      if (s.subjectif?.motifActuel) parts.push(`Motif: ${s.subjectif.motifActuel}`);
      if (s.objectif?.etatGeneral) parts.push(`État général: ${s.objectif.etatGeneral}`);
      if (s.appreciation?.commentaireClinique) parts.push(`Commentaire: ${s.appreciation.commentaireClinique}`);
      if (s.appreciation?.evolution) parts.push(`Évolution: ${s.appreciation.evolution}`);
      followUpData.notes = parts.length > 0 ? parts.join(' | ') : 'Suivi SOAP';
    }

    // Rétrocompatibilité: si signes vitaux legacy fournis, les injecter dans soap.objectif
    if (createFollowUpDto.soap && createFollowUpDto.alertReason !== undefined)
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
        const _saved = (await tx
          .getRepository(HospitalizationFollowUp)
          .save(followUp)) as unknown as HospitalizationFollowUp;

        await this.syncFollowUpDiagnoses({
          tenantId: userId,
          followUp: _saved,
          membershipId: membership.id,
          manager: tx,
        });

        return _saved;
      },
      { bypassLimit: isOwner },
    );

    this.logger.log(
      `Suivi ${savedFollowUp.id} créé pour l'hospitalisation ${hospitalization.id}`,
    );

    // ✅ v6.0: Transition automatique ADMITTED → IN_TREATMENT au premier suivi
    if (hospitalization.status === HospitalizationStatus.ADMITTED) {
      hospitalization.status = HospitalizationStatus.IN_TREATMENT;
      await this.hospitalizationRepository.save(hospitalization);
      this.logger.log(
        `Statut hospitalisation #${hospitalization.id} auto-transitionné: ADMITTED → IN_TREATMENT`,
      );
    }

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

    const followUps = await this.followUpRepository.find({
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

    // ✅ Exposer les résultats d'examen dans la source (suivi d'hospitalisation)
    for (const followUp of followUps) {
      if (Array.isArray(followUp.examens) && followUp.examens.length > 0) {
        followUp.examens = followUp.examens.map((examen) =>
          normalizeExamResultats(examen),
        );
      }
    }

    return followUps;
  }

  /**
   * ✅ Variante légère pour le contexte clinique : uniquement les N suivis les
   * plus récents + le compte total. Aucune jointure (les colonnes `soap` et
   * `analyseIA` sont portées par l'entité), là où `findAllByHospitalization`
   * chargeait tous les suivis avec examens/ordonnances pour n'en garder que 3.
   */
  async findRecentByHospitalization(
    hospitalizationId: number,
    limit: number,
    membership?: StaffMembership,
    userId?: number,
  ): Promise<{ items: HospitalizationFollowUp[]; total: number }> {
    const hospitalization = await this.hospitalizationRepository.findOne({
      where: userId
        ? { id: hospitalizationId, user: { id: userId } as any }
        : { id: hospitalizationId },
      relations: ['department'],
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

    const [items, total] = await this.followUpRepository.findAndCount({
      where: { hospitalization: { id: hospitalizationId } },
      order: { dateTime: 'DESC' },
      take: Math.max(1, limit),
    });

    return { items, total };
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

    // ✅ Exposer les résultats d'examen dans la source (suivi d'hospitalisation)
    if (Array.isArray(followUp.examens) && followUp.examens.length > 0) {
      followUp.examens = followUp.examens.map((examen) =>
        normalizeExamResultats(examen),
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

    await this.syncFollowUpDiagnoses({
      tenantId: userId,
      followUp,
      membershipId: membership.id,
    });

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
