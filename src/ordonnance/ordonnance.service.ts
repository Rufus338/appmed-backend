import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Inject,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ordonnance } from './ordonnance.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { CreateOrdonnanceDto } from './dto/create-ordonnance.dto';
import { UpdateOrdonnanceDto } from './dto/update-ordonnance.dto';
import { OrdonnanceResponseDto } from './dto/ordonnance-response.dto';
import { plainToInstance } from 'class-transformer';
import PDFDocument from 'pdfkit';
import { Parser as Json2csvParser } from 'json2csv';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { TreatmentProtocol } from '../protocols/entities/treatment-protocol.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { CursorPaginationResult } from '../common/pagination/cursor-pagination.dto';
import {
  applyDepartmentScopeToQuery,
  assertDepartmentAccess,
  getDepartmentScopeCacheKey,
} from '../staff/utils/department-access.util';

@Injectable()
export class OrdonnanceService {
  private readonly logger = new Logger(OrdonnanceService.name);

  constructor(
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(HospitalizationFollowUp)
    private readonly followUpRepo: Repository<HospitalizationFollowUp>,
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(Hospitalization)
    private readonly hospitalizationRepo: Repository<Hospitalization>,
    @InjectRepository(TreatmentProtocol)
    private readonly protocolRepo: Repository<TreatmentProtocol>,
    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly dashboardCacheService: DashboardCacheService,
  ) {}

  /** 🔍 Résoudre le patientId à partir d'une consultation (pour l'auto-dispensation) */
  async resolvePatientFromConsultation(
    consultationId: number,
    userId: number,
  ): Promise<{ patientId: number } | null> {
    const consultation = await this.consultationRepo.findOne({
      where: { id: consultationId, user: { id: userId } },
      relations: ['patient'],
    });
    if (!consultation?.patient) return null;
    return { patientId: consultation.patient.id };
  }

  /** 🔍 Résoudre le patientId à partir d'un suivi d'hospitalisation */
  async resolvePatientFromFollowUp(
    followUpId: number,
    userId: number,
  ): Promise<{ patientId: number } | null> {
    const followUp = await this.followUpRepo.findOne({
      where: { id: followUpId, hospitalization: { patient: { user: { id: userId } } } },
      relations: ['hospitalization', 'hospitalization.patient'],
    });
    if (!followUp?.hospitalization?.patient) return null;
    return { patientId: followUp.hospitalization.patient.id };
  }

