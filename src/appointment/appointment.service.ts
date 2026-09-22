import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Between,
  LessThanOrEqual,
  MoreThanOrEqual,
  In,
} from 'typeorm';
import { RedisCacheService } from '../cache/redis-cache.service';
import {
  Appointment,
  AppointmentStatus,
  AppointmentPriority,
  AppointmentType,
} from './appointment.entity';
import { RecurringSchedule } from './recurring-schedule.entity';
import { ScheduleException, ExceptionType } from './schedule-exception.entity';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import {
  UpdateAppointmentDto,
  CancelAppointmentDto,
  RescheduleAppointmentDto,
} from './dto/update-appointment.dto';
import {
  GetAppointmentsDto,
  GetAvailableSlotsDto,
} from './dto/get-appointments.dto';
import {
  CreateRecurringScheduleDto,
  UpdateRecurringScheduleDto,
  CreateScheduleExceptionDto,
} from './dto/schedule.dto';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Department } from '../department/department.entity';
import { NotificationService } from '../notification/notification.service';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';
import {
  WaitingQueue,
  QueueStatus,
  QueuePriority,
} from '../waiting-queue/waiting-queue.entity';

interface SlotInfo {
  date: string;
  startTime: string;
  endTime: string;
  staffMembershipId: string;
  staffName?: string;
  isAvailable: boolean;
}

