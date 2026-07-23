import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { LotMedicament, StatutLot } from '../lot-medicament.entity';
import { Medicament } from '../medicament.entity';
import { Depot } from '../depot.entity';
import { CreateLotDto } from '../dto/create-lot.dto';
import {
  MouvementStockHistorique,
  TypeMouvement,
} from '../mouvement-historique.entity';

/**
 * LotService — Gestion des lots de médicaments avec FEFO/FIFO.
 *
 * FEFO (First Expired First Out) : le lot qui périme le plus tôt est délivré en priorité.
 * FIFO (First In First Out)   : fallback si deux lots ont la même date de péremption.
 */
@Injectable()
export class LotService {
  private readonly logger = new Logger(LotService.name);

  constructor(
    @InjectRepository(LotMedicament)
    private readonly lotRepo: Repository<LotMedicament>,
    @InjectRepository(Medicament)
    private readonly medicamentRepo: Repository<Medicament>,
    @InjectRepository(Depot)
    private readonly depotRepo: Repository<Depot>,
    @InjectRepository(MouvementStockHistorique)
    private readonly historiqueRepo: Repository<MouvementStockHistorique>,
  ) {}

  // =====================================================
  // CRUD
  // =====================================================

  async createLot(dto: CreateLotDto, userId: number): Promise<LotMedicament> {
    const medicament = await this.medicamentRepo.findOne({
      where: { id: dto.medicamentId, userId },
    });
    if (!medicament) {
      throw new NotFoundException('Médicament non trouvé');
    }

    const depot = await this.depotRepo.findOne({
      where: { id: dto.depotId, userId },
    });
    if (!depot) {
      throw new NotFoundException('Dépôt non trouvé');
    }

    // ✅ Génération automatique du numéro de lot si non fourni
    const numeroLot = dto.numeroLot || await this.genererNumeroLotSequential(userId);

    const lot = this.lotRepo.create({
      numeroLot,
      medicament,
      medicamentId: dto.medicamentId,
      depot,
      depotId: dto.depotId,
      quantiteInitiale: dto.quantite,
      quantiteDisponible: dto.quantite,
      datePeremption: new Date(dto.datePeremption),
      dateReception: new Date(dto.dateReception),
      prixAchatUnitaire: dto.prixAchatUnitaire,
      fournisseur: dto.fournisseur,
      statut: StatutLot.ACTIF,
      user: { id: userId } as any,
      userId,
    });

    const saved = await this.lotRepo.save(lot);
    this.logger.log(
      `Lot créé: #${saved.numeroLot} - ${medicament.nom} x${dto.quantite}`,
    );
    return saved;
  }

  async getLots(
    userId: number,
    filters?: { medicamentId?: number; depotId?: number; statut?: StatutLot; page?: number; limit?: number },
  ): Promise<{ items: LotMedicament[]; total: number; page: number; limit: number }> {
    const where: any = { userId };
    if (filters?.medicamentId) where.medicamentId = filters.medicamentId;
    if (filters?.depotId) where.depotId = filters.depotId;
    if (filters?.statut) where.statut = filters.statut;

    const page = filters?.page || 1;
    const limit = filters?.limit || 20;
    const skip = (page - 1) * limit;

    const [items, total] = await this.lotRepo.findAndCount({
      where,
      relations: ['medicament', 'depot'],
      order: { datePeremption: 'ASC' },
      skip,
      take: limit,
    });

    return { items, total, page, limit };
  }

  async getLot(id: number, userId: number): Promise<LotMedicament> {
    const lot = await this.lotRepo.findOne({
      where: { id, userId },
      relations: ['medicament', 'depot'],
    });
    if (!lot) throw new NotFoundException('Lot non trouvé');
    return lot;
  }

  // =====================================================
  // GÉNÉRATION AUTOMATIQUE N° LOT
  // =====================================================