  /** 🧾 Lister les ordonnances d'une consultation */
  async getOrdonnancesByConsultationId(
    consultationId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<{ message: string; data: OrdonnanceResponseDto[] }> {
    // ✅ SÉCURITÉ: Vérifier que la consultation appartient au tenant
    const consultation = await this.consultationRepo.findOne({
      where: {
        id: consultationId,
        user: { id: userId }, // ✅ Isolation tenant stricte
      },
      relations: ['user', 'department'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation non trouvée ou accès refusé');
    }

    if (membership) {
      assertDepartmentAccess(
        membership,
        consultation.departmentId,
        `la consultation ${consultationId}`,
      );
    }

    // Récupérer toutes les ordonnances liées à la consultation
    const ordonnances = await this.ordonnanceRepo.find({
      where: {
        consultation: {
          id: consultationId,
          user: { id: userId }, // ✅ Double vérification tenant
        },
      },
      relations: [
        'consultation',
        'consultation.patient',
        'consultation.user',
        'hospitalization',
        'hospitalization.patient',
        'hospitalizationFollowUp',
        'hospitalizationFollowUp.hospitalization',
        'hospitalizationFollowUp.hospitalization.patient',
      ],
    });

    const enriched = ordonnances.map((o) =>
      this.attachPatientInfo({
        ...o,
        origin: 'consultation',
      }),
    );

    const dtoData = plainToInstance(OrdonnanceResponseDto, enriched, {
      excludeExtraneousValues: true,
    });

    return {
      message:
        ordonnances.length > 0
          ? 'Ordonnances liées à la consultation'
          : 'Aucune ordonnance trouvée pour cette consultation',
      data: dtoData,
    };
  }

  /** 🧾 Lister les ordonnances d'un patient (via consultations) */
  async getOrdonnancesByPatientId(
    patientId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<{ message: string; data: OrdonnanceResponseDto[] }> {
    // ✅ SÉCURITÉ: Vérifier que le patient appartient au tenant
    const patient = await this.patientRepo.findOne({
      where: {
        id: patientId,
        user: { id: userId }, // ✅ Isolation tenant stricte
      },
      relations: ['user'],
    });

    if (!patient) {
      throw new NotFoundException('Patient non trouvé ou accès refusé');
    }

    // Inclure les ordonnances liées aux consultations ET aux hospitalisations du patient
    const qb = this.ordonnanceRepo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.consultation', 'c')
      .leftJoinAndSelect('o.hospitalization', 'h')
      .leftJoinAndSelect('c.patient', 'cp')
      .leftJoinAndSelect('c.department', 'cDepartment')
      .leftJoinAndSelect('cp.user', 'cpu') // ✅ Pour vérification tenant
      .leftJoinAndSelect('h.patient', 'hp')
      .leftJoinAndSelect('h.department', 'hDepartment')
      .leftJoinAndSelect('hp.user', 'hpu') // ✅ Pour vérification tenant
      .where(
        '((cp.id = :patientId AND cpu.id = :userId) OR (hp.id = :patientId AND hpu.id = :userId))',
        {
          patientId,
          userId, // ✅ Vérification tenant dans la requête
        },
      )
      .orderBy('o.createdAt', 'DESC');

    applyDepartmentScopeToQuery(qb, membership, [
      'c.departmentId',
      'h.departmentId',
    ]);

    const items = await qb.getMany();
    const mapped = items.map((o: any) =>
      this.attachPatientInfo({
        ...o,
        origin: o.consultationId ? 'consultation' : o.hospitalizationId ? 'hospitalisation' : 'libre',
      }),
    );

    const dtoData = plainToInstance(OrdonnanceResponseDto, mapped, {
      excludeExtraneousValues: true,
    }) as unknown as OrdonnanceResponseDto[];

    return {
      message:
        dtoData.length > 0
          ? 'Ordonnances liées au patient (consultation et hospitalisation)'
          : 'Aucune ordonnance trouvée pour ce patient',
      data: dtoData,
    };
  }

  /**
   * ✅ OPTIMISÉ: Lister les ordonnances accessibles pour un utilisateur
   * - Pagination cursor-based (plus efficace)
   * - Cache Redis (TTL: 60s)
   * - QueryBuilder optimisé
   */
  async findByUser(
    userId: number,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      sort?: 'ASC' | 'DESC';
      cursor?: string;
    } = {},
    membership?: StaffMembership,
  ) {
    const { page, limit = 50, search, sort = 'DESC', cursor } = params;

    // ✅ Cache key versionnée (invalidation fiable sans wildcard)
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `ordonnances:v${cacheVersion}:${userId}:${getDepartmentScopeCacheKey(membership)}:${cursor || page || 'first'}:${limit}:${search || ''}:${sort}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for ordonnances list: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: QueryBuilder optimisé avec tous les joins nécessaires
    const qb = this.ordonnanceRepo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.consultation', 'c')
      .leftJoinAndSelect('c.patient', 'cp')
      .leftJoinAndSelect('c.department', 'cDepartment')
      .leftJoinAndSelect('cp.user', 'cuser')
      .leftJoinAndSelect('c.medecin', 'cmed')
      .leftJoinAndSelect('cmed.identity', 'cmedIdentity')
      .leftJoinAndSelect('o.hospitalization', 'h')
      .leftJoinAndSelect('h.patient', 'hp')
      .leftJoinAndSelect('h.department', 'hDepartment')
      .leftJoinAndSelect('hp.user', 'huser')
      .leftJoinAndSelect('h.responsibleDoctorMembership', 'hdoc')
      .leftJoinAndSelect('hdoc.identity', 'hdocIdentity')
      .leftJoinAndSelect('o.patient', 'directPatient')
      .leftJoinAndSelect('o.dispensations', 'disp')
      .leftJoinAndSelect('o.createdByMembership', 'creatorMembership')
      .leftJoinAndSelect('creatorMembership.identity', 'creatorIdentity')
      .leftJoinAndSelect('creatorMembership.roles', 'creatorRoles')
      .leftJoinAndSelect('o.user', 'ouser') // ✅ Pour isolation tenant stricte
      .where(
        `(
        o.userId = :userId
        OR cuser.id = :userId
        OR huser.id = :userId
      )`,
        { userId },
      );

    applyDepartmentScopeToQuery(qb, membership, [
      'c.departmentId',
      'h.departmentId',
    ]);

    if (search) {
      qb.andWhere('(o.remarques ILIKE :search)', { search: `%${search}%` });
    }

    // ✅ PAGINATION CURSOR-BASED (plus efficace que skip/take)
    if (cursor || !page) {
      const result = await this.cursorPaginationService.paginate(
        qb,
        cursor,
        Math.min(limit, 100),
        'id',
        sort,
      );

      const mapped = result.data.map((o: any) =>
        this.attachPatientInfo({
          ...o,
          origin: o.consultationId ? 'consultation' : o.hospitalizationId ? 'hospitalisation' : 'libre',
        }),
      );

      const dtoData = plainToInstance(OrdonnanceResponseDto, mapped, {
        excludeExtraneousValues: true,
      }) as unknown as OrdonnanceResponseDto[];

      const response = {
        items: dtoData,
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
        limit: result.limit,
      };

      // ✅ Mettre en cache (TTL: 60s)
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
      return response;
    } else {
      // Fallback pagination offset pour compatibilité
      qb.skip((page - 1) * limit)
        .take(limit)
        .orderBy('o.createdAt', sort); // ✅ Utilise idx_ordonnance_created_at

      const [items, total] = await qb.getManyAndCount();
      const mapped = items.map((o: any) =>
        this.attachPatientInfo({
          ...o,
          origin: o.consultationId ? 'consultation' : o.hospitalizationId ? 'hospitalisation' : 'libre',
        }),
      );

      const dtoData = plainToInstance(OrdonnanceResponseDto, mapped, {
        excludeExtraneousValues: true,
      }) as unknown as OrdonnanceResponseDto[];

      const response = {
        items: dtoData,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };

      // ✅ Mettre en cache (TTL: 60s)
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
      return response;
    }
  }

  /** 🧾 Alias pour getOrdonnancesByConsultationId */
  async getByConsultation(
    consultationId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<{ message: string; data: OrdonnanceResponseDto[] }> {
    return this.getOrdonnancesByConsultationId(
      consultationId,
      userId,
      membership,
    );
  }

  /** 📑 Export CSV des ordonnances d'une consultation */
  async exportCsvByConsultation(
    consultationId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<Buffer> {
    const { data } = await this.getOrdonnancesByConsultationId(
      consultationId,
      userId,
      membership,
    );
    const fields = [
      'id',
      'consultationId',
      'medicaments',
      'createdAt',
      'updatedAt',
    ];
    const parser = new Json2csvParser({ fields });
    const raw = data.map((o) => ({
      id: o.id,
      consultationId: o.consultationId,
      medicaments: JSON.stringify(o.medicaments),
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    }));
    const csv = parser.parse(raw);
    return Buffer.from(csv, 'utf-8');
  }

  /** 📄 Export PDF des ordonnances d'une consultation */
  async exportPdfByConsultation(
    consultationId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<Buffer> {
    const { data } = await this.getOrdonnancesByConsultationId(
      consultationId,
      userId,
      membership,
    );
    const doc = new PDFDocument({ margin: 40 });
    const buffers: Buffer[] = [];
    doc.on('data', buffers.push.bind(buffers));

    doc
      .fontSize(18)
      .text('Export des ordonnances', { align: 'center' })
      .moveDown();

    data.forEach((o) => {
      doc
        .fontSize(12)
        .text(`Ordonnance #${o.id}`)
        .text(`Consultation ID: ${o.consultationId}`)
        .text(`Date création: ${o.createdAt.toLocaleDateString()}`)
        .moveDown();
      o.medicaments.forEach((m, i) => {
        doc.text(
          `${i + 1}. ${m.nom} - ${m.forme} - ${m.dosage} - ${m.frequence} - ${
            m.duree
          }`,
        );
      });
      doc.moveDown();
    });

    doc.end();
    return await new Promise<Buffer>((resolve) =>
      doc.on('end', () => resolve(Buffer.concat(buffers))),
    );
  }

  /** 📄 Export PDF d'une ordonnance (détail) */
  async exportPdfByOrdonnance(
    id: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<Buffer> {
    const ordonnance = await this.getOne(id, userId, membership);
    const doc = new PDFDocument({ margin: 40 });
    const buffers: Buffer[] = [];
    doc.on('data', buffers.push.bind(buffers));

    doc
      .fontSize(18)
      .text('Ordonnance médicale', { align: 'center' })
      .moveDown(0.6);

    doc
      .fontSize(11)
      .text(`Structure: ${ordonnance.structureName || '—'}`)
      .text(`Prescripteur: ${ordonnance.prescriberFullName || '—'}`)
      .text(`Rôle: ${ordonnance.prescriberRole || '—'}`)
      .text(`Patient: ${ordonnance.patientFullName || '—'}`)
      .text(
        `Date: ${ordonnance.createdAt ? new Date(ordonnance.createdAt).toLocaleDateString('fr-FR') : '—'}`,
      )
      .moveDown(0.8);

    doc.fontSize(12).text('Médicaments', { underline: true }).moveDown(0.5);

    const meds = Array.isArray(ordonnance.medicaments)
      ? ordonnance.medicaments
      : [];

    if (meds.length === 0) {
      doc.fontSize(11).text('Aucun médicament.');
    } else {
      meds.forEach((m, i) => {
        doc
          .fontSize(11)
          .text(
            `${i + 1}. ${m.nom || '—'} | ${m.forme || '—'} | ${m.dosage || '—'} | ${m.frequence || '—'} | ${m.duree || '—'}`,
          );
        if (m.indication) {
          doc
            .fontSize(10)
            .fillColor('#555555')
            .text(`   Indication: ${m.indication}`);
          doc.fillColor('#000000');
        }
      });
    }

    if (ordonnance.remarques) {
      doc
        .moveDown(0.8)
        .fontSize(12)
        .text('Remarques', { underline: true })
        .moveDown(0.4);
      doc.fontSize(11).text(ordonnance.remarques);
    }

    doc.end();
    return await new Promise<Buffer>((resolve) =>
      doc.on('end', () => resolve(Buffer.concat(buffers))),
    );
  }

  /** ➕ Créer une ordonnance liée à un suivi d'hospitalisation */
  async createForFollowUp(
    createDto: CreateOrdonnanceDto,
    followUpId: number,
    membership: StaffMembership,
    userId: number,
  ): Promise<OrdonnanceResponseDto> {
    if (!followUpId) {
      throw new BadRequestException('followUpId est requis');
    }

    // ✅ SÉCURITÉ: Vérifier que le suivi appartient au tenant
    const followUp = await this.followUpRepo.findOne({
      where: {
        id: followUpId,
        hospitalization: {
          patient: {
            user: { id: userId }, // ✅ Isolation tenant stricte
          },
        },
      },
      relations: [
        'hospitalization',
        'hospitalization.patient',
        'hospitalization.patient.user', // ✅ Pour vérification tenant
        'hospitalization.department',
        'staffMembership',
      ],
    });

    if (!followUp) {
      throw new NotFoundException(
        "Suivi d'hospitalisation non trouvé ou accès refusé",
      );
    }

    // ✅ Règle métier: on ne peut plus ajouter d'ordonnance si l'hospitalisation est terminée
    if (
      followUp.hospitalization?.status === 'DISCHARGED' ||
      followUp.hospitalization?.status === 'TRANSFERRED'
    ) {
      throw new ForbiddenException(
        "Impossible d'ajouter une ordonnance : l'hospitalisation est terminée (sortie/transfert).",
      );
    }

    assertDepartmentAccess(
      membership,
      followUp.hospitalization?.department?.id,
      `le suivi d'hospitalisation ${followUpId}`,
    );

    // ✅ SÉCURITÉ: Vérification supplémentaire (le membership doit appartenir au même tenant)
    if (
      followUp.staffMembership &&
      followUp.staffMembership.structureId !== membership.structureId
    ) {
      throw new ForbiddenException(
        "Accès refusé : le membership du suivi n'appartient pas à votre structure",
      );
    }

    const {
      consultationId,
      hospitalizationId,
      protocolId,
      protocolVersion,
      protocolSnapshot,
      ...rest
    } = createDto as any;

    const protocolFields = await this.resoudreProtocoleApplique(
      protocolId,
      userId,
      protocolVersion,
      protocolSnapshot,
    );

    const ordonnance = this.ordonnanceRepo.create({
      ...rest,
      ...protocolFields,
      hospitalizationFollowUp: followUp,
      hospitalizationFollowUpId: followUpId,
      hospitalization: followUp.hospitalization,
      hospitalizationId: followUp.hospitalization?.id,
      userId,
      // ✅ SÉCURITÉ CRÉATEUR-ONLY: Enregistrer le créateur
      createdByMembershipId: membership.id,
    });

    const saved = (await this.ordonnanceRepo.save(
      ordonnance,
    )) as unknown as Ordonnance;

    if (protocolFields.protocolId) {
      await this.auditerApplicationProtocole(
        saved.id,
        protocolFields,
        userId,
        membership.id,
        { hospitalizationFollowUpId: followUpId },
      );
    }
    const reloaded = await this.ordonnanceRepo.findOne({
      where: { id: saved.id },
      relations: [
        'consultation',
        'consultation.patient',
        'hospitalization',
        'hospitalization.patient',
        'hospitalizationFollowUp',
        'hospitalizationFollowUp.hospitalization',
        'hospitalizationFollowUp.hospitalization.patient',
      ],
    });
    const dto = plainToInstance(
      OrdonnanceResponseDto,
      this.attachPatientInfo({ ...reloaded, origin: 'hospitalisation' }),
      {
        excludeExtraneousValues: true,
      },
    ) as unknown as OrdonnanceResponseDto | OrdonnanceResponseDto[];

    // ✅ Invalider le cache du dashboard après création
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    return (Array.isArray(dto) ? dto[0] : dto) as OrdonnanceResponseDto;
  }

  /** ➕ Créer une nouvelle ordonnance */
  async create(
    createDto: CreateOrdonnanceDto,
    membership: StaffMembership,
    userId: number,
  ): Promise<OrdonnanceResponseDto> {
    const {
      consultationId,
      patientId: dtoPatientId,
      hospitalizationId,
      protocolId,
      protocolVersion,
      protocolSnapshot,
      ...rest
    } = createDto as any;

    const protocolFields = await this.resoudreProtocoleApplique(
      protocolId,
      userId,
      protocolVersion,
      protocolSnapshot,
    );

    let resolvedPatientId = dtoPatientId || undefined;

    // ✅ SÉCURITÉ: si un patientId est fourni directement, il doit appartenir
    // à la structure de l'appelant (anti-IDOR inter-tenant).
    if (dtoPatientId) {
      const ownedPatient = await this.patientRepo.findOne({
        where: { id: dtoPatientId, user: { id: userId } },
      });
      if (!ownedPatient) {
        throw new NotFoundException('Patient non trouvé ou accès refusé');
      }
    }

    if (consultationId) {
      const consultation = await this.consultationRepo.findOne({
        where: { id: consultationId, user: { id: userId } },
        relations: ['user', 'department', 'patient'],
      });
      if (!consultation) throw new NotFoundException('Consultation non trouvée ou accès refusé');
      assertDepartmentAccess(membership, consultation.departmentId, `la consultation ${consultationId}`);
      if (!resolvedPatientId && consultation.patient) resolvedPatientId = consultation.patient.id;
    }

    // ✅ Résoudre patientId depuis l'hospitalisation si nécessaire
    if (hospitalizationId && !resolvedPatientId) {
      const hosp = await this.hospitalizationRepo.findOne({
        where: { id: hospitalizationId, user: { id: userId } },
        relations: ['patient'],
      });
      if (hosp?.patient) resolvedPatientId = hosp.patient.id;
    }

    const ordonnance = this.ordonnanceRepo.create({
      ...rest,
      ...protocolFields,
      consultation: consultationId ? ({ id: consultationId } as any) : undefined,
      hospitalization: hospitalizationId ? ({ id: hospitalizationId } as any) : undefined,
      patient: resolvedPatientId ? ({ id: resolvedPatientId } as any) : undefined,
      userId,
      createdByMembershipId: membership.id,
    } as any);

    const saved = (await this.ordonnanceRepo.save(ordonnance)) as unknown as Ordonnance;

    if (protocolFields.protocolId) {
      await this.auditerApplicationProtocole(
        saved.id,
        protocolFields,
        userId,
        membership.id,
        { consultationId, hospitalizationId },
      );
    }
    const reloaded = await this.ordonnanceRepo.findOne({
      where: { id: saved.id },
      relations: [
        'patient',
        'consultation', 'consultation.patient',
        'hospitalization', 'hospitalization.patient',
        'hospitalizationFollowUp', 'hospitalizationFollowUp.hospitalization', 'hospitalizationFollowUp.hospitalization.patient',
      ],
    });

    const origin = consultationId ? 'consultation' : hospitalizationId ? 'hospitalisation' : 'libre';
    const dto = plainToInstance(
      OrdonnanceResponseDto,
      this.attachPatientInfo({ ...reloaded, origin }),
      { excludeExtraneousValues: true },
    ) as unknown as OrdonnanceResponseDto | OrdonnanceResponseDto[];

    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    return (Array.isArray(dto) ? dto[0] : dto) as OrdonnanceResponseDto;
  }

  /** 🔄 Mettre à jour une ordonnance */
  async update(
    id: number,
    updateDto: UpdateOrdonnanceDto,
    membership: StaffMembership,
    userId: number,
  ): Promise<OrdonnanceResponseDto> {
    const ordonnance = await this.ordonnanceRepo.findOne({
      where: { id },
      relations: [
        'consultation',
        'consultation.patient',
        'consultation.patient.user',
        'consultation.user', // ✅ Pour vérification tenant
        'consultation.department',
        'consultation.medecin',
        'hospitalization',
        'hospitalization.patient',
        'hospitalization.patient.user',
        'hospitalization.department',
        'hospitalization.responsibleDoctorMembership',
      ],
    });

    if (!ordonnance) {
      throw new NotFoundException('Ordonnance introuvable');
    }

    // ✅ SÉCURITÉ: Vérifier que l'ordonnance appartient au tenant
    const belongsToTenant =
      (ordonnance.consultation &&
        ordonnance.consultation.user?.id === userId) ||
      (ordonnance.hospitalization &&
        ordonnance.hospitalization.patient?.user?.id === userId);

    if (!belongsToTenant) {
      throw new ForbiddenException(
        "Accès refusé : cette ordonnance n'appartient pas à votre structure",
      );
    }

    assertDepartmentAccess(
      membership,
      ordonnance.consultation?.departmentId ||
        ordonnance.hospitalization?.department?.id,
      `l'ordonnance ${id}`,
    );

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier que seul le créateur peut modifier
    if (
      ordonnance.createdByMembershipId &&
      ordonnance.createdByMembershipId !== membership.id
    ) {
      throw new ForbiddenException(
        'Seul le membership ayant créé cette ordonnance peut la modifier.',
      );
    }

    // ✅ La vérification tenant est déjà faite ci-dessus (belongsToTenant)
    // Le guard vérifie les permissions de rôle, donc on peut procéder à la mise à jour
    const {
      protocolId: dtoProtocolId,
      protocolVersion: dtoProtocolVersion,
      protocolSnapshot: dtoProtocolSnapshot,
      ...updateRest
    } = updateDto as any;

    Object.assign(ordonnance, updateRest);

    if (dtoProtocolId) {
      const protocolFields = await this.resoudreProtocoleApplique(
        dtoProtocolId,
        userId,
        dtoProtocolVersion,
        dtoProtocolSnapshot,
      );
      Object.assign(ordonnance, protocolFields);
    }

    const updated = await this.ordonnanceRepo.save(ordonnance);

    if (dtoProtocolId) {
      await this.auditerApplicationProtocole(
        updated.id,
        {
          protocolId: updated.protocolId,
          protocolVersion: updated.protocolVersion,
          protocolSnapshot: updated.protocolSnapshot,
        },
        userId,
        membership.id,
        {
          consultationId: ordonnance.consultationId,
          hospitalizationId: ordonnance.hospitalizationId,
          hospitalizationFollowUpId: ordonnance.hospitalizationFollowUpId,
        },
      );
    }

    // ✅ Invalider cache après modification
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    const dto = plainToInstance(
      OrdonnanceResponseDto,
      this.attachPatientInfo({
        ...updated,
        origin: updated?.consultationId ? 'consultation' : 'hospitalisation',
      }),
      {
        excludeExtraneousValues: true,
      },
    ) as unknown as OrdonnanceResponseDto | OrdonnanceResponseDto[];
    return (Array.isArray(dto) ? dto[0] : dto) as OrdonnanceResponseDto;
  }

  /**
   * ✅ OPTIMISÉ: Récupérer une ordonnance par ID
   * - QueryBuilder optimisé avec leftJoinAndSelect
   * - Cache Redis (TTL: 300s)
   * - Isolation tenant stricte
   */
  async getOne(
    id: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<OrdonnanceResponseDto> {
    // ✅ Cache key versionnée
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `ordonnance:v${cacheVersion}:${id}:${userId}:${getDepartmentScopeCacheKey(membership)}`;
    const cached = await this.cacheManager.get<OrdonnanceResponseDto>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for ordonnance: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: QueryBuilder optimisé pour éviter N+1
    const queryBuilder = this.ordonnanceRepo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.consultation', 'c')
      .leftJoinAndSelect('c.patient', 'cp')
      .leftJoinAndSelect('c.department', 'cDepartment')
      .leftJoinAndSelect('c.user', 'cuser')
      .leftJoinAndSelect('c.medecin', 'cmed')
      .leftJoinAndSelect('cmed.identity', 'cmedIdentity')
      .leftJoinAndSelect('o.hospitalization', 'h')
      .leftJoinAndSelect('h.patient', 'hp')
      .leftJoinAndSelect('h.department', 'hDepartment')
      .leftJoinAndSelect('hp.user', 'huser')
      .leftJoinAndSelect('h.responsibleDoctorMembership', 'hdoc')
      .leftJoinAndSelect('hdoc.identity', 'hdocIdentity')
      .leftJoinAndSelect('o.hospitalizationFollowUp', 'hfu')
      .leftJoinAndSelect('hfu.hospitalization', 'hfu_h')
      .leftJoinAndSelect('hfu_h.patient', 'hfu_p')
      .leftJoinAndSelect('o.createdByMembership', 'creatorMembership')
      .leftJoinAndSelect('creatorMembership.identity', 'creatorIdentity')
      .leftJoinAndSelect('creatorMembership.roles', 'creatorRoles')
      .leftJoinAndSelect('o.user', 'ouser') // ✅ Pour isolation tenant
      .where('o.id = :id', { id })
      .andWhere(
        '(o.userId = :userId OR cuser.id = :userId OR huser.id = :userId)',
        { userId },
      );

    applyDepartmentScopeToQuery(queryBuilder, membership, [
      'c.departmentId',
      'h.departmentId',
    ]);

    const ordonnance = await queryBuilder.getOne();

    if (!ordonnance) {
      throw new NotFoundException('Ordonnance introuvable ou accès refusé');
    }

    const dto = plainToInstance(
      OrdonnanceResponseDto,
      this.attachPatientInfo({
        ...ordonnance,
        origin: ordonnance?.consultationId ? 'consultation' : 'hospitalisation',
      }),
      {
        excludeExtraneousValues: true,
      },
    ) as unknown as OrdonnanceResponseDto | OrdonnanceResponseDto[];

    const result = (Array.isArray(dto) ? dto[0] : dto) as OrdonnanceResponseDto;

    // ✅ Mettre en cache (TTL: 300s = 5 minutes)
    await this.cacheManager.set(cacheKey, result, 300 * 1000);

    return result;
  }

  /** 🗑 Supprimer une ordonnance */
  async remove(
    id: number,
    membership: StaffMembership,
    userId: number,
  ): Promise<void> {
    // ✅ SÉCURITÉ: Vérifier le tenant et ownership avant suppression
    const ordonnanceEntity = await this.ordonnanceRepo.findOne({
      where: { id },
      relations: [
        'consultation',
        'consultation.user',
        'consultation.department',
        'hospitalization',
        'hospitalization.patient',
        'hospitalization.patient.user',
        'hospitalization.department',
      ],
    });

    if (!ordonnanceEntity) {
      throw new NotFoundException('Ordonnance introuvable');
    }

    // ✅ SÉCURITÉ: Vérifier que l'ordonnance appartient au tenant
    const belongsToTenant =
      (ordonnanceEntity.consultation &&
        ordonnanceEntity.consultation.user?.id === userId) ||
      (ordonnanceEntity.hospitalization &&
        ordonnanceEntity.hospitalization.patient?.user?.id === userId) ||
      ordonnanceEntity.userId === userId;

    if (!belongsToTenant) {
      throw new ForbiddenException(
        "Accès refusé : cette ordonnance n'appartient pas à votre structure",
      );
    }

    assertDepartmentAccess(
      membership,
      ordonnanceEntity.consultation?.departmentId ||
        ordonnanceEntity.hospitalization?.department?.id,
      `l'ordonnance ${id}`,
    );

    // ✅ SÉCURITÉ: Seul ADMIN peut supprimer une ordonnance
    if (!membership.hasAdminRoles()) {
      throw new ForbiddenException(
        'Seul un administrateur peut supprimer une ordonnance.',
      );
    }

    const result = await this.ordonnanceRepo.delete(id);
    if (!result.affected) {
      throw new NotFoundException('Ordonnance introuvable');
    }

    // ✅ Invalider cache après suppression
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);
  }

  /** 📄 Lister les médicaments d'une ordonnance (pagination in-memory) */
  async listMedicaments(
    id: number,
    userId: number,
    page: number = 1,
    limit: number = 10,
    membership?: StaffMembership,
  ) {
    // ✅ SÉCURITÉ: Utiliser getOne qui vérifie déjà le tenant
    const ordonnance = await this.getOne(id, userId, membership);

    if (!ordonnance) {
      throw new NotFoundException('Ordonnance introuvable');
    }

    // ✅ Projection légère : seule la colonne `medicaments` est nécessaire ici.
    // Les relations (5 jointures) n'étaient pas utilisées, et l'autorisation /
    // l'isolation tenant sont déjà validées par getOne() ci-dessus.
    const ordonnanceEntity = await this.ordonnanceRepo.findOne({
      where: { id },
      select: ['id', 'medicaments'],
    });

    if (!ordonnanceEntity) {
      throw new NotFoundException('Ordonnance introuvable');
    }

    const medicaments = Array.isArray(ordonnanceEntity.medicaments)
      ? ordonnanceEntity.medicaments
      : [];
    const total = medicaments.length;
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 10));
    const safePage = Math.max(1, Number(page) || 1);
    const start = (safePage - 1) * safeLimit;
    const end = start + safeLimit;
    const items = medicaments.slice(start, end);

    return {
      message: 'Médicaments paginés',
      data: {
        items,
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  private attachPatientInfo(ordonnance: any) {
    // ✅ v5.8.2 : Vérifier d'abord le patient direct (ordonnances libres)
    const patient =
      ordonnance?.patient ||
      ordonnance?.consultation?.patient ||
      ordonnance?.hospitalization?.patient ||
      ordonnance?.hospitalisation?.patient ||
      ordonnance?.hospitalizationFollowUp?.hospitalization?.patient;

    const patientId = patient?.id ?? ordonnance?.patientId ?? null;
    const patientFirstName = patient?.firstName ?? patient?.prenom ?? null;
    const patientLastName = patient?.lastName ?? patient?.nom ?? null;

    let patientFullName: string | null = null;
    const composed =
      `${patientFirstName || ''} ${patientLastName || ''}`.trim();
    if (composed) {
      patientFullName = composed;
    } else if (patient?.fullName) {
      patientFullName = patient.fullName;
    } else if (patient?.name) {
      patientFullName = patient.name;
    } else if (patientId) {
      patientFullName = `Patient #${patientId}`;
    }

    const prescriberMembership =
      ordonnance?.createdByMembership ||
      ordonnance?.consultation?.medecin ||
      ordonnance?.hospitalization?.responsibleDoctorMembership;

    const prescriberIdentity = prescriberMembership?.identity;
    const prescriberNameParts = [
      prescriberIdentity?.prenom,
      prescriberIdentity?.postnom,
      prescriberIdentity?.nom,
    ].filter(Boolean);

    const prescriberFullName =
      (prescriberNameParts.length > 0
        ? prescriberNameParts.join(' ')
        : prescriberIdentity?.fullName) || null;

    const activeRole =
      Array.isArray(prescriberMembership?.roles) &&
      prescriberMembership.roles.length > 0
        ? prescriberMembership.roles[0]?.role
        : null;

    const structureName =
      ordonnance?.user?.legalName ||
      ordonnance?.consultation?.user?.legalName ||
      ordonnance?.hospitalization?.patient?.user?.legalName ||
      null;

    // ✅ v5.8.2 : Calculer le statut de dispensation
    let statutDispensation: 'NON_DISPENSEE' | 'PARTIELLEMENT' | 'TOTALEMENT' | null = null;
    const dispensations = ordonnance?.dispensations || [];
    if (dispensations.length > 0) {
      const quantitePrescrite = (ordonnance?.medicaments || [])
        .reduce((sum: number, m: any) => sum + (m.quantite || 1), 0);
      const quantiteDispensee = dispensations.reduce((sum: number, d: any) => {
        return sum + (d.lignes || []).reduce((s: number, l: any) => s + (l.quantiteDispensée || 0), 0);
      }, 0);
      if (quantiteDispensee >= quantitePrescrite) {
        statutDispensation = 'TOTALEMENT';
      } else if (quantiteDispensee > 0) {
        statutDispensation = 'PARTIELLEMENT';
      } else {
        statutDispensation = 'NON_DISPENSEE';
      }
    } else {
      statutDispensation = 'NON_DISPENSEE';
    }

    return {
      ...ordonnance,
      patientId,
      patientFirstName,
      patientLastName,
      patientFullName,
      prescriberFullName,
      prescriberRole: activeRole,
      prescriberMembershipId:
        prescriberMembership?.id || ordonnance?.createdByMembershipId || null,
      structureName,
      statutDispensation,
    };
  }

  /**
   * 🔐 Valide le protocole appliqué, fige la version ET reconstruit le snapshot
   * côté serveur. Le client ne peut falsifier ni la version ni le contenu.
   * ⚠️ N'affecte pas les ordonnances sans protocole (comportement inchangé).
   */
  private async resoudreProtocoleApplique(
    protocolId?: number | null,
    userId?: number,
    _protocolVersion?: number,
    _protocolSnapshot?: Record<string, any> | null,
  ): Promise<{
    protocolId: number | null;
    protocolVersion: number | null;
    protocolSnapshot: Record<string, any> | null;
  }> {
    if (!protocolId) {
      return { protocolId: null, protocolVersion: null, protocolSnapshot: null };
    }

    const protocol = await this.protocolRepo.findOne({
      where: { id: protocolId },
      relations: ['items'],
    });
    const accessible =
      protocol && (protocol.userId == null || protocol.userId === userId);

    if (!accessible) {
      throw new ForbiddenException(
        'Protocole introuvable ou inaccessible pour votre structure',
      );
    }

    const items = [...(protocol!.items ?? [])].sort(
      (a, b) => (a.ordre ?? 0) - (b.ordre ?? 0),
    );

    const snapshot = {
      protocolId: protocol!.id,
      protocolVersion: protocol!.version,
      code: protocol!.code ?? null,
      nom: protocol!.nom,
      indication: protocol!.indication ?? null,
      categorie: protocol!.categorie ?? null,
      capturedAt: new Date().toISOString(),
      items: items.map((item, index) => ({
        ordre: item.ordre ?? index,
        medicamentId: item.medicamentId ?? null,
        nom: item.nomMedicamentSnapshot,
        forme: item.forme ?? null,
        dose: item.dose ?? null,
        doseUnite: item.doseUnite ?? null,
        voieAdministration: item.voieAdministration ?? null,
        frequence: item.frequence ?? null,
        duree: item.duree ?? null,
        dureeUnite: item.dureeUnite ?? null,
        quantite: item.quantite ?? null,
        instructions: item.instructions ?? null,
      })),
    } as Record<string, any>;

    return {
      protocolId: protocol!.id,
      protocolVersion: protocol!.version,
      protocolSnapshot: snapshot,
    };
  }

  /** 📝 Trace l'application d'un protocole (qui, quand, quelle version, quelle ordonnance). */
  private async auditerApplicationProtocole(
    ordonnanceId: number,
    protocolFields: {
      protocolId?: number | null;
      protocolVersion?: number | null;
      protocolSnapshot?: Record<string, any> | null;
    },
    userId: number,
    membershipId: string,
    context: {
      consultationId?: number | null;
      hospitalizationId?: number | null;
      hospitalizationFollowUpId?: number | null;
    },
  ): Promise<void> {
    await this.auditService.logAsync({
      userId,
      membershipId,
      action: AuditAction.APPLY_PROTOCOL,
      resourceType: AuditResourceType.ORDONNANCE,
      resourceId: ordonnanceId,
      endpoint: '/api/ordonnances',
      httpMethod: 'POST',
      metadata: {
        protocolId: protocolFields.protocolId ?? null,
        protocolVersion: protocolFields.protocolVersion ?? null,
        consultationId: context.consultationId ?? null,
        hospitalizationId: context.hospitalizationId ?? null,
        hospitalizationFollowUpId: context.hospitalizationFollowUpId ?? null,
      },
      success: true,
    });
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const versionKey = `ordonnances:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const versionKey = `ordonnances:cache-version:${userId}`;
    const current = await this.getUserCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