@Injectable()
export class AppointmentService {
  private readonly logger = new Logger(AppointmentService.name);

  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentRepo: Repository<Appointment>,
    @InjectRepository(RecurringSchedule)
    private readonly scheduleRepo: Repository<RecurringSchedule>,
    @InjectRepository(ScheduleException)
    private readonly exceptionRepo: Repository<ScheduleException>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(Department)
    private readonly departmentRepo: Repository<Department>,
    @InjectRepository(WaitingQueue)
    private readonly waitingQueueRepo: Repository<WaitingQueue>,
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService: NotificationService,
    private readonly cache: RedisCacheService,
  ) {}

  // ==================== CRUD Appointments ====================

  async create(
    dto: CreateAppointmentDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<Appointment> {
    // Vérifier que le patient existe ET appartient à la structure de l'appelant
    const patient = await this.patientRepo.findOne({
      where: { id: dto.patientId, user: { id: userId } },
      relations: ['user'],
    });
    if (!patient) {
      throw new NotFoundException(`Patient #${dto.patientId} non trouvé`);
    }

    // ✅ Vérifier que le membership existe et appartient à la structure
    const staffMembership = await this.membershipRepo.findOne({
      where: {
        id: dto.staffMembershipId,
        structureId: membership.structureId, // ✅ Isolation tenant stricte
      },
      relations: ['identity', 'roles'],
    });
    if (!staffMembership) {
      throw new NotFoundException(
        `Médecin membership avec ID "${dto.staffMembershipId}" non trouvé ou n'appartient pas à votre structure`,
      );
    }

    // ✅ Vérifier que le membership est actif
    if (!staffMembership.isCurrentlyActive()) {
      throw new BadRequestException("Le membership du médecin n'est pas actif");
    }

    // Vérifier le département si fourni
    let department: Department | null = null;
    if (dto.departmentId) {
      department = await this.departmentRepo.findOne({
        where: { id: dto.departmentId },
      });
      if (!department) {
        throw new NotFoundException(
          `Département #${dto.departmentId} non trouvé`,
        );
      }
    }

    // Calculer l'heure de fin si non fournie
    const durationMinutes = dto.durationMinutes || 30;
    const endTime =
      dto.endTime || this.calculateEndTime(dto.startTime, durationMinutes);

    // ✅ Permettre plusieurs rendez-vous au même créneau (même heure et jour)
    // La vérification de conflit est désactivée pour permettre les rendez-vous simultanés
    // Si vous souhaitez réactiver la vérification, décommentez le code ci-dessous :
    /*
    const hasConflict = await this.checkTimeConflict(
      staffMembershipId, // ✅ Utiliser UUID directement
      new Date(dto.appointmentDate),
      dto.startTime,
      endTime,
      userId,
    );
    if (hasConflict) {
      throw new BadRequestException('Ce créneau est déjà occupé');
    }
    */

    // Créer le RDV
    const appointment = this.appointmentRepo.create({
      userId,
      patientId: dto.patientId,
      staffMembershipId: dto.staffMembershipId, // ✅ Utiliser UUID directement
      departmentId: dto.departmentId,
      appointmentDate: new Date(dto.appointmentDate),
      startTime: dto.startTime,
      endTime,
      durationMinutes,
      type: dto.type || AppointmentType.FIRST_VISIT,
      priority: dto.priority || AppointmentPriority.NORMAL,
      status: AppointmentStatus.PENDING,
      reason: dto.reason,
      notes: dto.notes,
      patientNotes: dto.patientNotes,
      color: dto.color,
      createdByMembershipId: membership.id, // ✅ Utiliser membership ID
    });

    const saved = await this.appointmentRepo.save(appointment);

    // Notification au médecin
    try {
      await this.notificationService.createNotification({
        membershipId: staffMembership.id, // ✅ Utiliser membership ID
        type: NotificationType.APPOINTMENT_CREATED,
        priority: this.mapToPriority(dto.priority),
        title: 'Nouveau rendez-vous',
        message: `RDV prévu le ${this.formatDate(dto.appointmentDate)} à ${dto.startTime} avec ${patient.firstName} ${patient.lastName}`,
        data: { appointmentId: saved.id, patientId: patient.id },
        link: `/appointments/${saved.id}`,
      });
    } catch (e) {
      this.logger.error(`Erreur notification RDV: ${e}`);
    }

    this.logger.log(
      `RDV #${saved.id} créé pour patient #${patient.id} avec médecin membership ${staffMembership.id}`,
    );
    await this.invalidateUserCaches(userId);
    return this.getById(saved.id, userId);
  }

  async getAll(
    dto: GetAppointmentsDto,
    userId: number,
  ): Promise<{ items: Appointment[]; total: number; hasMore: boolean }> {
    const ck = `apts:list:${userId}:${dto.today ?? ''}:${dto.upcoming ?? ''}:${dto.startDate ?? ''}:${dto.endDate ?? ''}:${dto.status ?? ''}:${dto.staffMembershipId ?? ''}:${dto.patientId ?? ''}:${dto.cursor ?? ''}:${dto.limit ?? 50}:${dto.sort ?? ''}:${dto.includeArchived ?? false}:${dto.search ?? ''}`;
    const cachedList = await this.cache.get<{
      items: Appointment[];
      total: number;
      hasMore: boolean;
    }>(ck);
    if (cachedList) return cachedList;

    const limit = dto.limit || 50;
    const qb = this.appointmentRepo
      .createQueryBuilder('apt')
      .leftJoinAndSelect('apt.patient', 'patient')
      .leftJoinAndSelect('apt.staffMembership', 'staffMembership')
      .leftJoinAndSelect('apt.department', 'department')
      .where('apt.userId = :userId', { userId });

    // ✅ Exclure les rendez-vous archivés par défaut (sauf si explicitement demandé)
    // Les rendez-vous terminés sont automatiquement archivés et ne s'affichent plus dans le tableau principal
    if (dto.includeArchived !== true) {
      qb.andWhere('apt.isArchived = :isArchived', { isArchived: false });
    }

    // Filtres
    if (dto.patientId) {
      qb.andWhere('apt.patientId = :patientId', { patientId: dto.patientId });
    }
    if (dto.staffMembershipId) {
      qb.andWhere('apt.staffMembershipId = :staffMembershipId', {
        staffMembershipId: dto.staffMembershipId,
      });
    }
    if (dto.departmentId) {
      qb.andWhere('apt.departmentId = :departmentId', {
        departmentId: dto.departmentId,
      });
    }
    if (dto.status) {
      qb.andWhere('apt.status = :status', { status: dto.status });
    }
    if (dto.type) {
      qb.andWhere('apt.type = :type', { type: dto.type });
    }
    if (dto.priority) {
      qb.andWhere('apt.priority = :priority', { priority: dto.priority });
    }

    // Filtres date
    if (dto.today) {
      const today = new Date().toISOString().split('T')[0];
      qb.andWhere('apt.appointmentDate = :today', { today });
    } else if (dto.upcoming) {
      const today = new Date().toISOString().split('T')[0];
      qb.andWhere('apt.appointmentDate >= :today', { today });
      qb.andWhere('apt.status NOT IN (:...statuses)', {
        statuses: [
          AppointmentStatus.COMPLETED,
          AppointmentStatus.CANCELLED,
          AppointmentStatus.NO_SHOW,
        ],
      });
    } else {
      if (dto.startDate) {
        qb.andWhere('apt.appointmentDate >= :startDate', {
          startDate: dto.startDate,
        });
      }
      if (dto.endDate) {
        qb.andWhere('apt.appointmentDate <= :endDate', {
          endDate: dto.endDate,
        });
      }
    }

    // Recherche
    if (dto.search) {
      qb.andWhere(
        '(patient.firstName ILIKE :search OR patient.lastName ILIKE :search OR apt.reason ILIKE :search)',
        { search: `%${dto.search}%` },
      );
    }

    // Cursor pagination
    if (dto.cursor) {
      const [cursorDate, cursorId] = dto.cursor.split('_');
      if (cursorId && dto.sort === 'DESC') {
        qb.andWhere(
          '(apt.appointmentDate < :cursorDate OR (apt.appointmentDate = :cursorDate AND apt.id < :cursorId))',
          { cursorDate, cursorId: parseInt(cursorId) },
        );
      } else if (cursorId) {
        qb.andWhere(
          '(apt.appointmentDate > :cursorDate OR (apt.appointmentDate = :cursorDate AND apt.id > :cursorId))',
          { cursorDate, cursorId: parseInt(cursorId) },
        );
      }
    }

    // Tri et limite
    const order = dto.sort === 'DESC' ? 'DESC' : 'ASC';
    qb.orderBy('apt.appointmentDate', order)
      .addOrderBy('apt.startTime', order)
      .addOrderBy('apt.id', order)
      .take(limit + 1);

    const [items, total] = await Promise.all([qb.getMany(), qb.getCount()]);

    const hasMore = items.length > limit;
    if (hasMore) items.pop();

    const result = { items, total, hasMore };
    await this.cache.set(ck, result, { ttl: 15 });
    return result;
  }

  async getById(id: number, userId: number): Promise<Appointment> {
    const cacheKey = `apts:item:${userId}:${id}`;
    const cached = await this.cache.get<Appointment>(cacheKey);
    if (cached) return cached;

    const apt = await this.appointmentRepo.findOne({
      where: { id, userId },
      relations: ['patient', 'staffMembership', 'department', 'consultation'],
    });
    if (!apt) {
      throw new NotFoundException(`RDV #${id} non trouvé`);
    }
    await this.cache.set(cacheKey, apt, { ttl: 30 });
    return apt;
  }

  async update(
    id: number,
    dto: UpdateAppointmentDto,
    userId: number,
  ): Promise<Appointment> {
    const apt = await this.getById(id, userId);

    // ✅ Permettre plusieurs rendez-vous au même créneau (même heure et jour)
    // La vérification de conflit est désactivée pour permettre les rendez-vous simultanés
    // Si vous souhaitez réactiver la vérification lors de la modification, décommentez le code ci-dessous :
    /*
    if (dto.appointmentDate || dto.startTime || dto.endTime) {
      const newDate = dto.appointmentDate ? new Date(dto.appointmentDate) : apt.appointmentDate;
      const newStart = dto.startTime || apt.startTime;
      const newEnd = dto.endTime || apt.endTime;

      const hasConflict = await this.checkTimeConflict(
        dto.staffMembershipId || apt.staffMembershipId,
        newDate,
        newStart,
        newEnd,
        userId,
        id, // Exclure le RDV actuel
      );
      if (hasConflict) {
        throw new BadRequestException('Ce créneau est déjà occupé');
      }
    }
    */

    // ✅ SÉCURITÉ: empêcher le repointage vers un patient d'une autre structure.
    if (
      (dto as any).patientId !== undefined &&
      (dto as any).patientId !== apt.patientId
    ) {
      const ownedPatient = await this.patientRepo.findOne({
        where: { id: (dto as any).patientId, user: { id: userId } },
      });
      if (!ownedPatient) {
        throw new NotFoundException(
          `Patient #${(dto as any).patientId} non trouvé`,
        );
      }
    }

    Object.assign(apt, dto);
    await this.appointmentRepo.save(apt);
    await this.invalidateUserCaches(userId, id);
    return this.getById(id, userId);
  }

  async confirm(
    id: number,
    userId: number,
    membership: StaffMembership,
  ): Promise<Appointment> {
    const apt = await this.getById(id, userId);

    if (apt.status !== AppointmentStatus.PENDING) {
      throw new BadRequestException(
        `Impossible de confirmer un RDV avec le statut ${apt.status}`,
      );
    }

    apt.status = AppointmentStatus.CONFIRMED;
    apt.confirmedAt = new Date();
    apt.confirmedByMembershipId = membership.id; // ✅ Utiliser membership ID
    await this.appointmentRepo.save(apt);
    await this.invalidateAndRecache(userId, apt);

    // Notification
    try {
      await this.notificationService.createNotification({
        membershipId: apt.staffMembershipId, // ✅ Utiliser membership ID
        type: NotificationType.APPOINTMENT_CONFIRMED,
        priority: NotificationPriority.MEDIUM,
        title: 'RDV confirmé',
        message: `Le RDV du ${this.formatDate(apt.appointmentDate instanceof Date ? apt.appointmentDate.toISOString() : apt.appointmentDate)} à ${apt.startTime} a été confirmé`,
        data: { appointmentId: apt.id },
        link: `/appointments/${apt.id}`,
      });
    } catch (e) {
      this.logger.error(`Erreur notification confirmation: ${e}`);
    }

    return apt;
  }

  async checkIn(id: number, userId: number): Promise<Appointment> {
    const apt = await this.getById(id, userId);

    if (apt.status !== AppointmentStatus.CONFIRMED) {
      throw new BadRequestException(
        `Le RDV doit être confirmé avant l'arrivée du patient`,
      );
    }

    apt.status = AppointmentStatus.CHECKED_IN;
    apt.checkedInAt = new Date();
    await this.appointmentRepo.save(apt);
    await this.invalidateAndRecache(userId, apt);

    // Ajouter à la file d'attente
    try {
      await this.addToWaitingQueue(apt, userId);
    } catch (e) {
      this.logger.error(`Erreur ajout file d'attente: ${e}`);
    }

    // Notification médecin
    try {
      await this.notificationService.createNotification({
        membershipId: apt.staffMembershipId, // ✅ Utiliser membership ID
        type: NotificationType.APPOINTMENT_PATIENT_ARRIVED,
        priority: NotificationPriority.HIGH,
        title: 'Patient arrivé',
        message: `${apt.patient.firstName} ${apt.patient.lastName} est arrivé pour son RDV de ${apt.startTime}`,
        data: { appointmentId: apt.id, patientId: apt.patientId },
        link: `/appointments/${apt.id}`,
      });
    } catch (e) {
      this.logger.error(`Erreur notification arrivée: ${e}`);
    }

    return apt;
  }

  async start(id: number, userId: number): Promise<Appointment> {
    const apt = await this.getById(id, userId);

    if (apt.status !== AppointmentStatus.CHECKED_IN) {
      throw new BadRequestException(
        `Le patient doit d'abord être marqué comme arrivé`,
      );
    }

    apt.status = AppointmentStatus.IN_PROGRESS;
    apt.startedAt = new Date();
    await this.appointmentRepo.save(apt);
    await this.invalidateAndRecache(userId, apt);

    return apt;
  }

  async complete(
    id: number,
    userId: number,
    consultationId?: number,
  ): Promise<Appointment> {
    const apt = await this.getById(id, userId);

    apt.status = AppointmentStatus.COMPLETED;
    apt.completedAt = new Date();
    // ✅ Archiver automatiquement les rendez-vous terminés
    apt.isArchived = true;
    apt.archivedAt = new Date();

    if (consultationId) {
      apt.consultationId = consultationId;
    }
    await this.appointmentRepo.save(apt);
    await this.invalidateAndRecache(userId, apt);

    this.logger.log(`RDV #${id} terminé et archivé automatiquement`);

    return apt;
  }

  async cancel(
    id: number,
    dto: CancelAppointmentDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<Appointment> {
    const apt = await this.getById(id, userId);

    if (
      [AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED].includes(
        apt.status,
      )
    ) {
      throw new BadRequestException(`Impossible d'annuler ce RDV`);
    }

    apt.status = AppointmentStatus.CANCELLED;
    apt.cancelledAt = new Date();
    apt.cancelledByMembershipId = membership.id; // ✅ Utiliser membership ID
    apt.cancellationReason = dto.reason;
    await this.appointmentRepo.save(apt);
    await this.invalidateAndRecache(userId, apt);

    // Notification
    try {
      await this.notificationService.createNotification({
        membershipId: apt.staffMembershipId, // ✅ Utiliser membership ID
        type: NotificationType.APPOINTMENT_CANCELLED,
        priority: NotificationPriority.MEDIUM,
        title: 'RDV annulé',
        message: `Le RDV du ${this.formatDate(apt.appointmentDate instanceof Date ? apt.appointmentDate.toISOString() : apt.appointmentDate)} à ${apt.startTime} a été annulé${dto.reason ? `: ${dto.reason}` : ''}`,
        data: { appointmentId: apt.id },
        link: `/appointments/${apt.id}`,
      });
    } catch (e) {
      this.logger.error(`Erreur notification annulation: ${e}`);
    }

    return apt;
  }

  async markNoShow(id: number, userId: number): Promise<Appointment> {
    const apt = await this.getById(id, userId);
    apt.status = AppointmentStatus.NO_SHOW;
    await this.appointmentRepo.save(apt);
    await this.invalidateAndRecache(userId, apt);
    return apt;
  }

  async reschedule(
    id: number,
    dto: RescheduleAppointmentDto,
    userId: number,
  ): Promise<Appointment> {
    const oldApt = await this.getById(id, userId);

    if (!dto.newDate || !dto.newStartTime) {
      throw new BadRequestException('La nouvelle date et heure sont requises');
    }

    // Créer le nouveau RDV
    // ✅ Récupérer le membership du staff de l'ancien RDV
    const oldStaffMembership = await this.membershipRepo.findOne({
      where: { id: oldApt.staffMembershipId },
    });
    if (!oldStaffMembership) {
      throw new NotFoundException(
        `Membership du médecin de l'ancien RDV non trouvé`,
      );
    }

    // ✅ Récupérer le membership du créateur si disponible
    let creatorMembership = oldStaffMembership; // Par défaut, utiliser le même membership
    if (oldApt.createdByMembershipId) {
      const creator = await this.membershipRepo.findOne({
        where: { id: oldApt.createdByMembershipId },
      });
      if (creator) {
        creatorMembership = creator;
      }
    }

    const newApt = await this.create(
      {
        patientId: oldApt.patientId,
        staffMembershipId: oldApt.staffMembershipId, // ✅ Utiliser UUID
        departmentId: oldApt.departmentId,
        appointmentDate: dto.newDate,
        startTime: dto.newStartTime,
        durationMinutes: oldApt.durationMinutes,
        type: oldApt.type,
        priority: oldApt.priority,
        reason: oldApt.reason,
        notes: oldApt.notes,
      },
      userId,
      creatorMembership,
    ); // ✅ Passer le membership du créateur

    // Marquer l'ancien comme reporté
    oldApt.status = AppointmentStatus.RESCHEDULED;
    oldApt.rescheduledAt = new Date();
    oldApt.rescheduleReason = dto.reason;
    await this.appointmentRepo.save(oldApt);

    // Lier le nouveau à l'ancien
    newApt.previousAppointmentId = oldApt.id;
    await this.appointmentRepo.save(newApt);
    await this.invalidateUserCaches(userId, oldApt.id);

    // Notification
    try {
      await this.notificationService.createNotification({
        membershipId: oldApt.staffMembershipId, // ✅ Utiliser membership ID
        type: NotificationType.APPOINTMENT_RESCHEDULED,
        priority: NotificationPriority.MEDIUM,
        title: 'RDV reporté',
        message: `Le RDV a été reporté au ${this.formatDate(dto.newDate)} à ${dto.newStartTime}`,
        data: { oldAppointmentId: oldApt.id, newAppointmentId: newApt.id },
        link: `/appointments/${newApt.id}`,
      });
    } catch (e) {
      this.logger.error(`Erreur notification report: ${e}`);
    }

    return newApt;
  }

  async delete(id: number, userId: number): Promise<void> {
    const apt = await this.getById(id, userId);
    await this.appointmentRepo.remove(apt);
    await this.invalidateUserCaches(userId, id);
  }

  // ==================== Disponibilités ====================

  async getAvailableSlots(
    dto: GetAvailableSlotsDto,
    userId: number,
  ): Promise<SlotInfo[]> {
    const {
      staffMembershipId,
      date,
      startDate,
      endDate,
      durationMinutes = 30,
    } = dto;
    const slots: SlotInfo[] = [];

    const fromDate = date
      ? new Date(date)
      : startDate
        ? new Date(startDate)
        : new Date();
    const toDate = date
      ? new Date(date)
      : endDate
        ? new Date(endDate)
        : this.addDays(fromDate, 7);

    // Récupérer les plannings récurrents
    const schedules = await this.scheduleRepo.find({
      where: {
        userId,
        ...(staffMembershipId && { staffMembershipId }),
        isActive: true,
      },
      relations: ['staffMembership', 'staffMembership.identity'],
    });

    // Récupérer les exceptions
    const exceptions = await this.exceptionRepo.find({
      where: {
        userId,
        ...(staffMembershipId && { staffMembershipId }),
        date: Between(fromDate, toDate),
      },
    });

    // Récupérer les RDV existants
    const existingApts = await this.appointmentRepo.find({
      where: {
        userId,
        ...(staffMembershipId && { staffMembershipId }),
        appointmentDate: Between(fromDate, toDate),
        status: In([
          AppointmentStatus.PENDING,
          AppointmentStatus.CONFIRMED,
          AppointmentStatus.CHECKED_IN,
          AppointmentStatus.IN_PROGRESS,
        ]),
      },
    });

    // Générer les créneaux pour chaque jour
    let currentDate = new Date(fromDate);
    while (currentDate <= toDate) {
      const dayOfWeek = currentDate.getDay();
      const dateStr = currentDate.toISOString().split('T')[0];

      // Trouver les plannings applicables
      const daySchedules = schedules.filter(
        (s) =>
          s.dayOfWeek === dayOfWeek &&
          (!s.validFrom || new Date(s.validFrom) <= currentDate) &&
          (!s.validUntil || new Date(s.validUntil) >= currentDate),
      );

      for (const schedule of daySchedules) {
        // Vérifier les exceptions
        const exception = exceptions.find(
          (e) =>
            e.staffMembershipId === schedule.staffMembershipId &&
            e.date.toISOString().split('T')[0] === dateStr,
        );

        if (exception?.type === ExceptionType.BLOCKED && exception.allDay) {
          continue; // Jour bloqué
        }

        // Déterminer les heures de travail
        const workStart = exception?.startTime || schedule.startTime;
        const workEnd = exception?.endTime || schedule.endTime;
        const breakStart = schedule.breakStartTime;
        const breakEnd = schedule.breakEndTime;

        // Générer les créneaux
        const daySlots = this.generateTimeSlots(
          workStart,
          workEnd,
          schedule.slotDurationMinutes,
          breakStart,
          breakEnd,
        );

        for (const slot of daySlots) {
          // Vérifier si le créneau est disponible
          const isBooked = existingApts.some((apt) => {
            let aptDateStr = '';
            const aptDate: any = apt.appointmentDate;
            if (aptDate instanceof Date) {
              aptDateStr = aptDate.toISOString().split('T')[0] || '';
            } else if (typeof aptDate === 'string' && aptDate) {
              aptDateStr = aptDate.includes('T')
                ? aptDate.split('T')[0] || aptDate
                : aptDate;
            }
            return (
              apt.staffMembershipId === schedule.staffMembershipId &&
              aptDateStr === dateStr &&
              this.timesOverlap(
                apt.startTime || '',
                apt.endTime || '',
                slot.start,
                slot.end,
              )
            );
          });

          slots.push({
            date: dateStr || '',
            startTime: slot.start,
            endTime: slot.end,
            staffMembershipId: schedule.staffMembershipId,
            staffName: schedule.staffMembership?.identity?.email || undefined,
            isAvailable: !isBooked,
          });
        }
      }

      currentDate = this.addDays(currentDate, 1);
    }

    return slots;
  }

  // ==================== Plannings ====================

  async createSchedule(
    dto: CreateRecurringScheduleDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<RecurringSchedule> {
    // ✅ Vérifier que le membership existe et appartient à la structure
    const staffMembership = await this.membershipRepo.findOne({
      where: {
        id: dto.staffMembershipId,
        structureId: membership.structureId, // ✅ Isolation tenant stricte
      },
      relations: ['identity', 'roles'],
    });
    if (!staffMembership) {
      throw new NotFoundException(
        `Médecin membership avec ID "${dto.staffMembershipId}" non trouvé ou n'appartient pas à votre structure`,
      );
    }

    // ✅ Vérifier que le membership est actif
    if (!staffMembership.isCurrentlyActive()) {
      throw new BadRequestException("Le membership du médecin n'est pas actif");
    }

    const schedule = this.scheduleRepo.create({
      userId,
      staffMembershipId: dto.staffMembershipId, // ✅ Utiliser UUID
      departmentId: dto.departmentId,
      dayOfWeek: dto.dayOfWeek,
      startTime: dto.startTime,
      endTime: dto.endTime,
      breakStartTime: dto.breakStartTime,
      breakEndTime: dto.breakEndTime,
      slotDurationMinutes: dto.slotDurationMinutes || 30,
      maxConcurrentAppointments: dto.maxConcurrentAppointments || 1,
      validFrom: dto.validFrom ? new Date(dto.validFrom) : undefined,
      validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
    });

    return this.scheduleRepo.save(schedule);
  }

  async getSchedules(
    staffMembershipId: string | undefined,
    userId: number,
  ): Promise<RecurringSchedule[]> {
    return this.scheduleRepo.find({
      where: {
        userId,
        ...(staffMembershipId && { staffMembershipId }),
      },
      relations: ['staffMembership', 'staffMembership.identity'],
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async updateSchedule(
    id: number,
    dto: UpdateRecurringScheduleDto,
    userId: number,
  ): Promise<RecurringSchedule> {
    const schedule = await this.scheduleRepo.findOne({ where: { id, userId } });
    if (!schedule) {
      throw new NotFoundException(`Planning #${id} non trouvé`);
    }

    Object.assign(schedule, dto);
    return this.scheduleRepo.save(schedule);
  }

  async deleteSchedule(id: number, userId: number): Promise<void> {
    const schedule = await this.scheduleRepo.findOne({ where: { id, userId } });
    if (!schedule) {
      throw new NotFoundException(`Planning #${id} non trouvé`);
    }
    await this.scheduleRepo.remove(schedule);
  }

  // ==================== Exceptions ====================

  async createException(
    dto: CreateScheduleExceptionDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<ScheduleException> {
    // ✅ Vérifier que le membership existe et appartient à la structure
    const staffMembership = await this.membershipRepo.findOne({
      where: {
        id: dto.staffMembershipId,
        structureId: membership.structureId, // ✅ Isolation tenant stricte
      },
      relations: ['identity', 'roles'],
    });
    if (!staffMembership) {
      throw new NotFoundException(
        `Médecin membership avec ID "${dto.staffMembershipId}" non trouvé ou n'appartient pas à votre structure`,
      );
    }

    const exception = this.exceptionRepo.create({
      userId,
      staffMembershipId: dto.staffMembershipId, // ✅ Utiliser UUID
      date: new Date(dto.date),
      type: (dto.type as ExceptionType) || ExceptionType.BLOCKED,
      startTime: dto.startTime,
      endTime: dto.endTime,
      reason: dto.reason,
      allDay: dto.allDay !== false,
    });

    return this.exceptionRepo.save(exception);
  }

  async deleteException(id: number, userId: number): Promise<void> {
    const exception = await this.exceptionRepo.findOne({
      where: { id, userId },
    });
    if (!exception) {
      throw new NotFoundException(`Exception #${id} non trouvée`);
    }
    await this.exceptionRepo.remove(exception);
  }

  // ==================== Statistiques ====================

  async getStats(userId: number, startDate?: string, endDate?: string) {
    const cacheKey = `apts:stats:${userId}:${startDate ?? ''}:${endDate ?? ''}`;
    return this.cache.getCachedQuery(
      cacheKey,
      () => this._computeStats(userId, startDate, endDate),
      { ttl: 300 },
    );
  }

  private async _computeStats(
    userId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const baseQb = this.appointmentRepo
      .createQueryBuilder('apt')
      .where('apt.userId = :userId', { userId })
      .andWhere('apt.isArchived = :isArchived', { isArchived: false });

    if (startDate)
      baseQb.andWhere('apt.appointmentDate >= :startDate', { startDate });
    if (endDate)
      baseQb.andWhere('apt.appointmentDate <= :endDate', { endDate });

    const today = new Date().toISOString().split('T')[0] ?? '';

    const [total, statusRows, typeRows, priorityRows, upcoming] =
      await Promise.all([
        baseQb.clone().getCount(),
        baseQb
          .clone()
          .select('apt.status', 'status')
          .addSelect('COUNT(*)', 'count')
          .groupBy('apt.status')
          .getRawMany<{ status: string; count: string }>(),
        baseQb
          .clone()
          .select('apt.type', 'type')
          .addSelect('COUNT(*)', 'count')
          .groupBy('apt.type')
          .getRawMany<{ type: string; count: string }>(),
        baseQb
          .clone()
          .select('apt.priority', 'priority')
          .addSelect('COUNT(*)', 'count')
          .groupBy('apt.priority')
          .getRawMany<{ priority: string; count: string }>(),
        today
          ? baseQb
              .clone()
              .andWhere('apt.appointmentDate >= :today', { today })
              .andWhere('apt.status NOT IN (:...upcomingExclude)', {
                upcomingExclude: [
                  AppointmentStatus.COMPLETED,
                  AppointmentStatus.CANCELLED,
                  AppointmentStatus.NO_SHOW,
                ],
              })
              .getCount()
          : Promise.resolve(0),
      ]);

    const byStatus: Record<string, number> = {};
    for (const row of statusRows)
      byStatus[row.status] = parseInt(row.count, 10);
    const byType: Record<string, number> = {};
    for (const row of typeRows) byType[row.type] = parseInt(row.count, 10);
    const byPriority: Record<string, number> = {};
    for (const row of priorityRows)
      byPriority[row.priority] = parseInt(row.count, 10);

    return {
      total,
      byStatus,
      byType,
      byPriority,
      completed: byStatus[AppointmentStatus.COMPLETED] ?? 0,
      cancelled: byStatus[AppointmentStatus.CANCELLED] ?? 0,
      noShow: byStatus[AppointmentStatus.NO_SHOW] ?? 0,
      upcoming,
    };
  }

  async getTodayAppointments(
    userId: number,
    staffMembershipId?: string,
  ): Promise<Appointment[]> {
    const cacheKey = `apts:today:${userId}:${staffMembershipId ?? 'all'}`;
    return this.cache.getCachedQuery<Appointment[]>(
      cacheKey,
      async () => {
        const today = new Date().toISOString().split('T')[0];
        if (!today) return [];
        return this.appointmentRepo.find({
          where: {
            userId,
            appointmentDate: new Date(today),
            isArchived: false,
            ...(staffMembershipId && { staffMembershipId }),
          },
          relations: ['patient', 'staffMembership', 'department'],
          order: { startTime: 'ASC' },
        });
      },
      { ttl: 15 },
    );
  }

  /**
   * Créer des notifications pour les rendez-vous du jour
   * Cette méthode doit être appelée au démarrage de l'app ou périodiquement
   * Évite les doublons en vérifiant si une notification existe déjà pour aujourd'hui
   */
  async notifyTodayAppointments(
    userId: number,
    staffMembershipId?: string,
  ): Promise<void> {
    try {
      this.logger.log(
        `[NOTIFY_TODAY] Début notifyTodayAppointments pour userId=${userId}, staffMembershipId=${staffMembershipId}`,
      );
      const today = new Date().toISOString().split('T')[0];
      this.logger.log(`[NOTIFY_TODAY] Date du jour: ${today}`);

      // ✅ Utiliser userId directement (pas besoin de conversion)
      const finalUserId = userId;
      this.logger.log(`[NOTIFY_TODAY] finalUserId=${finalUserId}`);

      // Vérifier si une notification existe déjà pour aujourd'hui
      this.logger.log(
        `[NOTIFY_TODAY] Vérification notifications existantes pour userId=${finalUserId}, staffMembershipId=${staffMembershipId}`,
      );
      const existingNotifications =
        await this.notificationService.getNotifications(
          finalUserId,
          staffMembershipId || undefined,
          { limit: 50 },
        );
      this.logger.log(
        `[NOTIFY_TODAY] ${existingNotifications.length} notifications existantes trouvées`,
      );

      const todayNotificationExists = existingNotifications.some((notif) => {
        if (notif.type !== NotificationType.APPOINTMENT_REMINDER_24H)
          return false;
        const notifDate = new Date(notif.createdAt).toISOString().split('T')[0];
        // Vérifier que la notification correspond au même utilisateur/membership
        const matchesUser = notif.userId === finalUserId;
        const matchesMembership =
          !staffMembershipId || notif.membershipId === staffMembershipId;
        const isMatch = notifDate === today && matchesUser && matchesMembership;
        this.logger.log(
          `[NOTIFY_TODAY] Notification ${notif.id}: type=${notif.type}, date=${notifDate}, userId=${notif.userId}, membershipId=${notif.membershipId}, match=${isMatch}`,
        );
        return isMatch;
      });

      if (todayNotificationExists) {
        this.logger.log(
          `[NOTIFY_TODAY] ⚠️ Une notification pour les rendez-vous du jour existe déjà pour aujourd'hui (userId=${finalUserId}, staffMembershipId=${staffMembershipId})`,
        );
        // Ne pas créer de doublon
        const existingTodayNotification = existingNotifications.find(
          (notif) => {
            if (notif.type !== NotificationType.APPOINTMENT_REMINDER_24H)
              return false;
            const notifDate = new Date(notif.createdAt)
              .toISOString()
              .split('T')[0];
            const matchesUser = notif.userId === finalUserId;
            const matchesMembership =
              !staffMembershipId || notif.membershipId === staffMembershipId;
            return notifDate === today && matchesUser && matchesMembership;
          },
        );
        if (existingTodayNotification) {
          this.logger.log(
            `[NOTIFY_TODAY] Notification existante trouvée: id=${existingTodayNotification.id}, userId=${existingTodayNotification.userId}, membershipId=${existingTodayNotification.membershipId}, read=${existingTodayNotification.read}`,
          );
        }
        return;
      }

      const todayAppointments = await this.getTodayAppointments(
        userId,
        staffMembershipId,
      );

      // Filtrer seulement les rendez-vous non terminés/annulés
      const activeAppointments = todayAppointments.filter(
        (apt) =>
          ![
            AppointmentStatus.COMPLETED,
            AppointmentStatus.CANCELLED,
            AppointmentStatus.NO_SHOW,
          ].includes(apt.status),
      );

      if (activeAppointments.length === 0) {
        this.logger.log(
          `Aucun rendez-vous actif aujourd'hui pour userId=${userId}, staffMembershipId=${staffMembershipId}`,
        );
        return;
      }

      this.logger.log(
        `${activeAppointments.length} rendez-vous actifs trouvés aujourd'hui`,
      );

      // Créer une notification groupée pour tous les rendez-vous du jour
      const appointmentCount = activeAppointments.length;
      const appointmentsList = activeAppointments
        .map((apt) => {
          const patientName =
            `${apt.patient?.firstName || ''} ${apt.patient?.lastName || ''}`.trim();
          return `• ${patientName} à ${apt.startTime}`;
        })
        .join('\n');

      // ✅ Créer la notification avec userId ET membershipId
      // Le contrôleur de notification utilise GetStaff qui récupère les deux depuis le JWT
      this.logger.log(
        `[NOTIFY_TODAY] Création notification pour ${appointmentCount} rendez-vous, userId=${finalUserId}, membershipId=${staffMembershipId}`,
      );

      const notification = await this.notificationService.createNotification({
        userId: finalUserId, // Toujours inclure userId
        membershipId: staffMembershipId || undefined,
        type: NotificationType.APPOINTMENT_REMINDER_24H,
        priority:
          activeAppointments.length > 5
            ? NotificationPriority.HIGH
            : NotificationPriority.MEDIUM,
        title:
          appointmentCount === 1
            ? `Rendez-vous du jour`
            : `${appointmentCount} rendez-vous aujourd'hui`,
        message:
          appointmentCount === 1 && activeAppointments[0]
            ? `Vous avez un rendez-vous aujourd'hui avec ${activeAppointments[0].patient?.firstName || ''} ${activeAppointments[0].patient?.lastName || ''} à ${activeAppointments[0].startTime}`
            : `Vous avez ${appointmentCount} rendez-vous aujourd'hui :\n${appointmentsList}`,
        data: {
          appointmentIds: activeAppointments.map((apt) => apt.id),
          appointmentCount,
          date: today,
        },
        link: '/appointments',
      });

      // L'envoi via WebSocket est géré automatiquement par NotificationService.createNotification

      this.logger.log(
        `[NOTIFY_TODAY] ✅ Notification créée avec succès: id=${notification.id}, userId=${notification.userId}, membershipId=${notification.membershipId}, title="${notification.title}"`,
      );
    } catch (error) {
      this.logger.error(
        `Erreur lors de la création des notifications pour les rendez-vous du jour: ${error}`,
      );
    }
  }

  // ==================== Helpers ====================

  private async checkTimeConflict(
    staffMembershipId: string,
    date: Date,
    startTime: string,
    endTime: string,
    userId: number,
    excludeId?: number,
  ): Promise<boolean> {
    // Convertir la date en string au format YYYY-MM-DD pour la comparaison
    let dateStr: string;
    const dateValue: any = date;
    if (dateValue instanceof Date) {
      dateStr = dateValue.toISOString().split('T')[0] || '';
    } else if (typeof dateValue === 'string' && dateValue) {
      dateStr = dateValue.includes('T')
        ? dateValue.split('T')[0] || dateValue
        : dateValue;
    } else {
      dateStr = String(dateValue || '');
    }

    // Récupérer tous les rendez-vous du même membership à la même date (hors annulés/no-show/rescheduled)
    const qb = this.appointmentRepo
      .createQueryBuilder('apt')
      .where('apt.userId = :userId', { userId })
      .andWhere('apt.staffMembershipId = :staffMembershipId', {
        staffMembershipId,
      })
      .andWhere('apt.status NOT IN (:...statuses)', {
        statuses: [
          AppointmentStatus.CANCELLED,
          AppointmentStatus.NO_SHOW,
          AppointmentStatus.RESCHEDULED,
        ],
      });

    if (excludeId) {
      qb.andWhere('apt.id != :excludeId', { excludeId });
    }

    const existing = await qb.getMany();

    // Filtrer pour ne garder que ceux de la même date et vérifier les chevauchements horaires
    return existing.some((apt) => {
      // Normaliser la date du rendez-vous existant
      let aptDateStr = '';
      const aptDate: any = apt.appointmentDate;
      if (aptDate instanceof Date) {
        aptDateStr = aptDate.toISOString().split('T')[0] || '';
      } else if (typeof aptDate === 'string' && aptDate) {
        aptDateStr = aptDate.includes('T')
          ? aptDate.split('T')[0] || aptDate
          : aptDate;
      }

      // Vérifier que c'est le même jour ET que les heures se chevauchent
      if (aptDateStr !== dateStr) {
        return false;
      }

      // Vérifier le chevauchement des heures
      return this.timesOverlap(
        apt.startTime || '',
        apt.endTime || '',
        startTime,
        endTime,
      );
    });
  }

  private timesOverlap(
    start1: string,
    end1: string,
    start2: string,
    end2: string,
  ): boolean {
    const toMinutes = (time: string) => {
      const [h, m] = time.split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const s1 = toMinutes(start1),
      e1 = toMinutes(end1);
    const s2 = toMinutes(start2),
      e2 = toMinutes(end2);
    return s1 < e2 && s2 < e1;
  }

  private calculateEndTime(startTime: string, durationMinutes: number): string {
    const [h, m] = startTime.split(':').map(Number);
    const totalMinutes = (h || 0) * 60 + (m || 0) + durationMinutes;
    const endH = Math.floor(totalMinutes / 60) % 24;
    const endM = totalMinutes % 60;
    return `${endH.toString().padStart(2, '0')}:${endM.toString().padStart(2, '0')}`;
  }

  private generateTimeSlots(
    startTime: string,
    endTime: string,
    slotDuration: number,
    breakStart?: string,
    breakEnd?: string,
  ): { start: string; end: string }[] {
    const slots: { start: string; end: string }[] = [];
    const toMinutes = (time: string) => {
      const [h, m] = time.split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const fromMinutes = (mins: number) => {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    let current = toMinutes(startTime);
    const end = toMinutes(endTime);
    const breakS = breakStart ? toMinutes(breakStart) : null;
    const breakE = breakEnd ? toMinutes(breakEnd) : null;

    while (current + slotDuration <= end) {
      const slotEnd = current + slotDuration;

      // Vérifier si le créneau tombe pendant la pause
      if (breakS !== null && breakE !== null) {
        if (current >= breakS && current < breakE) {
          current = breakE;
          continue;
        }
        if (slotEnd > breakS && current < breakS) {
          current = breakE;
          continue;
        }
      }

      slots.push({
        start: fromMinutes(current),
        end: fromMinutes(slotEnd),
      });

      current = slotEnd;
    }

    return slots;
  }

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  private formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  private mapToPriority(priority?: AppointmentPriority): NotificationPriority {
    switch (priority) {
      case AppointmentPriority.URGENT:
        return NotificationPriority.URGENT;
      case AppointmentPriority.HIGH:
        return NotificationPriority.HIGH;
      case AppointmentPriority.LOW:
        return NotificationPriority.LOW;
      default:
        return NotificationPriority.MEDIUM;
    }
  }

  private async addToWaitingQueue(
    apt: Appointment,
    userId: number,
  ): Promise<void> {
    // Récupérer la dernière position
    const lastInQueue = await this.waitingQueueRepo.findOne({
      where: {
        user: { id: userId },
        status: QueueStatus.WAITING,
      },
      order: { position: 'DESC' },
    });

    const position = (lastInQueue?.position || 0) + 1;

    const queueEntry = this.waitingQueueRepo.create({
      patient: { id: apt.patientId },
      user: { id: userId },
      department: apt.departmentId ? { id: apt.departmentId } : undefined,
      assignedStaffMembershipId: apt.staffMembershipId,
      reasonForVisit: apt.reason,
      registrationDate: new Date(),
      priority: this.mapQueuePriority(apt.priority),
      status: QueueStatus.WAITING,
      position,
      notes: `RDV #${apt.id}`,
    });

    await this.waitingQueueRepo.save(queueEntry);
  }

  private mapQueuePriority(priority: AppointmentPriority): QueuePriority {
    switch (priority) {
      case AppointmentPriority.URGENT:
        return QueuePriority.URGENT;
      case AppointmentPriority.HIGH:
        return QueuePriority.HIGH;
      case AppointmentPriority.LOW:
        return QueuePriority.LOW;
      default:
        return QueuePriority.NORMAL;
    }
  }

  // ==================== Cache Helpers ====================

  /** Invalide tous les caches listing et stats pour un userId, + l'item spécifique si fourni */
  private async invalidateUserCaches(
    userId: number,
    itemId?: number,
  ): Promise<void> {
    await Promise.allSettled([
      this.cache.delPattern(`apts:list:${userId}:*`),
      this.cache.delPattern(`apts:stats:${userId}:*`),
      this.cache.delPattern(`apts:today:${userId}:*`),
      ...(itemId != null
        ? [this.cache.del(`apts:item:${userId}:${itemId}`)]
        : []),
    ]);
  }

  /** Invalide les caches puis remet à jour le cache de l'item (write-through) */
  private async invalidateAndRecache(
    userId: number,
    apt: Appointment,
  ): Promise<void> {
    await this.invalidateUserCaches(userId, apt.id);
    await this.cache.set(`apts:item:${userId}:${apt.id}`, apt, { ttl: 30 });
  }
}