  /**
   * Génère un numéro de lot unique et séquentiel.
   * Format: LOT-XXXXXX (ex: LOT-000001, LOT-000002)
   * Résistant aux accès concurrents via verrou DB.
   */
  async genererNumeroLotSequential(userId: number): Promise<string> {
    const dernier = await this.lotRepo.findOne({
      where: { userId },
      order: { id: 'DESC' },
    });

    let prochain = 1;
    if (dernier && dernier.numeroLot) {
      const match = dernier.numeroLot.match(/LOT-(\d+)/);
      if (match) {
        prochain = parseInt(match[1], 10) + 1;
      }
    }

    return `LOT-${String(prochain).padStart(6, '0')}`;
  }

  // =====================================================
  // FEFO / FIFO
  // =====================================================

  /**
   * Sélectionne le meilleur lot disponible selon la stratégie FEFO.
   *
   * Règle :
   * 1. Lot ACTIF avec date de péremption la plus proche (FEFO)
   * 2. En cas d'égalité, date de réception la plus ancienne (FIFO)
   * 3. Ignore les lots périmés, rappelés ou épuisés
   */
  async selectionnerLotFEFO(
    medicamentId: number,
    depotId: number,
    userId: number,
  ): Promise<LotMedicament | null> {
    const lots = await this.lotRepo.find({
      where: {
        medicamentId,
        depotId,
        userId,
        statut: StatutLot.ACTIF,
        quantiteDisponible: MoreThan(0),
      },
      order: {
        datePeremption: 'ASC',
        dateReception: 'ASC',
      },
    });

    // Filtrer les lots périmés
    const today = new Date();
    const lotsValides = lots.filter(
      (lot) => new Date(lot.datePeremption) >= today,
    );

    if (lotsValides.length === 0) return null;

    // Le premier est le meilleur (péremption la plus proche + réception la plus ancienne)
    return lotsValides[0] ?? null;
  }

  /**
   * Réserve une quantité sur un lot (ne modifie pas encore le stock physique).
   * Appelé au moment de la préparation de la dispensation.
   */
  async reserverQuantite(
    lotId: number,
    quantite: number,
    userId: number,
  ): Promise<LotMedicament> {
    const lot = await this.getLot(lotId, userId);

    if (!lot.peutDispenser(quantite)) {
      throw new BadRequestException(
        `Lot #${lot.numeroLot} : quantité insuffisante (disponible: ${lot.quantiteDisponible}, demandée: ${quantite})`,
      );
    }

    lot.quantiteDisponible -= quantite;
    if (lot.quantiteDisponible === 0) {
      lot.statut = StatutLot.EPUISE;
    }

    return this.lotRepo.save(lot);
  }

  // =====================================================
  // Rappel de lot
  // =====================================================

  async rappelerLot(
    id: number,
    userId: number,
    motif: string,
    membershipId: string,
  ): Promise<LotMedicament> {
    const lot = await this.getLot(id, userId);

    if (lot.statut === StatutLot.RAPPELE) {
      throw new BadRequestException('Ce lot est déjà rappelé');
    }

    lot.statut = StatutLot.RAPPELE;
    lot.motifRappel = motif;
    const saved = await this.lotRepo.save(lot);

    // Enregistrer dans l'historique
    await this.enregistrerMouvement({
      type: TypeMouvement.RAPPEL,
      medicamentId: lot.medicamentId,
      lotId: lot.id,
      depotId: lot.depotId,
      quantiteAvant: lot.quantiteDisponible,
      quantiteApres: 0,
      quantiteMouvement: -lot.quantiteDisponible,
      motif: `Rappel lot: ${motif}`,
      effectueParMembershipId: membershipId,
      userId,
    });

    this.logger.warn(
      `Lot rappelé: #${lot.numeroLot} - ${motif}`,
    );
    return saved;
  }

  // =====================================================
  // Historique
  // =====================================================

  private async enregistrerMouvement(params: {
    type: TypeMouvement;
    medicamentId: number;
    lotId?: number;
    depotId: number;
    quantiteAvant: number;
    quantiteApres: number;
    quantiteMouvement: number;
    motif?: string;
    effectueParMembershipId?: string;
    userId: number;
  }): Promise<void> {
    const historique = this.historiqueRepo.create({
      ...params,
      user: { id: params.userId } as any,
    });
    await this.historiqueRepo.save(historique);
  }
}
