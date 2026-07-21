import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { AlerteStock, TypeAlerte } from '../alerte-stock.entity';
import { LotMedicament, StatutLot } from '../lot-medicament.entity';
import { Stock } from '../stock.entity';
import { Medicament } from '../medicament.entity';

/**
 * AlertePharmacieService — Génération automatique d'alertes.
 *
 * Alertes générées :
 * - STOCK_FAIBLE : quantité disponible ≤ seuilMinimum
 * - PEREMPTION_PROCHAINE : lot périme dans moins de 30 jours
 * - RUPTURE : quantité disponible = 0
 * - LOT_RAPPELE : lot marqué comme rappelé
 */
@Injectable()
export class AlertePharmacieService {
  private readonly logger = new Logger(AlertePharmacieService.name);

  constructor(
    @InjectRepository(AlerteStock)
    private readonly alerteRepo: Repository<AlerteStock>,
    @InjectRepository(LotMedicament)
    private readonly lotRepo: Repository<LotMedicament>,
    @InjectRepository(Stock)
    private readonly stockRepo: Repository<Stock>,
    @InjectRepository(Medicament)
    private readonly medicamentRepo: Repository<Medicament>,
  ) {}

  async getAlertes(
    userId: number,
    acquittee?: boolean,
    page: number = 1,
    limit: number = 20,
  ): Promise<{ items: AlerteStock[]; total: number; page: number; limit: number }> {
    const where: any = { userId };
    if (acquittee !== undefined) where.acquittee = acquittee;
    const skip = (page - 1) * limit;

    const [items, total] = await this.alerteRepo.findAndCount({
      where,
      relations: ['medicament', 'depot'],
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return { items, total, page, limit };
  }

  async acquitterAlerte(
    id: number,
    userId: number,
    membershipId: string,
  ): Promise<AlerteStock> {
    const alerte = await this.alerteRepo.findOne({ where: { id, userId } });
    if (!alerte) throw new Error('Alerte non trouvée');

    alerte.acquittee = true;
    alerte.acquitteeParMembershipId = membershipId;
    alerte.acquitteeA = new Date();
    return this.alerteRepo.save(alerte);
  }

  /**
   * Vérifie les stocks faibles et génère des alertes si nécessaire.
   * À appeler via un scheduler (@Cron) ou manuellement.
   */
  async verifierStocksFaibles(userId: number): Promise<void> {
    const stocks = await this.stockRepo.find({
      where: { userId },
      relations: ['medicament'],
    });

    for (const stock of stocks) {
      if (stock.isStockFaible()) {
        await this.creerAlerteSiNouvelle({
          type: TypeAlerte.STOCK_FAIBLE,
          medicamentId: stock.medicamentId,
          userId,
          message: `Stock faible: ${stock.medicament.nom} — ${stock.quantiteDisponible} unité(s) restante(s) (seuil: ${stock.seuilMinimum})`,
        });
      }
      if (stock.quantiteDisponible === 0) {
        await this.creerAlerteSiNouvelle({
          type: TypeAlerte.RUPTURE,
          medicamentId: stock.medicamentId,
          userId,
          message: `Rupture de stock: ${stock.medicament.nom}`,
        });
      }
    }
  }

  /**
   * Vérifie les péremptions proches (< 30 jours) et génère des alertes.
   */
  async verifierPeremptions(userId: number): Promise<void> {
    const dans30Jours = new Date();
    dans30Jours.setDate(dans30Jours.getDate() + 30);

    const lots = await this.lotRepo.find({
      where: {
        userId,
        statut: StatutLot.ACTIF,
        quantiteDisponible: MoreThan(0),
        datePeremption: LessThan(dans30Jours),
      },
      relations: ['medicament', 'depot'],
    });

    for (const lot of lots) {
      await this.creerAlerteSiNouvelle({
        type: TypeAlerte.PEREMPTION_PROCHAIN,
        medicamentId: lot.medicamentId,
        depotId: lot.depotId,
        userId,
        message: `Péremption proche: ${lot.medicament.nom} — Lot #${lot.numeroLot} périme le ${lot.datePeremption}`,
      });
    }
  }

  /**
   * Évite les doublons : ne crée pas d'alerte si une alerte identique non acquittée existe déjà.
   */
  private async creerAlerteSiNouvelle(params: {
    type: TypeAlerte;
    medicamentId: number;
    depotId?: number;
    userId: number;
    message: string;
  }): Promise<void> {
    const existante = await this.alerteRepo.findOne({
      where: {
        type: params.type,
        medicamentId: params.medicamentId,
        userId: params.userId,
        acquittee: false,
      },
    });

    if (existante) return;

    const alerte = this.alerteRepo.create({
      ...params,
      user: { id: params.userId } as any,
    });
    await this.alerteRepo.save(alerte);
    this.logger.log(`Alerte créée: ${params.type} — ${params.message}`);
  }
}
