import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan, LessThanOrEqual } from 'typeorm';
import { AlerteStock, TypeAlerte } from '../alerte-stock.entity';
import { LotMedicament, StatutLot } from '../lot-medicament.entity';
import { Stock } from '../stock.entity';
import { Medicament } from '../medicament.entity';

/**
 * AlertePharmacieService — Génération automatique d'alertes.
 *
 * Alertes générées :
 * - STOCK_FAIBLE : quantité disponible ≤ seuilMinimum
 * - PEREMPTION_PROCHAINE : lot périme dans ≤ 90j (30j / 60j / 90j)
 * - PEREMPTION_EXPIREE : lot dont datePeremption < aujourd'hui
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
   * Vérifie les péremptions par LOT (30j, 60j, 90j, expiré).
   * Les alertes sont basées sur les lots, pas sur le catalogue.
   *
   * Chaque alerte précise : médicament, dépôt, numéro de lot,
   * quantité restante, date de péremption et jours restants.
   */
  async verifierPeremptions(userId: number): Promise<void> {
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);

    const dans30Jours = new Date(aujourdhui);
    dans30Jours.setDate(dans30Jours.getDate() + 30);

    const dans60Jours = new Date(aujourdhui);
    dans60Jours.setDate(dans60Jours.getDate() + 60);

    const dans90Jours = new Date(aujourdhui);
    dans90Jours.setDate(dans90Jours.getDate() + 90);

    // 1. Lots déjà expirés
    const lotsExpires = await this.lotRepo.find({
      where: {
        userId,
        statut: StatutLot.ACTIF,
        quantiteDisponible: MoreThan(0),
        datePeremption: LessThan(aujourdhui),
      },
      relations: ['medicament', 'depot'],
    });

    for (const lot of lotsExpires) {
      lot.statut = StatutLot.PERIME;
      await this.lotRepo.save(lot);
      const jours = this.joursAvantExpiration(lot.datePeremption);
      await this.creerAlerteSiNouvelle({
        type: TypeAlerte.PEREMPTION_PROCHAIN,
        medicamentId: lot.medicamentId,
        depotId: lot.depotId,
        userId,
        message: this.formaterMessagePeremption(lot, jours),
      });
    }

    // 2. Lots périssant dans ≤ 30 jours
    const lots30J = await this.lotRepo.find({
      where: {
        userId,
        statut: StatutLot.ACTIF,
        quantiteDisponible: MoreThan(0),
        datePeremption: LessThanOrEqual(dans30Jours),
      },
      relations: ['medicament', 'depot'],
    });

    for (const lot of lots30J) {
      if (new Date(lot.datePeremption) >= aujourdhui) {
        const jours = this.joursAvantExpiration(lot.datePeremption);
        await this.creerAlerteSiNouvelle({
          type: TypeAlerte.PEREMPTION_PROCHAIN,
          medicamentId: lot.medicamentId,
          depotId: lot.depotId,
          userId,
          message: this.formaterMessagePeremption(lot, jours),
        });
      }
    }

    // 3. Lots périssant entre 31 et 60 jours
    const lots60J = await this.lotRepo.find({
      where: {
        userId,
        statut: StatutLot.ACTIF,
        quantiteDisponible: MoreThan(0),
        datePeremption: LessThanOrEqual(dans60Jours),
      },
      relations: ['medicament', 'depot'],
    });

    for (const lot of lots60J) {
      const d = new Date(lot.datePeremption);
      if (d > dans30Jours && d >= aujourdhui) {
        const jours = this.joursAvantExpiration(lot.datePeremption);
        await this.creerAlerteSiNouvelle({
          type: TypeAlerte.PEREMPTION_PROCHAIN,
          medicamentId: lot.medicamentId,
          depotId: lot.depotId,
          userId,
          message: this.formaterMessagePeremption(lot, jours),
        });
      }
    }

    // 4. Lots périssant entre 61 et 90 jours
    const lots90J = await this.lotRepo.find({
      where: {
        userId,
        statut: StatutLot.ACTIF,
        quantiteDisponible: MoreThan(0),
        datePeremption: LessThanOrEqual(dans90Jours),
      },
      relations: ['medicament', 'depot'],
    });

    for (const lot of lots90J) {
      const d = new Date(lot.datePeremption);
      if (d > dans60Jours && d >= aujourdhui) {
        const jours = this.joursAvantExpiration(lot.datePeremption);
        await this.creerAlerteSiNouvelle({
          type: TypeAlerte.PEREMPTION_PROCHAIN,
          medicamentId: lot.medicamentId,
          depotId: lot.depotId,
          userId,
          message: this.formaterMessagePeremption(lot, jours),
        });
      }
    }
  }

  /** Nombre de jours avant expiration (négatif si déjà expiré) */
  private joursAvantExpiration(datePeremption: Date): number {
    const aujourdhui = new Date();
    aujourdhui.setHours(0, 0, 0, 0);
    const d = new Date(datePeremption);
    d.setHours(0, 0, 0, 0);
    const diff = d.getTime() - aujourdhui.getTime();
    return Math.round(diff / (1000 * 60 * 60 * 24));
  }

  /** Formate un message d'alerte de péremption avec toutes les infos du lot */
  private formaterMessagePeremption(lot: LotMedicament, jours: number): string {
    const medicamentNom = lot.medicament?.nom || `Médicament #${lot.medicamentId}`;
    const depotNom = lot.depot?.nom || 'Stock principal';
    const dateFormatee = lot.datePeremption ? new Date(lot.datePeremption).toISOString().slice(0, 10) : '—';

    let emoji = '🟢';
    let severite = '≤ 90 JOURS';
    if (jours < 0) {
      emoji = '⛔';
      severite = 'EXPIRÉ';
    } else if (jours <= 30) {
      emoji = '🔴';
      severite = `≤ 30 JOURS (${jours}j restants)`;
    } else if (jours <= 60) {
      emoji = '🟡';
      severite = `≤ 60 JOURS (${jours}j restants)`;
    } else if (jours <= 90) {
      emoji = '🟢';
      severite = `≤ 90 JOURS (${jours}j restants)`;
    }

    return `${emoji} PÉREMPTION ${severite}: ${medicamentNom} — Lot #${lot.numeroLot} — ${lot.quantiteDisponible} restant(s) — Périme le ${dateFormatee} — Dépôt: ${depotNom}`;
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
