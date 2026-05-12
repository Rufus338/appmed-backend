import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { DossierMedical } from './dossier-medical.entity';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { CreateDossierMedicalDto } from './dto/create-dossier-medical.dto';
import { plainToInstance } from 'class-transformer';
import { DossierMedicalResponseDto } from './dto/dossier-medical-response.dto';
import { GetDossiersDto } from './dto/get-dossiers.dto';
import PDFDocument from 'pdfkit';
import { parse as json2csv } from 'json2csv';

@Injectable()
export class DossierMedicalService {
  constructor(
    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /**
   * Créer un dossier médical pour un patient (sécurisé)
   */
  async create(dto: CreateDossierMedicalDto, userId: number) {
    const patient = await this.patientRepo.findOne({
      where: { id: dto.patientId, user: { id: userId } },
    });
    if (!patient) throw new ForbiddenException('Accès interdit au patient');

    // Injection du créateur (user)
    const user = await this.userRepo.findOne({ where: { id: userId } });

    if (!user) throw new ForbiddenException('Utilisateur introuvable');

    const dossierData: any = {
      patient,
      user,
      typeSource: dto.typeSource,
      source: dto.source,
      resume: dto.resume,
      ordonnance: dto.ordonnance ?? [],
      diagnosticsConfirmes: dto.diagnosticsConfirmes ?? [],
      examensSignificatifs: dto.examensSignificatifs ?? [],
      isArchived: false,
    };

    if (dto.priseEnCharge) {
      dossierData.priseEnCharge = dto.priseEnCharge;
    }

    const dossier = this.dossierRepo.create(dossierData);
    const saved = await this.dossierRepo.save(dossier);
    await this.cacheManager.del(`dossiers:user:${userId}`);
    if (dto.patientId)
      await this.cacheManager.del(`dossiers:patient:${dto.patientId}`);
    return {
      message: 'Dossier médical créé avec succès',
      data: plainToInstance(DossierMedicalResponseDto, saved, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * Liste paginée des dossiers médicaux d'un utilisateur (hors archives)
   */
  async findAllByUser(userId: number, query: GetDossiersDto) {
    const {
      page = 1,
      limit = 10,
      search,
      startDate,
      endDate,
      sort = 'DESC',
    } = query;

    const qb = this.dossierRepo
      .createQueryBuilder('d')
      .leftJoin('d.user', 'u')
      .where('u.id = :userId AND d.isArchived = false', { userId });

    if (search) {
      qb.andWhere(
        '(d.source ILIKE :search OR d.resume ILIKE :search OR d.priseEnCharge ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (startDate) qb.andWhere('d.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('d.createdAt <= :endDate', { endDate });

    qb.orderBy('d.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      items: plainToInstance(DossierMedicalResponseDto, items, {
        excludeExtraneousValues: true,
      }),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Liste paginée des dossiers d'un patient (sécurisé, hors archives)
   */
  async findByPatient(
    patientId: number,
    userId: number,
    query: GetDossiersDto,
  ) {
    const patient = await this.patientRepo.findOne({
      where: { id: patientId, user: { id: userId } },
    });
    if (!patient) throw new ForbiddenException('Accès interdit au patient');

    const {
      page = 1,
      limit = 10,
      search,
      startDate,
      endDate,
      sort = 'DESC',
    } = query;

    const qb = this.dossierRepo
      .createQueryBuilder('d')
      .where('d.patientId = :patientId AND d.isArchived = false', {
        patientId,
      });

    if (search) {
      qb.andWhere(
        '(d.source ILIKE :search OR d.resume ILIKE :search OR d.priseEnCharge ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (startDate) qb.andWhere('d.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('d.createdAt <= :endDate', { endDate });

    qb.orderBy('d.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      items: plainToInstance(DossierMedicalResponseDto, items, {
        excludeExtraneousValues: true,
      }),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Détail d'un dossier pour un utilisateur (hors archives)
   */
  async findOneSecure(id: number, userId: number) {
    // Cache key includes userId to prevent cross-tenant cache reads
    const ck = `dossier:${id}:user:${userId}`;
    const cached = await this.cacheManager.get(ck);
    if (cached) return cached;

    const dossier = await this.dossierRepo.findOne({
      where: { id, user: { id: userId }, isArchived: false },
      relations: ['patient'],
    });
    if (!dossier) throw new NotFoundException('Dossier médical introuvable');

    const result = {
      message: 'Détail du dossier médical',
      data: plainToInstance(DossierMedicalResponseDto, dossier, {
        excludeExtraneousValues: true,
      }),
    };
    await this.cacheManager.set(ck, result, 120_000); // 2 min
    return result;
  }

  /**
   * Archiver (soft delete) un dossier médical
   */
  async remove(id: number, userId: number) {
    const dossier = await this.dossierRepo.findOne({
      where: { id, user: { id: userId } },
      relations: ['patient'],
    });
    if (!dossier) throw new NotFoundException('Dossier médical introuvable');

    dossier.isArchived = true;
    await this.dossierRepo.save(dossier);
    await this.cacheManager.del(`dossier:${id}:user:${userId}`);
    await this.cacheManager.del(`dossiers:user:${dossier.user?.id ?? userId}`);
    await this.cacheManager.del(`dossiers:patient:${dossier.patient?.id}`);
    return { message: 'Dossier médical archivé avec succès' };
  }

  /**
   * Méthodes internes pour usage IA, Examens, etc.
   * ⚠️ ATTENTION: Cette méthode est utilisée en interne par d'autres services
   * qui ont déjà vérifié le tenant. Pour un usage externe, utiliser findOneSecure().
   *
   * Pour plus de sécurité, on pourrait ajouter un paramètre userId optionnel :
   * async findOne(id: number, userId?: number): Promise<DossierMedical>
   */
  async findOne(id: number): Promise<DossierMedical> {
    const dossier = await this.dossierRepo.findOne({
      where: { id },
      relations: ['user', 'patient'], // ✅ Charger les relations pour vérification si nécessaire
    });
    if (!dossier) throw new NotFoundException('Dossier médical introuvable');
    return dossier;
  }

  async save(dossier: DossierMedical) {
    return this.dossierRepo.save(dossier);
  }

  async exportDossiers(
    userId: number,
    query: GetDossiersDto,
    format: 'csv' | 'pdf',
  ): Promise<Buffer> {
    const {
      page = 1,
      limit = 1000,
      search,
      startDate,
      endDate,
      sort = 'DESC',
    } = query;

    const qb = this.dossierRepo
      .createQueryBuilder('d')
      .leftJoinAndSelect('d.patient', 'patient')
      .leftJoin('d.user', 'u')
      .where('u.id = :userId AND d.isArchived = false', { userId });

    if (search) {
      qb.andWhere(
        '(d.source ILIKE :search OR d.resume ILIKE :search OR d.priseEnCharge ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (startDate) qb.andWhere('d.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('d.createdAt <= :endDate', { endDate });

    qb.orderBy('d.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const dossiers = await qb.getMany();

    // Prépare les données pour l'export (sélectionne et formate les colonnes)
    const items = dossiers.map((d) => ({
      id: d.id,
      patient: d.patient ? `${d.patient.firstName} ${d.patient.lastName}` : '',
      typeSource: d.typeSource,
      source: d.source,
      resume: d.resume,
      priseEnCharge: d.priseEnCharge || '',
      ordonnance: Array.isArray(d.ordonnance)
        ? d.ordonnance.map((o) => o.nom).join(' / ')
        : '',
      diagnosticsConfirmes: Array.isArray(d.diagnosticsConfirmes)
        ? d.diagnosticsConfirmes.join(' / ')
        : '',
      examensSignificatifs: Array.isArray(d.examensSignificatifs)
        ? d.examensSignificatifs.join(' / ')
        : '',
      createdAt: d.createdAt.toISOString().slice(0, 10),
    }));

    if (format === 'csv') {
      const fields = [
        'id',
        'patient',
        'typeSource',
        'source',
        'resume',
        'priseEnCharge',
        'ordonnance',
        'diagnosticsConfirmes',
        'examensSignificatifs',
        'createdAt',
      ];
      const csv = json2csv(items, { fields });
      return Buffer.from(csv);
    }

    // Export PDF
    const doc = new PDFDocument();
    const chunks: Uint8Array[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc
      .fontSize(18)
      .text('Export Dossiers Médicaux', { align: 'center' })
      .moveDown();

    items.forEach((item, i) => {
      doc.fontSize(11);
      doc.text(`Dossier #${item.id}`);
      doc.text(`Patient : ${item.patient}`);
      doc.text(`Type : ${item.typeSource}`);
      doc.text(`Source : ${item.source}`);
      doc.text(`Résumé : ${item.resume}`);
      doc.text(`Prise en charge : ${item.priseEnCharge}`);
      doc.text(`Ordonnance : ${item.ordonnance}`);
      doc.text(`Diagnostics confirmés : ${item.diagnosticsConfirmes}`);
      doc.text(`Examens significatifs : ${item.examensSignificatifs}`);
      doc.text(`Date création : ${item.createdAt}`);
      doc.moveDown();
      if (i < items.length - 1) doc.moveDown();
    });

    doc.end();
    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }
}
