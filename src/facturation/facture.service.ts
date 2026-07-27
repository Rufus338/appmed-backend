import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Facture, StatutFacture, TypeFacture } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { Paiement } from './paiement.entity';
import { Remise } from './remise.entity';
import { CreateFactureDto } from './dto/create-facture.dto';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import PDFDocument from 'pdfkit';

@Injectable()
export class FactureService {
  private readonly logger = new Logger(FactureService.name);

  constructor(
    @InjectRepository(Facture) private factureRepo: Repository<Facture>,
    @InjectRepository(LigneFacture) private ligneRepo: Repository<LigneFacture>,
    @InjectRepository(Paiement) private paiementRepo: Repository<Paiement>,
    @InjectRepository(Remise) private remiseRepo: Repository<Remise>,
    private dataSource: DataSource,
    private auditService: AuditService,
  ) {}

  async create(dto: CreateFactureDto, userId: number, membershipId: string): Promise<Facture> {
    const numeroFacture = await this.genererNumero(userId);
    return this.dataSource.transaction(async (manager) => {
      const lignes = dto.lignes.map((l) => {
        const ht = l.prixUnitaire * l.quantite;
        const tva = (ht * (l.tauxTVA || 0)) / 100;
        return manager.create(LigneFacture, { ...l, montantHT: ht, montantTVA: tva, montantTTC: ht + tva } as any);
      });
      const facture = manager.create(Facture, { ...dto, userId, creeParMembershipId: membershipId, numeroFacture, statut: StatutFacture.BROUILLON, lignes } as any);
      const saved = await manager.save(facture);
      saved.calculerMontants();
      const final = await manager.save(saved);
      this.auditService.logAsync({ userId, membershipId, action: AuditAction.CREATE, resourceType: AuditResourceType.FACTURE, resourceId: final.id, endpoint: '/facturation/factures', httpMethod: 'POST', metadata: { numeroFacture: final.numeroFacture, total: final.montantNet }, success: true, containsSensitiveData: true }).catch((e) => this.logger.error('Audit echoue', e));
      return final;
    });
  }

  async findAll(userId: number, page = 1, limit = 10, patientId?: number, statut?: StatutFacture) {
    const qb = this.factureRepo.createQueryBuilder('facture').leftJoinAndSelect('facture.patient', 'patient').where('facture.userId = :userId', { userId });
    if (patientId) qb.andWhere('facture.patientId = :patientId', { patientId });
    if (statut) qb.andWhere('facture.statut = :statut', { statut });
    const [items, total] = await qb.skip((page - 1) * limit).take(limit).orderBy('facture.dateFacture', 'DESC').getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: number, userId: number): Promise<Facture> {
    const f = await this.factureRepo.createQueryBuilder('facture')
      .leftJoinAndSelect('facture.lignes', 'lignes').leftJoinAndSelect('facture.paiements', 'paiements')
      .leftJoinAndSelect('facture.remises', 'remises').leftJoinAndSelect('facture.assurance', 'assurance')
      .leftJoinAndSelect('facture.patient', 'patient').leftJoinAndSelect('facture.consultation', 'consultation')
      .leftJoinAndSelect('facture.hospitalization', 'hospitalization')
      .where('facture.id = :id', { id }).andWhere('facture.userId = :userId', { userId }).getOne();
    if (!f) throw new NotFoundException('Facture non trouvee');
    return f;
  }

  async update(id: number, dto: Partial<CreateFactureDto>, userId: number, membershipId: string, staffRole: StaffRole): Promise<Facture> {
    const facture = await this.findOne(id, userId);
    if (facture.statut !== StatutFacture.BROUILLON) throw new BadRequestException('Seules les factures en brouillon peuvent etre modifiees');
    if (facture.creeParMembershipId && facture.creeParMembershipId !== membershipId && staffRole !== StaffRole.ADMIN_HOPITAL)
      throw new ForbiddenException('Vous ne pouvez modifier que les factures que vous avez creees');
    return this.dataSource.transaction(async (manager) => {
      if (dto.lignes) {
        await manager.delete(LigneFacture, { factureId: id });
        facture.lignes = dto.lignes!.map((l) => {
          const ht = l.prixUnitaire * l.quantite; const tva = (ht * (l.tauxTVA || 0)) / 100;
          return manager.create(LigneFacture, { ...l, factureId: id, montantHT: ht, montantTVA: tva, montantTTC: ht + tva } as any);
        });
      }
      if (dto.patientId) facture.patientId = dto.patientId;
      if (dto.dateFacture) facture.dateFacture = typeof dto.dateFacture === 'string' ? new Date(dto.dateFacture) : dto.dateFacture;
      if (dto.dateEcheance) facture.dateEcheance = typeof dto.dateEcheance === 'string' ? new Date(dto.dateEcheance) : dto.dateEcheance;
      if (dto.notes) facture.notes = dto.notes;
      facture.calculerMontants();
      return manager.save(facture);
    });
  }

