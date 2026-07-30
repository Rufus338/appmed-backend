import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, Not, IsNull } from 'typeorm';
import { BaseService } from '../common/services/base.service';
import {
  NurseAction,
  NurseActionStatus,
  NurseActionType,
  NurseActionPriority,
  ContexteActe,
} from './nurse-action.entity';
import { CreateNurseActionDto } from './dto/create-nurse-action.dto';
import { UpdateNurseActionDto } from './dto/update-nurse-action.dto';
import { GetNurseActionsDto } from './dto/get-nurse-actions.dto';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class NurseActionService extends BaseService<NurseAction> {
  constructor(
    @InjectRepository(NurseAction)
    private readonly nurseActionRepository: Repository<NurseAction>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super(
      nurseActionRepository,
      new Logger(NurseActionService.name),
      'NurseAction',
    );
  }

  async createAction(
    createDto: CreateNurseActionDto,
    membership: StaffMembership,
  ): Promise<NurseAction> {
    // Validation des données
    this.validateDateTime(createDto.dateTime);

    // Vérifier que le patient existe
    const patient = await this.patientRepository.findOne({
      where: {
        id: createDto.patientId,
        user: { publicId: membership.structureId },
      },
      relations: ['user'],
    });
    if (!patient) {
      throw new NotFoundException(
        `Patient avec l'ID ${createDto.patientId} non trouvé`,
      );
    }

    // ✅ Sécurité: les guards du controller filtrent déjà les rôles.
    // On garde une validation défensive côté service.
    if (!this.canCreateAction(membership)) {
      throw new ForbiddenException(
        'Rôle insuffisant pour créer des actions infirmières',
      );
    }

    // ✅ v5.8.0 : Validation du contexte
    const contexte = createDto.contexte ?? ContexteActe.LIBRE;
    if (contexte === ContexteActe.CONSULTATION && !createDto.consultationId) {
      throw new BadRequestException(
        'consultationId est requis quand le contexte est CONSULTATION',
      );
    }
    if (contexte === ContexteActe.HOSPITALISATION && !createDto.hospitalizationId) {
      throw new BadRequestException(
        'hospitalizationId est requis quand le contexte est HOSPITALISATION',
      );
    }

    // Utiliser la priorité fournie dans le DTO, ou la déterminer automatiquement
    const priority = createDto.priority ?? this.determinePriority(createDto);
    
    // Utiliser isUrgent du DTO si fourni explicitement, sinon le déterminer automatiquement basé sur la priorité
    // isUrgent doit être true SEULEMENT si la priorité est URGENT
    const isUrgent = createDto.isUrgent !== undefined 
      ? createDto.isUrgent 
      : (priority === NurseActionPriority.URGENT);
    
    // Utiliser needsFollowUp du DTO si fourni, sinon false par défaut
    const needsFollowUp = createDto.needsFollowUp ?? false;

    const nurseAction = this.nurseActionRepository.create({
      ...createDto,
      patient,
      staffMembershipId: membership.id,
      priority,
      dateTime: new Date(createDto.dateTime),
      isUrgent,
      needsFollowUp,
    });

    const savedAction = await this.nurseActionRepository.save(nurseAction);

    // Log de performance pour les actions urgentes
    if (isUrgent || priority === NurseActionPriority.URGENT) {
      this.logger.warn(
        `Action urgente créée: ${savedAction.id} pour patient ${patient.id} (priorité: ${priority}, isUrgent: ${isUrgent})`,
      );
    }

    // Evenement de facturation
    try {
      this.eventEmitter.emit('acte-infirmier.facturable', {
        acteId: savedAction.id,
        patientId: savedAction.patientId || createDto.patientId,
        typeActe: savedAction.typeAction,
        userId: patient.user?.id || 0,
        membershipId: membership.id,
        contexte: savedAction.contexte || createDto.contexte,
        consultationId: savedAction.consultationId || createDto.consultationId,
        hospitalizationId: savedAction.hospitalizationId || createDto.hospitalizationId,
      });
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation acte infirmier: ${eventErr.message}`);
    }

    return savedAction;
  }

  async createBatch(
    createDtos: CreateNurseActionDto[],
    membership: StaffMembership,
  ): Promise<NurseAction[]> {
    if (createDtos.length > 50) {
      throw new BadRequestException(
        'Maximum 50 actions peuvent être créées en lot',
      );
    }

    if (!this.canCreateAction(membership)) {
      throw new ForbiddenException(
        'Rôle insuffisant pour créer des actions infirmières',
      );
    }

    // Récupérer tous les patients en une seule requête
    const patientIds = [...new Set(createDtos.map((dto) => dto.patientId))];
    const patients = await this.patientRepository.find({
      where: {
        id: In(patientIds),
        user: { publicId: membership.structureId },
      },
      relations: ['user'],
    });
    const patientMap = new Map(patients.map((p) => [p.id, p]));

    const actions = createDtos.map((dto) => {
      const patient = patientMap.get(dto.patientId);
      if (!patient) {
        throw new NotFoundException(
          `Patient avec l'ID ${dto.patientId} non trouvé`,
        );
      }

      const priority = this.determinePriority(dto);
      return this.nurseActionRepository.create({
        ...dto,
        patient,
        staffMembershipId: membership.id,
        priority,
        dateTime: new Date(dto.dateTime),
        isUrgent: priority === NurseActionPriority.URGENT,
      });
    });

    const savedActions = await this.nurseActionRepository.save(actions);

    // ✅ Événements de facturation automatique pour chaque acte du batch
    for (const savedAction of savedActions) {
      try {
        const batchPatient = patientMap.get(savedAction.patientId);
        const batchUserId = batchPatient?.user?.id || 0;
        this.eventEmitter.emit('acte-infirmier.facturable', {
          acteId: savedAction.id,
          patientId: savedAction.patientId,
          typeActe: savedAction.typeAction,
          userId: batchUserId,
          membershipId: membership.id,
          contexte: savedAction.contexte,
          consultationId: savedAction.consultationId,
          hospitalizationId: savedAction.hospitalizationId,
        });
      } catch (eventErr: any) {
        this.logger.error(`Erreur emission evenement facturation batch acte #${savedAction.id}: ${eventErr.message}`);
      }
    }

    return savedActions;
  }

  async findAllPaginated(dto: GetNurseActionsDto, membership: StaffMembership) {
    this.logger.log(`🔍 [NurseActionService] findAllPaginated appelé avec: ${JSON.stringify(dto)}`);
    const qb = this.nurseActionRepository
      .createQueryBuilder('action')
      .leftJoinAndSelect('action.patient', 'patient')
      .leftJoin('patient.user', 'structureUser')
      .leftJoinAndSelect('action.staffMembership', 'staffMembership')
      .leftJoinAndSelect('staffMembership.identity', 'identity');

    qb.andWhere('structureUser.publicId = :structureId', {
      structureId: membership.structureId,
    });

    // Filtres optimisés
    if (dto.patientId) {
      qb.andWhere('action.patient_id = :patientId', {
        patientId: dto.patientId,
      });
    }
    if (dto.staffMembershipId) {
      qb.andWhere('action.staff_membership_id = :staffMembershipId', {
        staffMembershipId: dto.staffMembershipId,
      });
    }
    if (dto.typeAction) {
      qb.andWhere('action.typeAction = :typeAction', {
        typeAction: dto.typeAction,
      });
    }
    if (dto.statut) {
      qb.andWhere('action.statut = :statut', { statut: dto.statut });
    }
    if (dto.priority) {
      qb.andWhere('action.priority = :priority', { priority: dto.priority });
    }
    if (dto.isUrgent !== undefined) {
      qb.andWhere('action.isUrgent = :isUrgent', { isUrgent: dto.isUrgent });
    }
    if (dto.dateDebut && dto.dateFin) {
      qb.andWhere('action.dateTime BETWEEN :dateDebut AND :dateFin', {
        dateDebut: new Date(dto.dateDebut),
        dateFin: new Date(dto.dateFin),
      });
    }

    // Tri optimisé
    qb.orderBy('action.priority', 'DESC')
      .addOrderBy('action.dateTime', 'ASC')
      .addOrderBy('action.createdAt', 'DESC');

    // Pagination
    const page = dto.page || 1;
    const limit = Math.min(dto.limit || 1000, 10000); // Augmenter la limite max à 10000
    qb.skip((page - 1) * limit).take(limit);

    const [data, total] = await qb.getManyAndCount();

    this.logger.log(`✅ [NurseActionService] ${data.length} actions trouvées sur ${total} total (page ${page}, limit ${limit})`);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number, membership: StaffMembership): Promise<NurseAction> {
    const action = await this.nurseActionRepository.findOne({
      where: {
        id,
        patient: { user: { publicId: membership.structureId } },
      },
      relations: [
        'patient',
        'patient.user',
        'staffMembership',
        'staffMembership.identity',
      ],
    });
    if (!action) {
      throw new NotFoundException(
        `Action infirmière avec l'ID ${id} non trouvée`,
      );
    }
    return action;
  }

  async updateAction(
    id: number,
    updateDto: UpdateNurseActionDto,
    membership: StaffMembership,
  ): Promise<NurseAction> {
    const action = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut modifier cette action
    if (
      action.staffMembershipId !== membership.id &&
      !this.canManageAnyAction(membership)
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que vos propres actions',
      );
    }

    // Validation des données si changement de date
    if (updateDto.dateTime) {
      this.validateDateTime(updateDto.dateTime);
    }

    // Si on change de patient, vérifier qu'il existe
    if (updateDto.patientId && updateDto.patientId !== action.patient.id) {
      const patient = await this.patientRepository.findOne({
        where: {
          id: updateDto.patientId,
          user: { publicId: membership.structureId },
        },
      });
      if (!patient) {
        throw new NotFoundException(
          `Patient avec l'ID ${updateDto.patientId} non trouvé`,
        );
      }
      action.patient = patient;
    }

    // Mettre à jour la priorité automatiquement seulement si elle n'est pas fournie explicitement
    if ((updateDto.typeAction || updateDto.dateTime) && !updateDto.priority) {
      updateDto.priority = this.determinePriority(updateDto as any);
    }
    
    // Mettre à jour isUrgent seulement si la priorité est fournie et qu'elle est URGENT
    // ou si isUrgent est fourni explicitement dans le DTO
    if (updateDto.priority !== undefined) {
      // Si la priorité est fournie, mettre isUrgent en cohérence
      if (updateDto.isUrgent === undefined) {
        updateDto.isUrgent = (updateDto.priority === NurseActionPriority.URGENT);
      }
    }

    // Tracer les modifications
    action.staffMembershipIdModified = membership.id;

    // Mettre à jour les autres champs
    Object.assign(action, {
      ...updateDto,
      dateTime: updateDto.dateTime
        ? new Date(updateDto.dateTime)
        : action.dateTime,
      heureDebut: updateDto.heureDebut
        ? new Date(updateDto.heureDebut)
        : action.heureDebut,
      heureFin: updateDto.heureFin
        ? new Date(updateDto.heureFin)
        : action.heureFin,
      followUpDate: updateDto.followUpDate
        ? new Date(updateDto.followUpDate)
        : action.followUpDate,
    });

    return await this.nurseActionRepository.save(action);
  }

  async updateStatus(
    id: number,
    status: NurseActionStatus,
    membership: StaffMembership,
  ): Promise<NurseAction> {
    const action = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut modifier cette action
    if (
      action.staffMembershipId !== membership.id &&
      !this.canManageAnyAction(membership)
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que vos propres actions',
      );
    }

    // Automatiquement mettre les heures de début/fin selon le statut
    const now = new Date();
    if (status === NurseActionStatus.IN_PROGRESS && !action.heureDebut) {
      action.heureDebut = now;
    } else if (status === NurseActionStatus.DONE && !action.heureFin) {
      action.heureFin = now;
      // Si pas d'heure de début, on la définit maintenant (action complétée sans avoir été démarrée)
      if (!action.heureDebut) {
        action.heureDebut = now;
      }
      // Calculer la durée automatiquement
      const durationMinutes = Math.round(
        (now.getTime() - action.heureDebut.getTime()) / 60000,
      );
      // La contrainte DB exige que dureeMinutes soit NULL ou > 0
      // Si la durée est <= 0, on la met à 1 minute minimum
      if (durationMinutes > 0) {
        action.dureeMinutes = durationMinutes;
      } else {
        // Si la durée est 0 ou négative (cas rare), on met 1 minute minimum
        action.dureeMinutes = 1;
      }
    }

    action.statut = status;
    action.staffMembershipIdModified = membership.id;

    return await this.nurseActionRepository.save(action);
  }

  async removeAction(id: number, membership: StaffMembership): Promise<void> {
    const action = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut supprimer cette action
    if (
      action.staffMembershipId !== membership.id &&
      !this.canManageAnyAction(membership)
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez supprimer que vos propres actions',
      );
    }

    await this.nurseActionRepository.remove(action);
  }

  async findByPatientAndDate(
    patientId: number,
    date: string,
    membership: StaffMembership,
  ): Promise<NurseAction[]> {
    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);

    return await this.nurseActionRepository.find({
      where: {
        patient: {
          id: patientId,
          user: { publicId: membership.structureId },
        },
        dateTime: Between(startDate, endDate),
      },
      relations: [
        'staffMembership',
        'staffMembership.identity',
        'patient',
        'patient.user',
      ],
      order: { priority: 'DESC', dateTime: 'ASC' },
    });
  }

  async findUrgentActions(staffMembershipId?: string): Promise<NurseAction[]> {
    const whereClause: any = {
      statut: In([NurseActionStatus.PENDING, NurseActionStatus.IN_PROGRESS]),
      isUrgent: true,
    };

    if (staffMembershipId) {
      whereClause.staffMembershipId = staffMembershipId;
    }

    return await this.nurseActionRepository.find({
      where: whereClause,
      relations: ['patient', 'staffMembership', 'staffMembership.identity'],
      order: { dateTime: 'ASC' },
      take: 20, // Limiter pour la performance
    });
  }

  async findActionsNeedingFollowUp(): Promise<NurseAction[]> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return await this.nurseActionRepository.find({
      where: {
        needsFollowUp: true,
        followUpDate: Between(
          today,
          new Date(today.getTime() + 24 * 60 * 60 * 1000),
        ),
        statut: NurseActionStatus.DONE,
      },
      relations: ['patient', 'staffMembership', 'staffMembership.identity'],
      order: { followUpDate: 'ASC' },
    });
  }

  async getActionStatistics(
    patientId?: number,
    startDate?: string,
    endDate?: string,
  ) {
    const qb = this.nurseActionRepository.createQueryBuilder('action');

    if (patientId) {
      qb.andWhere('action.patient_id = :patientId', { patientId });
    }

    if (startDate && endDate) {
      qb.andWhere('action.dateTime BETWEEN :startDate AND :endDate', {
        startDate: new Date(startDate),
        endDate: new Date(endDate),
      });
    }

    const [total, completed, pending, urgent, incidents] = await Promise.all([
      qb.getCount(),
      qb
        .clone()
        .andWhere('action.statut = :status', { status: NurseActionStatus.DONE })
        .getCount(),
      qb
        .clone()
        .andWhere('action.statut = :status', {
          status: NurseActionStatus.PENDING,
        })
        .getCount(),
      qb.clone().andWhere('action.isUrgent = true').getCount(),
      qb
        .clone()
        .andWhere('action.statut = :status', {
          status: NurseActionStatus.INCIDENT,
        })
        .getCount(),
    ]);

    return {
      total,
      completed,
      pending,
      urgent,
      incidents,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
      urgentRate: total > 0 ? Math.round((urgent / total) * 100) : 0,
    };
  }

  private validateDateTime(dateTime: string): void {
    const date = new Date(dateTime);
    const now = new Date();
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    if (date < oneYearAgo) {
      throw new BadRequestException(
        'La date ne peut pas être antérieure à un an',
      );
    }

    // Permettre la planification jusqu'à 6 mois dans le futur
    const sixMonthsLater = new Date();
    sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

    if (date > sixMonthsLater) {
      throw new BadRequestException(
        'La date ne peut pas être supérieure à 6 mois dans le futur',
      );
    }
  }

  private determinePriority(
    dto: Partial<CreateNurseActionDto>,
  ): NurseActionPriority {
    // Si une priorité est déjà fournie dans le DTO, l'utiliser
    if ((dto as any).priority) {
      return (dto as any).priority;
    }

    // Logique de détermination automatique de la priorité
    if (
      dto.typeAction === NurseActionType.MEDICATION_ADMIN ||
      dto.typeAction === NurseActionType.CATHETER_DEVICE
    ) {
      return NurseActionPriority.HIGH;
    }

    if (
      dto.typeAction === NurseActionType.VITAL_SIGNS &&
      dto.description?.toLowerCase().includes('urgence')
    ) {
      return NurseActionPriority.URGENT;
    }

    // Vérifier si c'est dans les prochaines heures
    if (dto.dateTime) {
      const actionDate = new Date(dto.dateTime);
      const now = new Date();
      const diffHours =
        (actionDate.getTime() - now.getTime()) / (1000 * 60 * 60);

      if (diffHours <= 1) {
        return NurseActionPriority.HIGH;
      } else if (diffHours <= 24) {
        return NurseActionPriority.NORMAL;
      }
    }

    // Par défaut, retourner NORMAL (pas URGENT)
    return NurseActionPriority.NORMAL;
  }

  private canCreateAction(membership: StaffMembership): boolean {
    const roles = Array.isArray(membership.roles) ? membership.roles : [];
    const allowed = new Set<string>([
      StaffRole.SUPER_ADMIN,
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.MEDECIN_SUPERVISEUR,
      StaffRole.MEDECIN_SIMPLE,
      StaffRole.INFIRMIER_CHEF,
      StaffRole.INFIRMIER_SUPERVISEUR,
      StaffRole.INFIRMIER_SIMPLE,
      StaffRole.AIDE_SOIGNANT,
    ]);
    return roles.some((r) => allowed.has(r.role));
  }

  private canManageAnyAction(membership: StaffMembership): boolean {
    const roles = Array.isArray(membership.roles) ? membership.roles : [];
    const allowed = new Set<string>([
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.MEDECIN_SUPERVISEUR,
    ]);
    return roles.some((r) => allowed.has(r.role));
  }
}
