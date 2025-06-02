import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ordonnance } from './ordonnance.entity';
import { CreateOrdonnanceDto } from './dto/create-ordonnance.dto';
import { UpdateOrdonnanceDto } from './dto/update-ordonnance.dto';
import { OrdonnanceResponseDto } from './dto/ordonnance-response.dto';
import { plainToInstance } from 'class-transformer';
import PDFDocument from 'pdfkit';
import { Parser as Json2csvParser } from 'json2csv';

@Injectable()
export class OrdonnanceService {
  constructor(
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
  ) {}

  /** 🧾 Lister les ordonnances d'une consultation */
  async getOrdonnancesByConsultationId(
    consultationId: number,
    userId: number,
  ): Promise<{ message: string; data: OrdonnanceResponseDto[] }> {
    // Vérifier l'accès utilisateur via la consultation associée
    const ordonnanceExists = await this.ordonnanceRepo.findOne({
      where: {
        consultation: { id: consultationId, patient: { user: { id: userId } } },
      },
    });
    if (!ordonnanceExists) {
      throw new NotFoundException('Consultation non trouvée ou accès interdit');
    }
    // Récupérer toutes les ordonnances liées
    const ordonnances = await this.ordonnanceRepo.find({
      where: { consultation: { id: consultationId } },
      relations: ['consultation'],
    });
    const dtoData = plainToInstance(OrdonnanceResponseDto, ordonnances, {
      excludeExtraneousValues: true,
    });
    return { message: 'Ordonnances liées à la consultation', data: dtoData };
  }

  /** 📑 Export CSV des ordonnances d'une consultation */
  async exportCsvByConsultation(
    consultationId: number,
    userId: number,
  ): Promise<Buffer> {
    const { data } = await this.getOrdonnancesByConsultationId(
      consultationId,
      userId,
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
  ): Promise<Buffer> {
    const { data } = await this.getOrdonnancesByConsultationId(
      consultationId,
      userId,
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
          `${i + 1}. ${m.nom} - ${m.forme} - ${m.dose} - ${m.frequence} - ${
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

  /** ➕ Créer une nouvelle ordonnance */
  async create(
    createDto: CreateOrdonnanceDto,
    userId: number,
  ): Promise<OrdonnanceResponseDto> {
    // logiques de validation et d'association à la consultation/user
    const ordonnance = this.ordonnanceRepo.create(createDto);
    const saved = await this.ordonnanceRepo.save(ordonnance);
    return plainToInstance(OrdonnanceResponseDto, saved, {
      excludeExtraneousValues: true,
    });
  }

  /** 🔄 Mettre à jour une ordonnance */
  async update(
    id: number,
    updateDto: UpdateOrdonnanceDto,
    userId: number,
  ): Promise<OrdonnanceResponseDto> {
    const ordonnance = await this.ordonnanceRepo.findOne({ where: { id } });
    if (!ordonnance) throw new NotFoundException('Ordonnance introuvable');
    Object.assign(ordonnance, updateDto);
    const updated = await this.ordonnanceRepo.save(ordonnance);
    return plainToInstance(OrdonnanceResponseDto, updated, {
      excludeExtraneousValues: true,
    });
  }

  /** 🗑 Supprimer une ordonnance */
  async remove(id: number, userId: number): Promise<void> {
    const result = await this.ordonnanceRepo.delete(id);
    if (!result.affected) throw new NotFoundException('Ordonnance introuvable');
  }
}
