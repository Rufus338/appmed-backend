import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Examen } from './examens.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedicalService } from '../dossier-medical/dossier-medical.service';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { CreateExamenDto } from './dto/create-examen.dto';
import { UpdateExamenDto } from './dto/update-examen.dto';
import { ValiderExamenDto } from './dto/valider-examen.dto';
import { GetExamensDto } from './dto/get-examens.dto';
import * as fs from 'fs';
import PDFDocument from 'pdfkit';
import { parse } from 'json2csv';
import { plainToInstance } from 'class-transformer';
import { ExamensResponseDto } from './dto/examen-response.dto';

// Fonction utilitaire pour découper un buffer en chunks
function chunks(buffer: Buffer, size: number): Buffer[] {
  const result: Buffer[] = [];
  let offset = 0;
  while (offset < buffer.length) {
    result.push(buffer.slice(offset, offset + size));
    offset += size;
  }
  return result;
}

@Injectable()
export class ExamenService {
  constructor(
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    private readonly dossierMedicalService: DossierMedicalService,
  ) {}

  async create(dto: CreateExamenDto, userId: number) {
    const consultation = await this.consultationRepo.findOne({
      where: { id: dto.consultationId, patient: { user: { id: userId } } },
      relations: ['patient', 'patient.user'],
    });
    if (!consultation) throw new NotFoundException('Consultation non trouvée');

    const examen = this.examenRepo.create({
      consultation,
      type: dto.type,
      nature: dto.nature,
      elementRecherche: dto.elementRecherche,
      description: dto.description,
      resultats: dto.resultats,
      fichier: dto.fichier,
    });
    const saved = await this.examenRepo.save(examen);
    return plainToInstance(ExamensResponseDto, saved, {
      excludeExtraneousValues: true,
    });
  }

  async getExamenById(id: number, userId: number) {
    const examen = await this.examenRepo.findOne({
      where: { id },
      relations: [
        'consultation',
        'consultation.patient',
        'consultation.patient.user',
      ],
    });
    if (!examen) throw new NotFoundException('Examen introuvable');
    if (examen.consultation.patient.user.id !== userId)
      throw new ForbiddenException('Accès refusé');
    return examen;
  }

  async validerExamen(id: number, userId: number, dto: ValiderExamenDto) {
    const examen = await this.getExamenById(id, userId);
    if (examen.isValidated) {
      return { message: 'Examen déjà validé.' };
    }

    examen.diagnosticsConfirmes = dto.diagnosticsConfirmes ?? [];
    examen.priseEnChargeManuelle = dto.priseEnChargeManuelle ?? '';
    examen.ordonnanceValidee = dto.ordonnanceValidee ?? [];
    examen.examensComplementairesValides =
      dto.examensComplementairesValides ?? [];
    examen.isValidated = true;
    await this.examenRepo.save(examen);

    const dossierDto = {
      patientId: examen.consultation.patient.id,
      typeSource: 'Examen',
      source: `Examen ${examen.type} - ${examen.nature} (${examen.elementRecherche})`,
      resume: [
        examen.interpretationIA?.resume ?? '',
        '\n\n🧠 Diagnostics confirmés :\n',
        (examen.diagnosticsConfirmes ?? []).join(' / '),
        '\n\n📝 Résultats :\n',
        examen.resultats ?? '',
      ].join('\n'),
      priseEnCharge: examen.priseEnChargeManuelle,
      ordonnance: (examen.ordonnanceValidee ?? []).map((med: any) => ({
        ...med,
        dosage: med.dose, // Ajoute la propriété 'dosage' attendue par MedicamentDto
      })),
      diagnosticsConfirmes: examen.diagnosticsConfirmes ?? [],
      examensComplementairesValides: examen.examensComplementairesValides ?? [],
    };
    await this.dossierMedicalService.create(dossierDto, userId);

    return {
      message: 'Examen validé avec succès et injecté dans le dossier médical.',
    };
  }

  async updateInterpretation(id: number, userId: number, interpretation: any) {
    const examen = await this.getExamenById(id, userId);
    examen.interpretationIA = interpretation;
    await this.examenRepo.save(examen);
    return { message: 'Interprétation IA mise à jour.' };
  }