  async delete(id: number, userId: number, membershipId: string, staffRole: StaffRole): Promise<void> {
    if (staffRole !== StaffRole.ADMIN_HOPITAL) throw new ForbiddenException('Seul l admin peut supprimer une facture');
    const facture = await this.findOne(id, userId);
    if (facture.statut !== StatutFacture.BROUILLON) throw new BadRequestException('Seules les factures en brouillon peuvent etre supprimees');
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(LigneFacture, { factureId: id });
      await manager.remove(facture);
    });
  }

  async valider(id: number, userId: number, membershipId: string): Promise<Facture> {
    const facture = await this.findOne(id, userId);
    if (facture.statut !== StatutFacture.BROUILLON) throw new BadRequestException('Seules les factures en brouillon peuvent etre validees');
    if (!facture.lignes?.length) throw new BadRequestException('Une facture doit avoir au moins une ligne');
    facture.statut = StatutFacture.VALIDEE;
    facture.valideeParMembershipId = membershipId;
    facture.dateValidation = new Date();
    return this.factureRepo.save(facture);
  }

  async genererPDF(id: number, userId: number): Promise<Buffer> {
    const facture = await this.findOne(id, userId);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers: Buffer[] = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);
      doc.fontSize(20).text('FACTURE', { align: 'center' });
      doc.moveDown().fontSize(12).text(`N ${facture.numeroFacture}`, { align: 'center' }).moveDown(2);
      doc.fontSize(14).text('INFORMATIONS CLIENT', { underline: true }).moveDown(0.5).fontSize(10);
      if (facture.patient) {
        doc.text(`Nom: ${facture.patient.firstName} ${facture.patient.lastName}`);
        if (facture.patient.phone) doc.text(`Tel: ${facture.patient.phone}`);
      }
      doc.moveDown().fontSize(14).text('DETAIL DES PRESTATIONS', { underline: true }).moveDown(0.5);
      let y = doc.y;
      doc.fontSize(9).font('Helvetica-Bold');
      doc.text('Description', 50, y); doc.text('Qte', 300, y); doc.text('PU', 350, y); doc.text('Total TTC', 450, y, { width: 100, align: 'right' });
      y += 20;
      doc.moveTo(50, y).lineTo(550, y).stroke(); y += 5;
      doc.font('Helvetica').fontSize(9);
      (facture.lignes || []).forEach((l) => {
        if (y > 700) { doc.addPage(); y = 50; }
        doc.text(l.description, 50, y, { width: 240 }); doc.text(String(l.quantite), 300, y);
        doc.text(`${l.prixUnitaire} FC`, 350, y); doc.text(`${l.montantTTC} FC`, 450, y, { width: 100, align: 'right' });
        y += 20;
      });
      y += 10; doc.moveTo(50, y).lineTo(550, y).stroke(); y += 15;
      doc.fontSize(10);
      doc.text(`Montant HT: ${facture.montantHT} FC`, 400, y, { width: 150, align: 'right' }); y += 15;
      doc.text(`TVA: ${facture.montantTVA} FC`, 400, y, { width: 150, align: 'right' }); y += 15;
      doc.text(`Montant TTC: ${facture.montantTTC} FC`, 400, y, { width: 150, align: 'right' }); y += 15;
      if (facture.montantRemise > 0) { doc.text(`Remises: -${facture.montantRemise} FC`, 400, y, { width: 150, align: 'right' }); y += 15; }
      doc.fontSize(12).font('Helvetica-Bold');
      doc.text(`Net: ${facture.montantNet} FC`, 400, y, { width: 150, align: 'right' }); y += 20;
      doc.fontSize(10).font('Helvetica');
      doc.text(`Paye: ${facture.montantPaye} FC`, 400, y, { width: 150, align: 'right' }); y += 15;
      doc.fontSize(11).font('Helvetica-Bold').fillColor(facture.montantRestant > 0 ? 'red' : 'green');
      doc.text(`Reste: ${facture.montantRestant} FC`, 400, y, { width: 150, align: 'right' });
      if (facture.notes) { y += 30; doc.fontSize(10).font('Helvetica').text('Notes:', 50, y); y += 15; doc.text(facture.notes, 50, y, { width: 500 }); }
      doc.fontSize(8).font('Helvetica').text(`Edite le ${new Date().toLocaleDateString('fr-FR')}`, 50, doc.page.height - 30, { align: 'center', width: 500 });
      doc.end();
    });
  }

  async genererNumero(userId: number): Promise<string> {
    const year = new Date().getFullYear();
    const start = new Date(year, 0, 1); const end = new Date(year, 11, 31);
    let attempts = 0;
    while (attempts < 100) {
      const count = await this.factureRepo.count({ where: { userId, dateFacture: require('typeorm').Between(start, end) } as any });
      const num = `FACT-${year}-${String(count + 1).padStart(5, '0')}`;
      const existing = await this.factureRepo.findOne({ where: { numeroFacture: num, userId } as any });
      if (!existing) return num;
      attempts++; await new Promise((r) => setTimeout(r, 10));
    }
    return `FACT-${year}-${String(Date.now()).slice(-5)}`;
  }
}
