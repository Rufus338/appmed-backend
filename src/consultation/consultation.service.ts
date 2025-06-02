import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Consultation } from './consultation.entity';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { ValiderConsultationDto } from './dto/valider-consultation.dto';
import { Patient } from '../patient/patient.entity';
import { plainToInstance } from 'class-transformer';
import { ConsultationResponseDto } from './dto/consultation-response.dto';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { DossierMedicalService } from '../dossier-medical/dossier-medical.service';
import { paginate } from '../common/utils/pagination';
import { GetConsultationsDto } from './dto/get-consultations.dto';
import { ExportHelper } from '../common/utils/export-helper';
import { ConsultationPolicy } from '../common/policies/consultation.policy';
import { AppLogger } from '../common/logger/logger.service';

@Injectable()
export class ConsultationService {
  private readonly logger = new AppLogger();

  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    private readonly dossierMedicalService: DossierMedicalService,
    private readonly consultationPolicy: ConsultationPolicy,
  ) {}

  /** ➕ Créer une consultation avec historique */
  async createWithHistory(createDto: CreateConsultationDto, userId: number) {
    const patient = await this.patientRepo.findOne({
      where: { id: createDto.patientId, user: { id: userId } },
    });
    if (!patient)
      throw new NotFoundException('Patient non trouvé ou accès interdit');

    const previousConsultations = await this.consultationRepo.find({
      where: { patient: { id: createDto.patientId }, user: { id: userId } },
      order: { createdAt: 'DESC' },
    });

    const consultation = this.consultationRepo.create({
      ...createDto,
      patient,
      user: { id: userId },
    });
    const saved = await this.consultationRepo.save(consultation);

    this.logger.log(
      `Consultation créée: id=${saved.id}, user=${userId}, patient=${patient.id}`,
    );

    return {
      message: 'Consultation créée avec succès',
      consultation: plainToInstance(ConsultationResponseDto, saved, {
        excludeExtraneousValues: true,
      }),
      antecedents: plainToInstance(
        ConsultationResponseDto,
        previousConsultations,
        { excludeExtraneousValues: true },
      ),
    };
  }

  /** 🔍 Lister les consultations (pagination, recherche, filtres) */
  async findByUserPaginated(
    userId: number,
    dto: GetConsultationsDto,
  ): Promise<{
    message: string;
    total: number;
    page: number;
    limit: number;
    data: ConsultationResponseDto[];
  }> {
    const qb = this.consultationRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.patient', 'p')
      .where('c.userId = :userId', { userId });

    if (dto.search)
      qb.andWhere(
        '(c.plaintesPrincipales ILIKE :search OR c.nomMedecin ILIKE :search)',
        { search: `%${dto.search}%` },
      );
    if (dto.startDate)
      qb.andWhere('c.createdAt >= :start', { start: new Date(dto.startDate) });
    if (dto.endDate)
      qb.andWhere('c.createdAt <= :end', { end: new Date(dto.endDate) });

    if (dto.patientId !== undefined && dto.patientId !== null) {
      qb.andWhere('c.patientId = :patientId', {
        patientId: Number(dto.patientId),
      });
    }

    const { items, total, page, limit } = await paginate(qb, dto);
    return {
      message: 'Consultations paginées',
      total,
      page,
      limit,
      data: plainToInstance(ConsultationResponseDto, items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /** ✅ Valider une consultation */
  async validerConsultation(
    consultationId: number,
    userId: number,
    dto: ValiderConsultationDto,
  ) {
    const consultation = await this.consultationRepo.findOne({
      where: {
        id: consultationId,
        user: { id: userId },
        patient: { user: { id: userId } },
      },
      relations: ['patient', 'patient.user', 'ordonnances', 'examens'],
    });
    if (!consultation) throw new NotFoundException('Consultation introuvable');
    if (consultation.isValidated) return { message: 'Déjà validée' };

    if (dto.diagnosticsConfirmes !== undefined) {
      consultation.diagnosticsConfirmes = dto.diagnosticsConfirmes;
    }
    if (dto.signesPositifs !== undefined) {
      consultation.examensSignificatifs = dto.signesPositifs;
    }
    if (dto.ordonnance !== undefined) {
      consultation.ordonnanceValidee = dto.ordonnance?.map((m) => ({
        nom: m.nom,
        dosage: m.dose,
        frequence: m.frequence,
      }));
    }
    if (dto.priseEnCharge !== undefined) {
      consultation.priseEnChargeManuelle = dto.priseEnCharge;
    }
    consultation.isValidated = true;
    await this.consultationRepo.save(consultation);

    const dossierDto = {
      patientId: consultation.patient.id,
      typeSource: 'Consultation',
      source: `Consultation : ${consultation.nomMedecin}`,
      resume: dto.resume ?? '',
      priseEnCharge: dto.priseEnCharge,
      ordonnance: dto.ordonnance || [],
      diagnosticsConfirmes: dto.diagnosticsConfirmes || [],
      examensSignificatifs: dto.signesPositifs || [],
    };
    await this.dossierMedicalService.create(dossierDto, userId);

    return {
      message:
        'Consultation validée avec succès et injectée dans le dossier médical.',
    };
  }

  /** 🧬 Obtenir les examens liés à une consultation */
  async getExamensByConsultationId(consultationId: number, userId: number) {
    await this.consultationPolicy.ensureUserCanAccess(userId, consultationId);
    const examens = await this.examenRepo.find({
      where: { consultation: { id: consultationId } },
      relations: ['consultation'],
    });
    return { message: 'Examens liés à la consultation', data: examens };
  }

  /** 📄 Export PDF via ExportHelper */
  async exportPdf(id: number, userId: number): Promise<Buffer> {
    const consultation = await this.consultationRepo.findOne({
      where: { id, user: { id: userId } },
      relations: ['patient'],
    });
    if (!consultation) throw new NotFoundException('Consultation introuvable');

    const sections = [
      {
        header: 'Informations',
        lines: [
          `Patient: ${consultation.patient.firstName} ${consultation.patient.lastName}`,
          `Médecin: Dr. ${consultation.nomMedecin}`,
          `Date: ${consultation.createdAt.toLocaleDateString()}`,
        ],
      },
      { header: 'Résumé', lines: [consultation.plaintesPrincipales || 'N/A'] },
    ];
    return ExportHelper.toPdf('Compte rendu de consultation', sections);
  }

  /** 📑 Export CSV via ExportHelper */
  async exportCsv(
    userId: number,
    search?: string,
    startDate?: string,
    endDate?: string,
  ): Promise<Buffer> {
    const qb = this.consultationRepo
      .createQueryBuilder('c')
      .leftJoin('c.patient', 'p')
      .where('c.userId = :userId', { userId });
    if (search)
      qb.andWhere(
        '(c.plaintesPrincipales ILIKE :search OR c.nomMedecin ILIKE :search)',
        { search: `%${search}%` },
      );
    if (startDate)
      qb.andWhere('c.createdAt >= :start', { start: new Date(startDate) });
    if (endDate) qb.andWhere('c.createdAt <= :end', { end: new Date(endDate) });

    const consultations = await qb.getMany();
    const items = consultations.map((c) => ({
      id: c.id,
      patient: `${c.patient.firstName} ${c.patient.lastName}`,
      departement: c.departement,
      date: c.createdAt.toISOString().split('T')[0],
      resume: c.plaintesPrincipales || '',
    }));

    const headers: { key: keyof (typeof items)[number]; label: string }[] = [
      { key: 'id', label: 'ID' },
      { key: 'patient', label: 'Patient' },
      { key: 'departement', label: 'Département' },
      { key: 'date', label: 'Date' },
      { key: 'resume', label: 'Résumé' },
    ];

    return ExportHelper.toCsv(items, headers);
  }

  /** 🩺 Obtenir les ordonnances liées à une consultation */
  async getOrdonnancesByConsultationId(consultationId: number, userId: number) {
    await this.consultationPolicy.ensureUserCanAccess(userId, consultationId);
    const ordonnances = await this.ordonnanceRepo.find({
      where: { consultation: { id: consultationId } },
      relations: ['consultation'],
    });
    return {
      message: 'Ordonnances liées à la consultation',
      data: ordonnances,
    };
  }

  /** 🔎 Récupérer toutes les consultations (usage interne/admin) */
  async findAll(): Promise<ConsultationResponseDto[]> {
    this.logger.debug('Récupération de toutes les consultations');
    const consultations = await this.consultationRepo.find({
      relations: ['patient', 'user'],
      order: { createdAt: 'DESC' },
    });
    return plainToInstance(ConsultationResponseDto, consultations, {
      excludeExtraneousValues: true,
    });
  }

  /** 🗑️ Supprimer une consultation */
  async delete(id: number, userId: number): Promise<{ message: string }> {
    // Contrôle d'accès strict
    await this.consultationPolicy.ensureUserCanAccess(userId, id);

    const consultation = await this.consultationRepo.findOne({
      where: { id },
    });
    if (!consultation) {
      this.logger.warn(
        `Suppression refusée : consultation ${id} introuvable pour user=${userId}`,
      );
      throw new NotFoundException('Consultation introuvable');
    }

    await this.consultationRepo.remove(consultation);
    this.logger.log(`Consultation supprimée: id=${id}, user=${userId}`);
    return { message: 'Consultation supprimée avec succès' };
  }
}
