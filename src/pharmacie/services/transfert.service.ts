import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { TransfertStock, StatutTransfert } from '../transfert-stock.entity';
import { LotMedicament, StatutLot } from '../lot-medicament.entity';
import { Depot } from '../depot.entity';
import { Medicament } from '../medicament.entity';
import { CreateTransfertDto, LigneTransfertDto } from '../dto/create-transfert.dto';
import { MouvementStockHistorique, TypeMouvement } from '../mouvement-historique.entity';

/**
 * TransfertService — Gestion des transferts inter-dépôts.
 *
 * Workflow :
 * 1. Création en BROUILLON (avec lignes)
 * 2. Validation → décrémente source, incrémente destination
 * 3. Annulation possible uniquement en BROUILLON
 */
@Injectable()
export class TransfertService {
  private readonly logger = new Logger(TransfertService.name);

  constructor(
    @InjectRepository(TransfertStock)
    private readonly transfertRepo: Repository<TransfertStock>,
    @InjectRepository(LotMedicament)
    private readonly lotRepo: Repository<LotMedicament>,
    @InjectRepository(Depot)
    private readonly depotRepo: Repository<Depot>,
    @InjectRepository(Medicament)
    private readonly medicamentRepo: Repository<Medicament>,
    @InjectRepository(MouvementStockHistorique)
    private readonly historiqueRepo: Repository<MouvementStockHistorique>,
    private readonly dataSource: DataSource,
  ) {}

  async getTransferts(
    userId: number,
    statut?: StatutTransfert,
  ): Promise<TransfertStock[]> {
    const where: any = { userId };
    if (statut) where.statut = statut;
    return this.transfertRepo.find({
      where,
      relations: ['depotSource', 'depotDestination'],
      order: { createdAt: 'DESC' },
    });
  }

  async getTransfert(id: number, userId: number): Promise<TransfertStock> {
    const transfert = await this.transfertRepo.findOne({
      where: { id, userId },
      relations: ['depotSource', 'depotDestination'],
    });
    if (!transfert) throw new NotFoundException('Transfert non trouvé');
    return transfert;
  }

  async createTransfert(
    dto: CreateTransfertDto,
    userId: number,
    membershipId: string,
  ): Promise<TransfertStock> {
    if (dto.depotSourceId === dto.depotDestinationId) {
      throw new BadRequestException('Les dépôts source et destination doivent être différents');
    }

    const [depotSource, depotDestination] = await Promise.all([
      this.depotRepo.findOne({ where: { id: dto.depotSourceId, userId } }),
      this.depotRepo.findOne({ where: { id: dto.depotDestinationId, userId } }),
    ]);

    if (!depotSource) throw new NotFoundException('Dépôt source non trouvé');
    if (!depotDestination) throw new NotFoundException('Dépôt destination non trouvé');

    const transfert = this.transfertRepo.create({
      depotSource,
      depotSourceId: dto.depotSourceId,
      depotDestination,
      depotDestinationId: dto.depotDestinationId,
      dateTransfert: new Date(dto.dateTransfert),
      statut: StatutTransfert.BROUILLON,
      notes: dto.notes,
      creeParMembershipId: membershipId,
      user: { id: userId } as any,
      userId,
    });

    const saved = await this.transfertRepo.save(transfert);
    this.logger.log(
      `Transfert #${saved.id} créé: ${depotSource.code} → ${depotDestination.code}`,
    );
    return saved;
  }

