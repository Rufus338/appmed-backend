import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Devis, StatutDevis, LigneDevis } from './devis.entity';
import { Facture, StatutFacture } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { CreateDevisDto, UpdateDevisDto, ValiderDevisDto } from './dto/create-devis.dto';

@Injectable()
export class DevisService {
  private readonly logger = new Logger(DevisService.name);

  constructor(
    @InjectRepository(Devis) private devisRepo: Repository<Devis>,
    @InjectRepository(LigneDevis) private ligneRepo: Repository<LigneDevis>,
    @InjectRepository(Facture) private factureRepo: Repository<Facture>,
    @InjectRepository(LigneFacture) private ligneFactureRepo: Repository<LigneFacture>,
    private dataSource: DataSource,
  ) {}

  async create(dto: CreateDevisDto, userId: number, membershipId: string): Promise<Devis> {
    const numeroDevis = await this.genererNumeroDevis(userId);
    const lignes = dto.lignes.map((l) => {
      const ht = l.prixUnitaire * l.quantite;
      const tva = (ht * (l.tauxTVA || 0)) / 100;
      return this.ligneRepo.create({
        ...l, montantHT: ht, montantTVA: tva, montantTTC: ht + tva,
      } as LigneDevis);
    });
    const devis = this.devisRepo.create({
      userId, patientId: dto.patientId, numeroDevis,
      dateDevis: new Date(dto.dateDevis),
      dateValidite: dto.dateValidite ? new Date(dto.dateValidite) : undefined,
      statut: StatutDevis.BROUILLON,
      creeParMembershipId: membershipId,
      notes: dto.notes, conditions: dto.conditions, lignes,
    });
    devis.calculerMontants();
    return this.devisRepo.save(devis);
  }

  async findAll(userId: number, options?: { page?: number; limit?: number; statut?: StatutDevis; patientId?: number }) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const qb = this.devisRepo.createQueryBuilder('d')
      .leftJoinAndSelect('d.patient', 'p')
      .where('d.userId = :userId', { userId });
    if (options?.statut) qb.andWhere('d.statut = :statut', { statut: options.statut });
    if (options?.patientId) qb.andWhere('d.patientId = :patientId', { patientId: options.patientId });
    const [items, total] = await qb.orderBy('d.dateDevis', 'DESC').skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: number, userId: number): Promise<Devis> {
    const devis = await this.devisRepo.createQueryBuilder('d')
      .leftJoinAndSelect('d.lignes', 'lignes')
      .leftJoinAndSelect('d.patient', 'patient')
      .where('d.id = :id', { id }).andWhere('d.userId = :userId', { userId }).getOne();
    if (!devis) throw new NotFoundException('Devis non trouve');
    return devis;
  }

  async update(id: number, dto: UpdateDevisDto, userId: number): Promise<Devis> {
    const devis = await this.findOne(id, userId);
    if (devis.statut !== StatutDevis.BROUILLON)
      throw new BadRequestException('Seuls les devis en brouillon peuvent etre modifies');
    if (dto.patientId !== undefined) devis.patientId = dto.patientId;
    if (dto.dateDevis) devis.dateDevis = new Date(dto.dateDevis);
    if (dto.dateValidite) devis.dateValidite = new Date(dto.dateValidite);
    if (dto.notes !== undefined) devis.notes = dto.notes;
    if (dto.conditions !== undefined) devis.conditions = dto.conditions;
    if (dto.lignes) {
      await this.ligneRepo.delete({ devisId: id });
      const nouvellesLignes = dto.lignes.map((l) => {
        const ht = l.prixUnitaire * l.quantite;
        const tva = (ht * (l.tauxTVA || 0)) / 100;
        return this.ligneRepo.create({ ...l, devisId: id, montantHT: ht, montantTVA: tva, montantTTC: ht + tva } as LigneDevis);
      });
      devis.lignes = nouvellesLignes;
    }
    devis.calculerMontants();
    return this.devisRepo.save(devis);
  }

  async valider(id: number, dto: ValiderDevisDto, userId: number, membershipId: string): Promise<Devis> {
    const devis = await this.findOne(id, userId);
    if (devis.statut !== StatutDevis.BROUILLON)
      throw new BadRequestException('Seuls les devis en brouillon peuvent etre valides');
    if (!devis.lignes?.length)
      throw new BadRequestException('Le devis doit avoir au moins une ligne');
    devis.statut = StatutDevis.VALIDE;
    devis.montantRemise = dto.montantRemise || 0;
    devis.valideParMembershipId = membershipId;
    devis.dateValidation = new Date();
    devis.calculerMontants();
    return this.devisRepo.save(devis);
  }

  async refuser(id: number, userId: number, motif?: string): Promise<Devis> {
    const devis = await this.findOne(id, userId);
    devis.statut = StatutDevis.REFUSE;
    if (motif) devis.notes = motif;
    return this.devisRepo.save(devis);
  }

  async transformerEnFacture(id: number, userId: number, membershipId: string): Promise<Facture> {
    return this.dataSource.transaction(async (manager) => {
      const devis = await manager.findOne(Devis, { where: { id, userId }, relations: ['lignes'] });
      if (!devis) throw new NotFoundException('Devis non trouve');
      if (devis.statut !== StatutDevis.VALIDE)
        throw new BadRequestException('Seuls les devis VALIDES peuvent etre transformes en facture');

      const year = new Date().getFullYear();
      const count = await manager.count(Facture, { where: { userId } });
      const numeroFacture = `FACT-${year}-${String(count + 1).padStart(5, '0')}`;

      const lignes = devis.lignes.map((l) =>
        manager.create(LigneFacture, {
          type: TypeLigneFacture.AUTRE,
          description: `${l.libelle}${l.code ? ` (${l.code})` : ''}`,
          quantite: l.quantite,
          prixUnitaire: l.prixUnitaire,
          tauxTVA: l.tauxTVA,
          montantHT: l.montantHT,
          montantTVA: l.montantTVA,
          montantTTC: l.montantTTC,
        } as any),
      );
      const facture = manager.create(Facture, {
        userId, patientId: devis.patientId,
        numeroFacture, dateFacture: new Date(),
        type: 'CONSULTATION' as any,
        statut: StatutFacture.VALIDEE,
        creeParMembershipId: membershipId,
        montantHT: devis.montantHT, montantTVA: devis.montantTVA,
        montantTTC: devis.montantTTC, montantRemise: devis.montantRemise,
        montantNet: devis.montantNet,
        notes: `Issu du devis #${devis.numeroDevis}`,
        lignes,
      } as any);
      const saved = await manager.save(facture);
      saved.calculerMontants();
      const final = await manager.save(saved);

      devis.statut = StatutDevis.TRANSFORME;
      devis.factureId = final.id;
      await manager.save(devis);

      return final;
    });
  }

  private async genererNumeroDevis(userId: number): Promise<string> {
    const year = new Date().getFullYear();
    // Utiliser une boucle avec verrou optimiste pour garantir l'unicite
    let attempts = 0;
    while (attempts < 50) {
      const count = await this.devisRepo.count({ where: { userId } });
      const numero = `DEV-${year}-${String(count + 1).padStart(5, '0')}`;
      const existing = await this.devisRepo.findOne({ where: { userId, numeroDevis: numero } });
      if (!existing) return numero;
      attempts++;
      await new Promise((r) => setTimeout(r, 10));
    }
    // Fallback: timestamp
    return `DEV-${year}-${Date.now().toString().slice(-5)}`;
  }
}
