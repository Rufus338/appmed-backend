import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Dispensation, StatutDispensation } from '../dispensation.entity';
import { LigneDispensation } from '../ligne-dispensation.entity';
import { Stock } from '../stock.entity';
import { CreateDispensationDto } from '../dto/create-dispensation.dto';
import { DispenserDto } from '../dto/dispenser.dto';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';

@Injectable()
export class DispensationService {
  private readonly logger = new Logger(DispensationService.name);

  constructor(
    @InjectRepository(Dispensation) private readonly dispensationRepo: Repository<Dispensation>,
    @InjectRepository(LigneDispensation) private readonly ligneRepo: Repository<LigneDispensation>,
    @InjectRepository(Stock) private readonly stockRepo: Repository<Stock>,
    @InjectRepository(Ordonnance) private readonly ordonnanceRepo: Repository<Ordonnance>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateDispensationDto, userId: number, membershipId: string): Promise<Dispensation> {
    let lignes: LigneDispensation[] = [];

    if (dto.ordonnanceId) {
      const ordo = await this.ordonnanceRepo.createQueryBuilder('o')
        .leftJoinAndSelect('o.consultation', 'c').leftJoinAndSelect('o.hospitalization', 'h')
        .where('o.id = :id', { id: dto.ordonnanceId }).getOne();
      if (!ordo) throw new NotFoundException('Ordonnance non trouvée');

      lignes = (ordo.medicaments || []).map((m: any) =>
        this.ligneRepo.create({ medicamentId: m.medicamentId || m.id, quantitePrescrite: m.quantite || 1, quantiteDispensée: 0, quantiteEnAttente: 0, posologie: m.posologie, duree: m.duree }));
    } else {
      lignes = (dto.lignes || []).map(l =>
        this.ligneRepo.create({ medicamentId: l.medicamentId, quantitePrescrite: l.quantitePrescrite, quantiteDispensée: 0, quantiteEnAttente: 0, posologie: l.posologie, duree: l.duree }));
    }

    const d = this.dispensationRepo.create({
      patientId: dto.patientId, ordonnanceId: dto.ordonnanceId, consultationId: dto.consultationId,
      hospitalizationId: dto.hospitalizationId, userId, dateDispensation: new Date(),
      statut: StatutDispensation.EN_ATTENTE, notes: dto.notes, lignes,
    });
    const saved = await this.dispensationRepo.save(d);

    try {
      this.eventEmitter.emit('dispensation.facturable', {
        dispensationId: saved.id,
        patientId: dto.patientId,
        userId,
        membershipId,
        lignes: (saved.lignes || []).map((l) => ({
          medicamentNom: l.medicament?.nom || `Medicament #${l.medicamentId}`,
          quantite: l.quantiteDispensée || l.quantitePrescrite,
          prixUnitaire: Number(l.prixUnitaire || 0),
        })),
      });
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation dispensation: ${eventErr.message}`);
    }

    return saved;
  }

  async dispenser(id: number, dto: DispenserDto, userId: number, membershipId: string): Promise<Dispensation> {
    return this.dataSource.transaction(async (manager) => {
      const d = await manager.findOne(Dispensation, { where: { id, userId }, relations: ['lignes', 'lignes.medicament'] });
      if (!d) throw new NotFoundException('Dispensation non trouvée');
      if (d.statut === StatutDispensation.COMPLETE) throw new Error('Déjà dispensée');

      for (const ligne of d.lignes || []) {
        ligne.quantiteDispensée = ligne.quantitePrescrite;
        await manager.save(ligne);

        const stock = await manager.findOne(Stock, { where: { medicamentId: ligne.medicamentId, userId } });
        if (stock) { stock.quantiteDisponible = Math.max(0, stock.quantiteDisponible - ligne.quantiteDispensée); await manager.save(stock); }
      }

      d.statut = StatutDispensation.COMPLETE;
      d.dispensateurMembershipId = membershipId;
      await manager.save(d);
      this.logger.log(`Dispensation #${id} complétée`);
      return d;
    });
  }

  async findAll(userId: number, filters?: any, page = 1, limit = 10) {
    const where: any = { userId };
    if (filters?.patientId) where.patientId = filters.patientId;
    if (filters?.statut) where.statut = filters.statut;
    const [items, total] = await this.dispensationRepo.findAndCount({ where, relations: ['patient'], skip: (page - 1) * limit, take: limit, order: { dateDispensation: 'DESC' } });
    return { items, total, page, limit };
  }

  async findOne(id: number, userId: number): Promise<Dispensation> {
    const d = await this.dispensationRepo.findOne({ where: { id, userId }, relations: ['patient', 'lignes', 'lignes.medicament'] });
    if (!d) throw new NotFoundException('Dispensation non trouvée');
    return d;
  }
}