  /**
   * Valide un transfert : décrémente les lots source, incrémente/crée les lots destination.
   * Transactionnel : tout ou rien.
   */
  async validerTransfert(
    id: number,
    userId: number,
    dto: CreateTransfertDto,
    membershipId: string,
  ): Promise<TransfertStock> {
    const transfert = await this.getTransfert(id, userId);

    if (transfert.statut !== StatutTransfert.BROUILLON) {
      throw new BadRequestException('Seul un transfert en brouillon peut être validé');
    }

    if (dto.lignes.length === 0) {
      throw new BadRequestException('Le transfert doit contenir au moins une ligne');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (const ligne of dto.lignes) {
        await this.executerLigneTransfert(
          ligne,
          dto.depotSourceId,
          dto.depotDestinationId,
          userId,
          membershipId,
          queryRunner.manager,
        );
      }

      transfert.statut = StatutTransfert.VALIDE;
      transfert.valideParMembershipId = membershipId;

      await queryRunner.manager.save(transfert);
      await queryRunner.commitTransaction();

      this.logger.log(`Transfert #${id} validé avec ${dto.lignes.length} lignes`);
      return transfert;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`Échec validation transfert #${id}: ${error}`);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async executerLigneTransfert(
    ligne: LigneTransfertDto,
    depotSourceId: number,
    depotDestinationId: number,
    userId: number,
    membershipId: string,
    manager: any,
  ): Promise<void> {
    const medicament = await manager.findOne(Medicament, {
      where: { id: ligne.medicamentId, userId },
    });
    if (!medicament) throw new NotFoundException(`Médicament #${ligne.medicamentId} non trouvé`);

    if (ligne.lotMedicamentId) {
      // ✅ Transfert d'un lot spécifique — findOne via le manager transactionnel
      const lot = await manager.findOne(LotMedicament, {
        where: { id: ligne.lotMedicamentId, userId, depotId: depotSourceId },
      });
      if (!lot) throw new NotFoundException(`Lot #${ligne.lotMedicamentId} non trouvé dans le dépôt source`);
      if (lot.quantiteDisponible < ligne.quantite) {
        throw new BadRequestException(
          `Lot #${lot.numeroLot}: quantité insuffisante (dispo: ${lot.quantiteDisponible}, demandée: ${ligne.quantite})`,
        );
      }

      const qtyAvant = lot.quantiteDisponible;
      lot.quantiteDisponible -= ligne.quantite;
      if (lot.quantiteDisponible === 0) lot.statut = StatutLot.EPUISE;
      await manager.save(lot);

      // ✅ Trouver ou créer le lot destination via le manager transactionnel
      let lotDest = await manager.findOne(LotMedicament, {
        where: {
          numeroLot: lot.numeroLot,
          medicamentId: ligne.medicamentId,
          depotId: depotDestinationId,
          userId,
        },
      });

      if (lotDest) {
        lotDest.quantiteDisponible += ligne.quantite;
        if (lotDest.statut === StatutLot.EPUISE && lotDest.quantiteDisponible > 0) {
          lotDest.statut = StatutLot.ACTIF;
        }
        await manager.save(lotDest);
      } else {
        lotDest = this.lotRepo.create({
          numeroLot: lot.numeroLot,
          medicament,
          medicamentId: ligne.medicamentId,
          depot: { id: depotDestinationId } as Depot,
          depotId: depotDestinationId,
          quantiteInitiale: ligne.quantite,
          quantiteDisponible: ligne.quantite,
          datePeremption: lot.datePeremption,
          dateReception: new Date(),
          prixAchatUnitaire: lot.prixAchatUnitaire,
          fournisseur: lot.fournisseur,
          statut: StatutLot.ACTIF,
          user: { id: userId } as any,
          userId,
        });
        await manager.save(lotDest);
      }

      // Historique source
      await manager.save(
        this.historiqueRepo.create({
          type: TypeMouvement.TRANSFERT,
          medicamentId: ligne.medicamentId,
          lotId: lot.id,
          depotId: depotSourceId,
          quantiteAvant: qtyAvant,
          quantiteApres: lot.quantiteDisponible,
          quantiteMouvement: -ligne.quantite,
          motif: `Transfert → ${depotDestinationId}`,
          effectueParMembershipId: membershipId,
          user: { id: userId } as any,
          userId,
        }),
      );

      // Historique destination
      await manager.save(
        this.historiqueRepo.create({
          type: TypeMouvement.TRANSFERT,
          medicamentId: ligne.medicamentId,
          lotId: lotDest.id,
          depotId: depotDestinationId,
          quantiteAvant: lotDest.quantiteDisponible - ligne.quantite,
          quantiteApres: lotDest.quantiteDisponible,
          quantiteMouvement: +ligne.quantite,
          motif: `Transfert ← ${depotSourceId}`,
          effectueParMembershipId: membershipId,
          user: { id: userId } as any,
          userId,
        }),
      );
    }
  }
}