  async update(id: number, userId: number, dto: UpdateExamenDto) {
    const examen = await this.getExamenById(id, userId);

    // Mapping manuel pour éviter les effets de bord de Object.assign
    if (dto.type !== undefined) examen.type = dto.type;
    if (dto.nature !== undefined) examen.nature = dto.nature;
    if (dto.elementRecherche !== undefined)
      examen.elementRecherche = dto.elementRecherche;
    if (dto.description !== undefined) examen.description = dto.description;
    if (dto.resultats !== undefined) examen.resultats = dto.resultats;
    if (dto.fichier !== undefined) examen.fichier = dto.fichier;

    await this.examenRepo.save(examen);
    return plainToInstance(ExamensResponseDto, examen, {
      excludeExtraneousValues: true,
    });
  }

  async findByUser(userId: number, dto: GetExamensDto) {
    const { page = 1, limit = 10, search, type, nature, sort = 'DESC' } = dto;
    const qb = this.examenRepo
      .createQueryBuilder('examen')
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .where('patient.userId = :userId', { userId });
    if (search) {
      qb.andWhere(
        '(examen.resultats ILIKE :search OR examen.elementRecherche ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (type) qb.andWhere('examen.type = :type', { type });
    if (nature) qb.andWhere('examen.nature = :nature', { nature });
    qb.orderBy('examen.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      message: 'Examens paginés pour l'utilisateur',
      total,
      page,
      limit,
      data: plainToInstance(ExamensResponseDto, items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async findByPatient(patientId: number, userId: number, dto: GetExamensDto) {
    const { page = 1, limit = 10, search, type, nature, sort = 'DESC' } = dto;
    const qb = this.examenRepo
      .createQueryBuilder('examen')
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .where('patient.id = :patientId AND patient.userId = :userId', {
        patientId,
        userId,
      });
    if (search) {
      qb.andWhere(
        '(examen.resultats ILIKE :search OR examen.elementRecherche ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (type) qb.andWhere('examen.type = :type', { type });
    if (nature) qb.andWhere('examen.nature = :nature', { nature });
    qb.orderBy('examen.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      message: 'Examens paginés du patient',
      total,
      page,
      limit,
      data: plainToInstance(ExamensResponseDto, items, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async getExamenFile(id: number, userId: number) {
    const examen = await this.getExamenById(id, userId);
    if (!examen.fichier) {
      throw new NotFoundException('Aucun fichier associé à cet examen.');
    }
    const stats = fs.statSync(examen.fichier);
    if (stats.size > 5 * 1024 * 1024) {
      throw new ForbiddenException('Fichier trop volumineux (>5 Mo).');
    }
    return { filePath: examen.fichier };
  }

  async exportExamens(
    userId: number,
    dto: GetExamensDto,
    format: 'csv' | 'pdf',
  ) {
    const { data } = await this.findByUser(userId, dto);
    const examens = data as ExamensResponseDto[];

    if (format === 'csv') {
      const fields = [
        'id',
        'type',
        'nature',
        'elementRecherche',
        'resultats',
        'diagnosticsConfirmes',
        'priseEnChargeManuelle',
        'isValidated',
        'createdAt',
      ];
      const data = examens.map((e) => ({
        ...e,
        diagnosticsConfirmes: Array.isArray(e.diagnosticsConfirmes)
          ? e.diagnosticsConfirmes.join(' / ')
          : e.diagnosticsConfirmes || '',
      }));
      const csv = parse(data, { fields });
      return Buffer.from(csv);
    }

    // PDF export
    const doc = new PDFDocument();
    const buffers: Buffer[] = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    for (const e of examens) {
      doc
        .fontSize(12)
        .text(`ID: ${e.id}`)
        .text(`Type: ${e.type}`)
        .text(`Nature: ${e.nature}`)
        .text(`Élément recherché: ${e.elementRecherche}`)
        .text(`Résultats: ${e.resultats || 'N/A'}`)
        .text(
          `Diagnostics confirmés: ${
            Array.isArray(e.diagnosticsConfirmes)
              ? e.diagnosticsConfirmes.join(' / ')
              : e.diagnosticsConfirmes || 'N/A'
          }`,
        )
        .text(`Prise en charge: ${e.priseEnChargeManuelle || 'N/A'}`)
        .text(`Validé: ${e.isValidated ? 'Oui' : 'Non'}`)
        .moveDown();
    }
    doc.end();
    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(buffers)));
    });
  }
  async findAll() {
    return this.examenRepo.find();
  }
}
