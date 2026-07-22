import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Stock } from '../stock.entity';
import { LotMedicament, StatutLot } from '../lot-medicament.entity';
import { MoreThan } from 'typeorm';

@Injectable()
export class StockService {
  private readonly logger = new Logger(StockService.name);

  constructor(
    @InjectRepository(Stock) private readonly stockRepo: Repository<Stock>,
    @InjectRepository(LotMedicament) private readonly lotRepo: Repository<LotMedicament>,
  ) {}

  async getStock(medicamentId: number, userId: number): Promise<Stock> {
    let stock = await this.stockRepo.createQueryBuilder('s')
      .leftJoinAndSelect('s.medicament', 'm')
      .where('s.medicamentId = :mid', { mid: medicamentId })
      .andWhere('s.userId = :uid', { uid: userId }).getOne();

    if (!stock) {
      stock = this.stockRepo.create({ medicamentId, userId, quantiteDisponible: 0, quantiteReservee: 0, quantiteEnCommande: 0 });
      stock = await this.stockRepo.save(stock);
    }
    return stock;
  }

  async getStocks(userId: number, opts?: { medicamentId?: number; page?: number; limit?: number; stockFaible?: boolean }) {
    const page = opts?.page || 1;
    const limit = opts?.limit || 10;
    const qb = this.stockRepo.createQueryBuilder('s')
      .leftJoinAndSelect('s.medicament', 'm')
      .where('s.userId = :uid', { uid: userId });

    if (opts?.medicamentId) qb.andWhere('s.medicamentId = :mid', { mid: opts.medicamentId });
    if (opts?.stockFaible) qb.andWhere('s.quantiteDisponible <= s.seuilMinimum');

    const [items, total] = await qb.skip((page - 1) * limit).take(limit).orderBy('m.nom', 'ASC').getManyAndCount();
    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getStocksFaibles(userId: number): Promise<Stock[]> {
    return this.stockRepo.createQueryBuilder('s').leftJoinAndSelect('s.medicament', 'm')
      .where('s.userId = :uid', { uid: userId })
      .andWhere('s.seuilMinimum IS NOT NULL')
      .andWhere('s.quantiteDisponible <= s.seuilMinimum')
      .orderBy('s.quantiteDisponible', 'ASC').getMany();
  }

  async getStats(userId: number) {
    const [totalMedicaments, stocksFaibles, ruptures] = await Promise.all([
      this.stockRepo.count({ where: { userId, quantiteDisponible: MoreThan(0) } }),
      this.stockRepo.createQueryBuilder('s').where('s.userId = :uid', { uid: userId }).andWhere('s.quantiteDisponible <= s.seuilMinimum').andWhere('s.seuilMinimum IS NOT NULL').getCount(),
      this.stockRepo.count({ where: { userId, quantiteDisponible: 0 } }),
    ]);
    const lots = await this.lotRepo.find({ where: { userId, statut: StatutLot.ACTIF, quantiteDisponible: MoreThan(0) }, relations: ['medicament'], take: 10, order: { quantiteDisponible: 'DESC' } });
    return { totalMedicaments, stocksFaibles, ruptures, topLots: lots.map(l => ({ nom: l.medicament?.nom, lot: l.numeroLot, quantite: l.quantiteDisponible })) };
  }
}
