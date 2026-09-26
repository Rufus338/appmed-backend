import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Logger,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Medicament } from './medicament.entity';
import { Stock } from './stock.entity';
import { EntreeStock, StatutEntree } from './entree-stock.entity';
import { LigneEntree } from './ligne-entree.entity';
import { Dispensation, StatutDispensation } from './dispensation.entity';
import { LigneDispensation } from './ligne-dispensation.entity';
import { SortieStock, StatutSortie, TypeSortie } from './sortie-stock.entity';
import { LigneSortie } from './ligne-sortie.entity';
import { Inventaire, StatutInventaire } from './inventaire.entity';
import { LigneInventaire } from './ligne-inventaire.entity';
import { LotMedicament, StatutLot } from './lot-medicament.entity';
import { DepotService } from './services/depot.service';
import { CreateMedicamentDto } from './dto/create-medicament.dto';
import { CreateDispensationDto } from './dto/create-dispensation.dto';
import { DispenserDto } from './dto/dispenser.dto';
import { CreateEntreeDto } from './dto/create-entree.dto';
import { AnnulerDispensationDto } from './dto/annuler-dispensation.dto';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Facture, StatutFacture } from '../facturation/facture.entity';
import { Paiement, StatutPaiement } from '../facturation/paiement.entity';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { FacturationService } from '../facturation/facturation.service';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CacheKeys } from '../common/cache/cache-keys';
import { GetListDto } from '../common/dto/get-list.dto';
import { CurrencyService } from '../common/currency/currency.service';
import { OnEvent } from '@nestjs/event-emitter';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrdonnanceCreeeEvent } from './events/pharmacie.events';
import { PAIEMENT_ENREGISTRE } from '../facturation/events/finances.events';

@Injectable()
export class PharmacieService {
  private readonly logger = new Logger(PharmacieService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Medicament)
    private medicamentRepo: Repository<Medicament>,
    @InjectRepository(Stock)
    private stockRepo: Repository<Stock>,
    @InjectRepository(EntreeStock)
    private entreeRepo: Repository<EntreeStock>,
    @InjectRepository(LigneEntree)
    private ligneEntreeRepo: Repository<LigneEntree>,
    @InjectRepository(Dispensation)
    private dispensationRepo: Repository<Dispensation>,
    @InjectRepository(LigneDispensation)
    private ligneDispensationRepo: Repository<LigneDispensation>,
    @InjectRepository(SortieStock)
    private sortieRepo: Repository<SortieStock>,
    @InjectRepository(LigneSortie)
    private ligneSortieRepo: Repository<LigneSortie>,
    @InjectRepository(Inventaire)
    private inventaireRepo: Repository<Inventaire>,
    @InjectRepository(LigneInventaire)
    private ligneInventaireRepo: Repository<LigneInventaire>,
    @InjectRepository(Ordonnance)
    private ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(Facture)
    private factureRepo: Repository<Facture>,
    @InjectRepository(Paiement)
    private paiementRepo: Repository<Paiement>,
    @InjectRepository(LigneFacture)
    private ligneFactureRepo: Repository<LigneFacture>,
    @InjectRepository(LotMedicament)
    private lotRepo: Repository<LotMedicament>,
    private dataSource: DataSource,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly currencyService: CurrencyService,
    private readonly eventEmitter: EventEmitter2,
    private readonly depotService: DepotService,
    @Optional()
    @Inject(forwardRef(() => FacturationService))
    private readonly facturationService?: FacturationService,
  ) {}

  // ========== MÉDICAMENTS ==========

  /**
   * ✅ OPTIMISÉ: Invalidation cache après création
   */
  async createMedicament(
    dto: CreateMedicamentDto,
    userId: number,
  ): Promise<Medicament> {
    const { seuilMinimum, quantiteInitiale, numeroLot, datePeremption, fournisseur, ...medicamentData } = dto;
    const medicament = this.medicamentRepo.create({
      ...medicamentData,
      userId,
    });
    const saved = await this.medicamentRepo.save(medicament);

    // ✅ Créer le stock initial avec seuil minimum si fourni
    const stock = this.stockRepo.create({
      medicamentId: saved.id,
      userId,
      quantiteDisponible: quantiteInitiale ?? 0,
      quantiteReservee: 0,
      quantiteEnCommande: 0,
    });
    if (seuilMinimum !== undefined) {
      stock.seuilMinimum = seuilMinimum;
    }
    await this.stockRepo.save(stock);

    // ✅ Créer un LotMedicament initial si lot/péremption fournis
    if (numeroLot || datePeremption) {
      const depot = await this.depotService.getDepotParDefaut(userId);
      const lot = this.lotRepo.create({
        numeroLot: numeroLot || `INIT-${Date.now()}`,
        medicamentId: saved.id,
        depotId: depot.id,
        userId,
        quantiteInitiale: quantiteInitiale ?? 0,
        quantiteDisponible: quantiteInitiale ?? 0,
        datePeremption: datePeremption ? new Date(datePeremption) : new Date('2099-12-31'),
        dateReception: new Date(),
        prixAchatUnitaire: dto.prixAchat,
        fournisseur: fournisseur || dto.laboratoire,
        statut: StatutLot.ACTIF,
      });
      await this.lotRepo.save(lot);
    }

    // ✅ Invalider cache après création (version bump)
    await this.bumpUserCacheVersion(userId);

    return saved;
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getMedicaments(
    userId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    cursor?: string,
  ) {
    // ✅ Cache key versionnée (invalidation fiable)
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.medicament(userId)}:v${cacheVersion}:${page || 'cursor'}:${limit}:${search || ''}:${cursor || 'first'}`;

    // Vérifier le cache (TTL: 60 secondes)
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for medicaments list: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION: QueryBuilder avec isolation tenant
    const queryBuilder = this.medicamentRepo
      .createQueryBuilder('medicament')
      .where('medicament.userId = :userId', { userId })
      .andWhere('medicament.isActive = :isActive', { isActive: true });

    if (search) {
      queryBuilder.andWhere(
        '(medicament.nom ILIKE :search OR medicament.dci ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    // ✅ Pagination cursor-based (si cursor fourni) ou offset (compatibilité)
    let result;
    if (cursor) {
      result = await this.cursorPaginationService.paginate(
        queryBuilder,
        cursor,
        limit,
        'id',
        'DESC',
      );
    } else {
      // Fallback: pagination offset pour compatibilité
      const skip = (page - 1) * limit;

      // ✅ OPTIMISATION: Pour les recherches (autocomplete) et les chargements
      // complets du catalogue (limit élevé), éviter le COUNT(*) coûteux
      if (search || limit >= 500) {
        const items = await queryBuilder
          .skip(skip)
          .take(limit)
          .orderBy('medicament.nom', 'ASC')
          .addOrderBy('medicament.id', 'DESC')
          .getMany();
        result = {
          data: items,
          items,
          total: items.length,
          page,
          limit,
          totalPages: 1,
          hasMore: items.length >= limit,
        };
      } else {
        const [items, total] = await queryBuilder
          .skip(skip)
          .take(limit)
          .orderBy('medicament.nom', 'ASC')
          .addOrderBy('medicament.id', 'DESC')
          .getManyAndCount();

        result = {
          data: items,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
          hasMore: skip + items.length < total,
        };
      }
    }

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.LIST * 1000,
    );

    return result;
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder + Cache Redis + Isolation tenant stricte
   */
  async getMedicament(id: number, userId: number): Promise<Medicament> {
    // ✅ Cache key versionnée
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.medicament(userId, id)}:v${cacheVersion}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<Medicament>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for medicament: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé
    const medicament = await this.medicamentRepo
      .createQueryBuilder('medicament')
      .where('medicament.id = :id', { id })
      .andWhere('medicament.userId = :userId', { userId })
      .getOne();

    if (!medicament) {
      throw new NotFoundException(`Médicament avec l'ID ${id} non trouvé`);
    }

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      medicament,
      this.cacheKeys.TTL.DETAIL * 1000,
    );

    return medicament;
  }

  /**
   * ✅ OPTIMISÉ: Invalidation cache après modification
   */
  async updateMedicament(
    id: number,
    dto: Partial<CreateMedicamentDto>,
    userId: number,
  ): Promise<Medicament> {
    const medicament = await this.getMedicament(id, userId);
    Object.assign(medicament, dto);
    const updated = await this.medicamentRepo.save(medicament);

    // ✅ Invalider cache après modification (version bump)
    await this.bumpUserCacheVersion(userId);

    return updated;
  }

  /**
   * ✅ OPTIMISÉ: Suppression sécurisée + Invalidation cache
   * Le contrôle d'accès est assuré par @RequiredRoles(...MEDICATION_DELETE_ROLES) dans le controller.
   */
  async deleteMedicament(
    id: number,
    userId: number,
  ): Promise<void> {
    const medicament = await this.getMedicament(id, userId);

    // Vérifier si le médicament est utilisé dans des stocks, dispensations, etc.
    const stock = await this.stockRepo.findOne({
      where: { medicamentId: id, userId },
    });

    if (stock && stock.quantiteDisponible > 0) {
      throw new BadRequestException(
        'Impossible de supprimer un médicament qui a encore du stock disponible',
      );
    }

    // Soft delete : marquer comme inactif
    medicament.isActive = false;
    await this.medicamentRepo.save(medicament);

    // ✅ Invalider cache après suppression (version bump)
    await this.bumpUserCacheVersion(userId);
  }

  // ========== STOCKS ==========

  /**
   * ✅ OPTIMISÉ: QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
   */
  async getStock(medicamentId: number, userId: number): Promise<Stock> {
    let stock = await this.stockRepo
      .createQueryBuilder('stock')
      .leftJoinAndSelect('stock.medicament', 'medicament')
      .where('stock.medicamentId = :medicamentId', { medicamentId })
      .andWhere('stock.userId = :userId', { userId })
      .getOne();

    if (!stock) {
      // Créer un stock vide si inexistant
      stock = this.stockRepo.create({
        medicamentId,
        userId,
        quantiteDisponible: 0,
        quantiteReservee: 0,
        quantiteEnCommande: 0,
      });
      stock = await this.stockRepo.save(stock);

      // Charger la relation medicament pour le stock créé
      stock =
        (await this.stockRepo
          .createQueryBuilder('stock')
          .leftJoinAndSelect('stock.medicament', 'medicament')
          .where('stock.id = :id', { id: stock.id })
          .getOne()) || stock;
    }

    return stock;
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getStocks(
    userId: number,
    options?: {
      medicamentId?: number;
      page?: number;
      limit?: number;
      stockFaible?: boolean;
      cursor?: string;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const cacheVersion = await this.getUserCacheVersion(userId);

    // ✅ Cache key basé sur les paramètres
    const filters = `${options?.medicamentId || ''}:${options?.stockFaible || false}`;
    const cacheKey = `${this.cacheKeys.stocks(userId, filters)}:v${cacheVersion}:${page || 'cursor'}:${limit}:${options?.cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for stocks list: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const query = this.stockRepo
      .createQueryBuilder('stock')
      .leftJoinAndSelect('stock.medicament', 'medicament')
      .where('stock.userId = :userId', { userId });

    if (options?.medicamentId) {
      query.andWhere('stock.medicamentId = :medicamentId', {
        medicamentId: options.medicamentId,
      });
    }

    if (options?.stockFaible) {
      query
        .andWhere('stock.quantiteDisponible <= COALESCE(stock.seuilMinimum, 3)');
    }

    // ✅ Pagination cursor-based (si cursor fourni) ou offset (compatibilité)
    let result;
    if (options?.cursor) {
      result = await this.cursorPaginationService.paginate(
        query,
        options.cursor,
        limit,
        'id',
        'DESC',
      );
    } else {
      // Fallback: pagination offset
      const skip = (page - 1) * limit;
      const [items, total] = await query
        .skip(skip)
        .take(limit)
        .orderBy('stock.quantiteDisponible', 'ASC')
        .getManyAndCount();

      result = {
        data: items,
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + items.length < total,
      };
    }

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.LIST * 1000,
    );

    return result;
  }

  /**
   * ✅ OPTIMISÉ: Cache Redis + QueryBuilder optimisé
   */
  async getStocksFaibles(userId: number): Promise<Stock[]> {
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `stocks:faibles:${userId}:v${cacheVersion}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<Stock[]>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for stocks faibles: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const stocks = await this.stockRepo
      .createQueryBuilder('stock')
      .leftJoinAndSelect('stock.medicament', 'medicament')
      .where('stock.userId = :userId', { userId })
      .andWhere('stock.quantiteDisponible <= COALESCE(stock.seuilMinimum, 3)')
      .orderBy('stock.quantiteDisponible', 'ASC')
      .getMany();

    // Mettre en cache (TTL: 60s car données pouvant changer rapidement)
    await this.cacheManager.set(
      cacheKey,
      stocks,
      this.cacheKeys.TTL.LIST * 1000,
    );

    return stocks;
  }

  // ========== ENTRÉES DE STOCK ==========

  async createEntree(
    dto: CreateEntreeDto,
    userId: number,
    staffMembershipId: string,
  ): Promise<EntreeStock> {
    // currency est accepté au contrat API pour compatibilité frontend,
    // mais n'est pas encore persisté dans EntreeStock.
    const { currency: _currency, ...entreeSansCurrency } = dto;

    const entree = this.entreeRepo.create({
      ...entreeSansCurrency,
      userId,
      creeParMembershipId: staffMembershipId,
      statut: StatutEntree.BROUILLON,
      lignes: dto.lignes.map((l) =>
        this.ligneEntreeRepo.create({
          ...l,
          prixTotal: l.prixUnitaire ? l.prixUnitaire * l.quantite : undefined,
        }),
      ),
    });

    const saved = await this.entreeRepo.save(entree);

    // ✅ Invalider cache après création (version bump)
    await this.bumpUserCacheVersion(userId);

    return saved;
  }

  async validerEntree(
    id: number,
    userId: number,
    _staffMembershipId: string,
  ): Promise<EntreeStock> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const entree = await manager.findOne(EntreeStock, {
        where: { id, userId },
        relations: ['lignes', 'lignes.medicament'],
      });

      if (!entree) {
        throw new NotFoundException('Entrée non trouvée');
      }

      if (entree.statut !== StatutEntree.BROUILLON) {
        throw new BadRequestException(
          'Seules les entrées en brouillon peuvent être validées',
        );
      }

      // Mettre à jour les stocks et créer les lots
      const depotDefaut = await this.depotService.getDepotParDefaut(userId);
      for (const ligne of entree.lignes) {
        let stock = await manager.findOne(Stock, {
          where: {
            medicamentId: ligne.medicamentId,
            userId,
          },
        });

        if (!stock) {
          stock = manager.create(Stock, {
            medicamentId: ligne.medicamentId,
            userId,
            quantiteDisponible: 0,
            quantiteReservee: 0,
            quantiteEnCommande: 0,
          });
        }

        stock.quantiteDisponible += ligne.quantite;
        if (ligne.prixUnitaire) {
          stock.prixUnitaire = ligne.prixUnitaire;
        }
        if (ligne.lot) {
          stock.lot = ligne.lot;
        }
        if (ligne.datePeremption) {
          stock.datePeremption = new Date(ligne.datePeremption);
        }

        await manager.save(stock);

        // ✅ Créer un LotMedicament pour traçabilité
        //    Le lot conserve SON prix d'achat historique (prixAchatUnitaire)
        //    qui ne sera JAMAIS modifié par les réceptions ultérieures.
        if (ligne.lot || ligne.datePeremption) {
          const lot = manager.create(LotMedicament, {
            numeroLot: ligne.lot || `LOT-${Date.now()}-${ligne.medicamentId}`,
            medicamentId: ligne.medicamentId,
            depotId: depotDefaut.id,
            userId,
            quantiteInitiale: ligne.quantite,
            quantiteDisponible: ligne.quantite,
            datePeremption: ligne.datePeremption ? new Date(ligne.datePeremption) : new Date('2099-12-31'),
            dateReception: new Date(),
            prixAchatUnitaire: ligne.prixUnitaire,
            fournisseur: entree.fournisseur,
            statut: StatutLot.ACTIF,
          });
          await manager.save(lot);
        }

        // ✅ Mettre à jour les PRIX DE RÉFÉRENCE du catalogue uniquement.
        //    - medicament.prixAchat  → nouveau prix d'achat de référence
        //    - medicament.prixVente  → nouveau prix de vente par défaut (si renseigné)
        //    Les anciens lots (prixAchatUnitaire), les anciennes factures et les
        //    anciens mouvements ne sont JAMAIS modifiés (traçabilité des coûts).
        if (ligne.prixUnitaire && Number(ligne.prixUnitaire) > 0) {
          const medicament = await manager.findOne(Medicament, {
            where: { id: ligne.medicamentId, userId },
          });
          if (medicament) {
            // Mettre à jour le prix d'achat de référence si différent
            const nouveauPrixAchat = Number(ligne.prixUnitaire);
            if (!medicament.prixAchat || Number(medicament.prixAchat) !== nouveauPrixAchat) {
              medicament.prixAchat = nouveauPrixAchat;
              await manager.save(medicament);
              this.logger.log(
                `Prix d'achat de référence mis à jour pour ${medicament.nom}: ${nouveauPrixAchat} FC`,
              );
            }
          }
        }

        // ✅ Prix de vente sur la ligne d'entrée (optionnel)
        const prixVenteLigne = (ligne as any).prixVente;
        if (prixVenteLigne && Number(prixVenteLigne) > 0) {
          const medicament = await manager.findOne(Medicament, {
            where: { id: ligne.medicamentId, userId },
          });
          if (medicament) {
            medicament.prixVente = Number(prixVenteLigne);
            await manager.save(medicament);
            this.logger.log(
              `Prix de vente par défaut mis à jour pour ${medicament.nom}: ${prixVenteLigne} FC`,
            );
          }
        }
      }

      entree.statut = StatutEntree.VALIDEE;
      return manager.save(entree);
    });

    // ✅ Invalider cache après validation
    await this.bumpUserCacheVersion(userId);
    return saved;
  }

  // ========== DISPENSATIONS ==========

  async creerDispensation(
    dto: CreateDispensationDto,
    userId: number,
    staffMembershipId: string,
  ): Promise<Dispensation> {
    // Si ordonnanceId fourni, récupérer les médicaments de l'ordonnance
    let lignes: LigneDispensation[] = [];
    // ✅ Membership de l'auteur de l'ordonnance (pour renseigner la facture)
    let prescripteurMembershipId: string | undefined;

    if (dto.ordonnanceId) {
      // ✅ CORRECTION SÉCURITÉ: Vérifier que l'ordonnance appartient au bon tenant
      // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
      const ordonnance = await this.ordonnanceRepo
        .createQueryBuilder('ordonnance')
        .leftJoinAndSelect('ordonnance.consultation', 'consultation')
        .leftJoinAndSelect('consultation.patient', 'consultationPatient')
        .leftJoinAndSelect('consultation.user', 'consultationUser')
        .leftJoinAndSelect('ordonnance.hospitalization', 'hospitalization')
        .leftJoinAndSelect('hospitalization.patient', 'hospitalizationPatient')
        .leftJoinAndSelect('hospitalizationPatient.user', 'hospitalizationUser')
        .where('ordonnance.id = :ordonnanceId', {
          ordonnanceId: dto.ordonnanceId,
        })
        .getOne();

      if (!ordonnance) {
        throw new NotFoundException('Ordonnance non trouvée');
      }

      // ✅ Vérification double de sécurité tenant
      // L'ordonnance doit être liée à une consultation ou une hospitalization du bon tenant
      const isFromConsultation =
        ordonnance.consultation && ordonnance.consultation.user?.id === userId;
      const isFromHospitalization =
        ordonnance.hospitalization &&
        ordonnance.hospitalization.patient?.user?.id === userId;

      if (!isFromConsultation && !isFromHospitalization) {
        throw new NotFoundException('Ordonnance non trouvée');
      }

      // ✅ Tirer le membership de l'auteur de l'ordonnance pour le
      //    renseigner sur la dispensation et la facture (là où il manque).
      prescripteurMembershipId = ordonnance.createdByMembershipId || undefined;

      // ✅ Récupérer automatiquement le patient depuis l'ordonnance
      //    (via consultation ou hospitalisation) si non fourni dans le DTO.
      if (!dto.patientId) {
        dto.patientId =
          ordonnance.consultation?.patient?.id ||
          ordonnance.hospitalization?.patient?.id ||
          dto.patientId;
      }

      // Convertir les médicaments de l'ordonnance en lignes de dispensation
      const medicaments = ordonnance.medicaments || [];
      lignes = medicaments.map((med: any) =>
        this.ligneDispensationRepo.create({
          medicamentId: med.medicamentId || med.id,
          quantitePrescrite: med.quantite || 1,
          posologie: med.posologie,
          duree: med.duree,
          quantiteDispensée: 0,
          quantiteEnAttente: 0,
        }),
      );
    } else {
      // Utiliser les lignes fournies dans le DTO
      lignes = dto.lignes.map((l) =>
        this.ligneDispensationRepo.create({
          medicamentId: l.medicamentId,
          quantitePrescrite: l.quantitePrescrite,
          posologie: l.posologie,
          duree: l.duree,
          quantiteDispensée: 0,
          quantiteEnAttente: 0,
        }),
      );
    }

    // Pré-calculer les prix depuis le catalogue
    // ⚠️ RÉTROCOMPATIBILITÉ : si un médicament n'a pas d'ID (anciennes ordonnances
    //    chiffrées sans medicamentId), on résout par correspondance de nom.
    const allMedicamentIds = lignes.map((l) => l.medicamentId).filter((id: any) => id != null && id > 0);
    const sansId = lignes.filter((l) => !l.medicamentId || (l.medicamentId as any) <= 0);
    if (sansId.length > 0) {
      const noms = sansId.map((l: any) => l.nomMedicament || (l as any).nom).filter(Boolean);
      if (noms.length > 0) {
        const resolved = await this.medicamentRepo
          .createQueryBuilder('m')
          .where('m.userId = :uid', { uid: userId })
          .andWhere('LOWER(m.nom) IN (:...noms)', { noms: noms.map((n: string) => n.toLowerCase()) })
          .getMany();
        const nomToId = new Map(resolved.filter(m => m.nom).map((m) => [m.nom!.toLowerCase(), m.id]));
        lignes = lignes.map((l) => {
          const nm = (l as any).nomMedicament || (l as any).nom;
          if ((!l.medicamentId || (l.medicamentId as any) <= 0) && nm) {
            l.medicamentId = nomToId.get(String(nm).toLowerCase()) ?? l.medicamentId;
          }
          return l;
        });
      }
    }

    // (recalculer les IDs après résolution)
    const finalIds = lignes.map((l) => l.medicamentId).filter((id: any) => id != null && id > 0);
    if (finalIds.length > 0) {
      const medicaments = await this.medicamentRepo.findBy({ id: In(finalIds as number[]) });
      const prixMap = new Map(medicaments.map((m) => [m.id, m.prixVente]));
      lignes = lignes.map((l) => {
        const prix = l.medicamentId ? prixMap.get(l.medicamentId) : undefined;
        if (prix) {
          l.prixUnitaire = prix;
          l.prixTotal = prix * (l.quantitePrescrite || 1);
        }
        return l;
      });
    }

    const dispensation = this.dispensationRepo.create({
      patientId: dto.patientId,
      ordonnanceId: dto.ordonnanceId,
      consultationId: dto.consultationId,
      hospitalizationId: dto.hospitalizationId,
      userId,
      dateDispensation: new Date(),
      statut: StatutDispensation.EN_ATTENTE,
      notes: dto.notes,
      nomClient: dto.nomClient,
      telephoneClient: dto.telephoneClient,
      estOrdonnanceExterne: dto.estOrdonnanceExterne ?? false,
      sourceExterne: dto.sourceExterne,
      // ✅ Renseigner le membership prescripteur quand il est connu
      prescripteurMembershipId,
      lignes,
    });

    const saved = await this.dispensationRepo.save(dispensation);

    // ⚠️ Client externe : AUCUNE fiche patient n'est créée.
    //    La dispensation/facture reste rattachée au `nomClient` (patientId null)
    //    et apparaît dans la section « clients externes » du tableau de facturation.

    // ✅ Invalider cache après création (version bump)
    await this.bumpUserCacheVersion(userId);

    // ✅ Facturation automatique : générer une facture BROUILLON
    //    (patient interne OU client externe — la facture gère patientId null via nomClient)
    if (this.facturationService) {
      try {
        const facture = await this.facturationService.genererFactureDispensation(
          saved.id,
          userId,
          staffMembershipId || prescripteurMembershipId || null,
          saved.consultationId || dto.consultationId,
          saved.hospitalizationId || dto.hospitalizationId,
        );
        this.logger.log(`Facture BROUILLON #${facture.id} générée pour dispensation #${saved.id}`);
      } catch (err: any) {
        this.logger.error(
          `Erreur facturation dispensation #${saved.id}: ${err?.message}${err?.stack ? `\n${err.stack}` : ''}`,
        );
      }
    }

    return saved;
  }

  async dispenser(
    id: number,
    dto: DispenserDto,
    userId: number,
    staffMembershipId: string,
  ): Promise<Dispensation> {
    const dispensation = await this.dispensationRepo.findOne({
      where: { id, userId },
      relations: ['lignes', 'lignes.medicament'],
    });
    if (!dispensation) throw new NotFoundException('Dispensation non trouvée');
    if (dispensation.statut === StatutDispensation.COMPLETE)
      throw new BadRequestException('Cette dispensation est déjà complète');

    // ✅ v5.8.3 : Récupérer la facture et déterminer quelles lignes sont payées
    let lignesFacture = await this.ligneFactureRepo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.facture', 'f')
      .leftJoinAndSelect('f.paiements', 'p')
      .where('l.dispensationId = :id', { id })
      .andWhere('f.userId = :userId', { userId })
      // ✅ v6.1.2 : ordre stable pour la répartition FIFO du paiement global
      .orderBy('l.id', 'ASC')
      .getMany();

    // ✅ Fallback : certaines factures n'ont pas le `dispensationId` au niveau ligne
    //    mais au niveau facture. On récupère alors les lignes via la facture.
    if (lignesFacture.length === 0) {
      const factureLiee = await this.factureRepo.findOne({
        where: { dispensationId: id, userId } as any,
      });
      if (factureLiee) {
        lignesFacture = await this.ligneFactureRepo
          .createQueryBuilder('l')
          .leftJoinAndSelect('l.facture', 'f')
          .leftJoinAndSelect('f.paiements', 'p')
          .where('l.factureId = :factureId', { factureId: factureLiee.id })
          .andWhere('f.userId = :userId', { userId })
          .orderBy('l.id', 'ASC')
          .getMany();
      }
    }

    const facture = lignesFacture.length > 0 ? (lignesFacture[0] as any).facture : null;
    const montantPayeTotal = facture ? Number((facture as any).montantPaye || 0) : 0;

    if (montantPayeTotal <= 0) {
      throw new BadRequestException(
        'Aucun paiement enregistré. Veuillez d\'abord régler la facture.',
      );
    }

    // ✅ v6.1.2 : Répartir le paiement GLOBAL partiel sur les lignes (FIFO),
    //    comme le fait l'UI. Un paiement sans ligne ciblée couvre les premières
    //    lignes (dans l'ordre) jusqu'à concurrence du montant payé.
    const paiements = facture ? (facture as any).paiements || [] : [];
    const paiementsSansLigne = paiements.filter((p: any) => p.statut === 'VALIDE' && !p.ligneFactureId);
    const paiementsAvecLigne = paiements.filter((p: any) => p.statut === 'VALIDE' && p.ligneFactureId);

    // Montant par ligne de facture (paiements ciblés)
    const paiementParLigneFacture = new Map<number, number>();
    for (const p of paiementsAvecLigne) {
      paiementParLigneFacture.set(p.ligneFactureId, (paiementParLigneFacture.get(p.ligneFactureId) || 0) + Number(p.montant || 0));
    }
    // Montant global restant à répartir (paiements sans ligne ciblée)
    let restePaiementGlobal = paiementsSansLigne.reduce((s: number, p: any) => s + Number(p.montant || 0), 0);

    const lignesDispensationPayees = new Set<number>();

    for (const lf of lignesFacture) {
      const ldId = (lf as any).ligneDispensationId;
      if (ldId == null) continue;

      const montantLigne = Number((lf as any).montantTTC || 0);
      if (montantLigne <= 0) continue;

      // Montant couvert : paiement ciblé sur cette ligne + part du paiement global (FIFO)
      let montantCouvert = paiementParLigneFacture.get(lf.id) || 0;
      if (restePaiementGlobal > 0) {
        const aPrendre = Math.min(restePaiementGlobal, Math.max(0, montantLigne - montantCouvert));
        montantCouvert += aPrendre;
        restePaiementGlobal -= aPrendre;
      }

      if (montantCouvert >= montantLigne) {
        lignesDispensationPayees.add(ldId);
      }
    }

    // Cas particulier : facture entièrement réglée → toutes les lignes éligibles
    if (montantPayeTotal > 0 && Number(facture.montantNet || 0) > 0 && montantPayeTotal >= Number(facture.montantNet || 0)) {
      for (const lf of lignesFacture) {
        const ldId = (lf as any).ligneDispensationId;
        if (ldId != null) lignesDispensationPayees.add(ldId);
      }
    }

    // Filtrer les lignes du DTO : ne garder que celles qui sont payées
    const lignesValides = (dto.lignes || []).filter((ligneDto) =>
      lignesDispensationPayees.has(ligneDto.ligneDispensationId),
    );

    if (lignesValides.length === 0) {
      throw new BadRequestException(
        'Les médicaments sélectionnés ne correspondent à aucune ligne payée de la facture.',
      );
    }

    if (lignesValides.length < (dto.lignes || []).length) {
      this.logger.warn(
        `Dispensation #${id} : ${dto.lignes.length - lignesValides.length} ligne(s) ignorée(s) — non payée(s)`
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      if (!lignesValides || lignesValides.length === 0) {
        throw new BadRequestException('Aucune ligne à dispenser');
      }

      let dispensationComplete = true;
      let lignesTraitees = 0;

      // Créer une sortie de stock
      const sortie = manager.create(SortieStock, {
        userId,
        creeParMembershipId: staffMembershipId,
        type: TypeSortie.DISPENSATION,
        dateSortie: new Date(),
        statut: StatutSortie.BROUILLON,
        dispensationId: id,
        lignes: [],
      });

      // Traiter chaque ligne valide (payée)
      for (const ligneDto of lignesValides) {
        // Valider la quantité
        if (!ligneDto.quantiteDispensée || ligneDto.quantiteDispensée <= 0) {
          throw new BadRequestException(
            `La quantité à dispenser doit être supérieure à 0 pour la ligne ${ligneDto.ligneDispensationId}`,
          );
        }

        const ligne = dispensation.lignes.find(
          (l) => l.id === ligneDto.ligneDispensationId,
        );
        if (!ligne) {
          throw new NotFoundException(
            `Ligne de dispensation ${ligneDto.ligneDispensationId} non trouvée`,
          );
        }

        // Calculer la quantité déjà dispensée et restante
        const quantiteDejaDispensée = ligne.quantiteDispensée || 0;
        const quantiteRestante =
          ligne.quantitePrescrite - quantiteDejaDispensée;

        // Vérifier qu'il reste quelque chose à dispenser
        if (quantiteRestante <= 0) {
          continue; // Cette ligne est déjà complètement dispensée
        }

        if (ligneDto.quantiteDispensée > quantiteRestante) {
          throw new BadRequestException(
            `La quantité à dispenser (${ligneDto.quantiteDispensée}) dépasse la quantité restante (${quantiteRestante}) pour la ligne ${ligne.id}`,
          );
        }

        // Vérifier le stock avec verrou, créer s'il n'existe pas
        let stock = await manager.findOne(Stock, {
          where: {
            medicamentId: ligne.medicamentId,
            userId,
          },
          lock: { mode: 'pessimistic_write' },
        });

        if (!stock) {
          // Créer un stock vide si inexistant
          stock = manager.create(Stock, {
            medicamentId: ligne.medicamentId,
            userId,
            quantiteDisponible: 0,
            quantiteReservee: 0,
            quantiteEnCommande: 0,
          });
          stock = await manager.save(stock);

          // Si le stock est vide, on ne peut pas dispenser
          if (stock.quantiteDisponible <= 0) {
            throw new BadRequestException(
              `Stock insuffisant pour le médicament ${ligne.medicamentId}. Le stock est vide (0 unités disponibles). Veuillez d'abord créer une entrée de stock.`,
            );
          }
        }

        // Vérifier que le stock est suffisant
        if (stock.quantiteDisponible <= 0) {
          throw new BadRequestException(
            `Stock insuffisant pour le médicament ${ligne.medicamentId}. Stock disponible: ${stock.quantiteDisponible}. Veuillez d'abord créer une entrée de stock.`,
          );
        }

        // La quantité à dispenser ne peut pas dépasser la quantité restante ni le stock disponible
        const quantiteADispenser = Math.min(
          ligneDto.quantiteDispensée,
          stock.quantiteDisponible,
          quantiteRestante,
        );

        if (quantiteADispenser <= 0) {
          throw new BadRequestException(
            `Impossible de dispenser pour le médicament ${ligne.medicamentId}. Stock disponible: ${stock.quantiteDisponible}, Quantité restante à dispenser: ${quantiteRestante}`,
          );
        }

        // Mettre à jour les quantités
        ligne.quantiteDispensée = quantiteDejaDispensée + quantiteADispenser;
        ligne.quantiteEnAttente =
          ligne.quantitePrescrite - ligne.quantiteDispensée;

        // Vérifier si la dispensation est complète pour cette ligne
        if (ligne.quantiteDispensée < ligne.quantitePrescrite) {
          dispensationComplete = false;
        }

        // Récupérer le prix du médicament
        const medicament = await manager.findOne(Medicament, {
          where: { id: ligne.medicamentId },
        });
        if (medicament && medicament.prixVente) {
          ligne.prixUnitaire = medicament.prixVente;
          // Calculer le prix total en fonction de la quantité totale dispensée
          ligne.prixTotal = medicament.prixVente * ligne.quantiteDispensée;
        }

        // Mettre à jour le stock
        if (stock.quantiteDisponible < quantiteADispenser) {
          throw new BadRequestException(
            `Stock insuffisant pour le médicament ${ligne.medicamentId}. Disponible: ${stock.quantiteDisponible}, Demandé: ${quantiteADispenser}`,
          );
        }
        stock.quantiteDisponible -= quantiteADispenser;

        // Créer ligne de sortie
        const ligneSortie = manager.create(LigneSortie, {
          medicamentId: ligne.medicamentId,
          quantite: quantiteADispenser,
        });
        sortie.lignes.push(ligneSortie);

        await manager.save(ligne);
        await manager.save(stock);
        lignesTraitees++;
      }

      // Vérifier qu'au moins une ligne a été traitée
      if (lignesTraitees === 0) {
        throw new BadRequestException(
          "Aucune ligne n'a pu être dispensée. Vérifiez que les quantités sont valides et que le stock est suffisant.",
        );
      }

      // Valider la sortie seulement si des lignes ont été traitées
      if (sortie.lignes.length > 0) {
        sortie.statut = StatutSortie.VALIDEE;
        await manager.save(sortie);
      }

      // ✅ Relire toutes les lignes pour le statut global (inclut lignes non payées)
      const allLignes = await manager.find(LigneDispensation, { where: { dispensationId: id } });
      const toutComplete = allLignes.every(l => (l.quantiteDispensée || 0) >= (l.quantitePrescrite || 0));
      const rienDispense = allLignes.every(l => (l.quantiteDispensée || 0) === 0);

      if (toutComplete) {
        dispensation.statut = StatutDispensation.COMPLETE;
      } else if (rienDispense) {
        dispensation.statut = StatutDispensation.EN_ATTENTE;
      } else {
        dispensation.statut = StatutDispensation.PARTIELLE;
      }

      dispensation.dispensateurMembershipId = staffMembershipId;
      return manager.save(dispensation);
    });

    // ✅ Invalider cache après modification
    await this.bumpUserCacheVersion(userId);

    // ⚠️ La facture a déjà été générée à la création de la dispensation (creerDispensation).
    //    Ici on met simplement à jour les quantités dispensées sur les lignes de facture
    //    existantes (idempotence garantie par checkFactureExistante dans FacturationService).
    try {
      if (this.facturationService) {
        const facture = await this.facturationService.genererFactureDispensation(
          saved.id,
          userId,
          staffMembershipId,
          saved.consultationId,
          saved.hospitalizationId,
        );
        this.logger.log(`Facture #${facture.id} synchronisée après dispensation #${saved.id} (montants recalculés)`);
      }
    } catch (factureErr: any) {
      this.logger.error(`Erreur mise à jour facture dispensation #${saved.id}: ${factureErr.message}`);
    }

    return saved;
  }

  async annulerDispensation(
    id: number,
    dto: AnnulerDispensationDto,
    userId: number,
    staffMembershipId: string,
  ): Promise<Dispensation> {
    const dispensation = await this.dispensationRepo.findOne({
      where: { id, userId },
      relations: ['lignes', 'lignes.medicament'],
    });

    if (!dispensation) {
      throw new NotFoundException('Dispensation non trouvée');
    }

    if (dispensation.statut === StatutDispensation.COMPLETE) {
      throw new BadRequestException('Impossible d\'annuler une dispensation déjà complétée');
    }

    if (dispensation.statut === StatutDispensation.ANNULEE) {
      return dispensation;
    }

    // ✅ v5.9.0 : Bloquer l\'annulation si la facture a été payée (même partiellement)
    const facture = await this.dataSource.getRepository('Facture').findOne({
      where: { dispensationId: id, userId } as any,
    });
    if (facture && Number((facture as any).montantPaye || 0) > 0) {
      throw new BadRequestException(
        'Impossible d\'annuler une dispensation dont la facture a déjà été réglée. Contactez l\'administrateur pour un remboursement.',
      );
    }

    // Pour éviter les incohérences de stock, on autorise uniquement
    // l'annulation des dispensations encore en attente.
    if (dispensation.statut !== StatutDispensation.EN_ATTENTE) {
      throw new BadRequestException(
        'Seules les dispensations en attente peuvent être annulées',
      );
    }

    dispensation.statut = StatutDispensation.ANNULEE;
    dispensation.dispensateurMembershipId = staffMembershipId;

    if (dto.motif?.trim()) {
      const motif = dto.motif.trim();
      const previousNotes = dispensation.notes?.trim();
      dispensation.notes = previousNotes
        ? `${previousNotes}\n[ANNULATION] ${motif}`
        : `[ANNULATION] ${motif}`;
    }

    const saved = await this.dispensationRepo.save(dispensation);

    // ✅ v5.9.0 : Annuler aussi la facture liée (si non payée)
    if (facture) {
      try {
        await this.dataSource.transaction(async (manager) => {
          const f = await manager.getRepository('Facture').findOne({
            where: { id: (facture as any).id } as any,
          });
          if (f && (f as any).statut !== 'ANNULEE') {
            // Supprimer les lignes de facture pour libérer les montants
            await manager.getRepository('LigneFacture').delete({
              factureId: (facture as any).id,
            } as any);
            (f as any).statut = 'ANNULEE';
            (f as any).montantPaye = 0;
            (f as any).montantRestant = 0;
            await manager.save(f);
          }
        });
        // Invalider le cache facturation
        const cacheVersionKey = `facturation:cache-version:${userId}`;
        const cacheManager = this.cacheManager;
        const current = await cacheManager.get<number>(cacheVersionKey);
        await cacheManager.set(cacheVersionKey, (current || 0) + 1, 24 * 60 * 60 * 1000);
        await cacheManager.del(`factures:${userId}`);
        this.logger.log(
          `Facture #${(facture as any).id} annulée avec la dispensation #${id}`,
        );
      } catch (factureErr: any) {
        this.logger.error(
          `Erreur annulation facture #${(facture as any).id} pour dispensation #${id}: ${factureErr.message}`,
        );
      }
    }

    await this.bumpUserCacheVersion(userId);
    return saved;
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
   */
  async getDispensationsByOrdonnance(
    ordonnanceId: number,
    userId: number,
  ): Promise<Dispensation[]> {
    return await this.dispensationRepo
      .createQueryBuilder('dispensation')
      .leftJoinAndSelect('dispensation.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .leftJoinAndSelect('dispensation.patient', 'patient')
      .where('dispensation.ordonnanceId = :ordonnanceId', { ordonnanceId })
      .andWhere('dispensation.userId = :userId', { userId })
      .orderBy('dispensation.dateDispensation', 'DESC')
      .getMany();
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
   */
  async getDispensationsByPatient(
    patientId: number,
    userId: number,
  ): Promise<Dispensation[]> {
    return await this.dispensationRepo
      .createQueryBuilder('dispensation')
      .leftJoinAndSelect('dispensation.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .where('dispensation.patientId = :patientId', { patientId })
      .andWhere('dispensation.userId = :userId', { userId })
      .orderBy('dispensation.dateDispensation', 'DESC')
      .getMany();
  }

  /**
   * ✅ v5.9.1 : Enrichir les dispensations avec les montants de facture + lignes payées
   * Ajoute `_montantPaye`, `_montantNet`, `_statutFacture` et `_lignesPayees` (ligneDispensationId payés).
   */
  private async enrichirDispensationsAvecFacture(items: any | any[], userId: number): Promise<any[]> {
    const list = Array.isArray(items) ? items : [items];
    if (list.length === 0) return Array.isArray(items) ? items : (items as any);
    const dispIds = list.map((d: any) => d.id);

    // Récupérer les factures + lignes
    const factures = await this.factureRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.lignes', 'lignes')
      .where('f.dispensationId IN (:...dispIds)', { dispIds })
      .andWhere('f.userId = :userId', { userId })
      // ✅ v6.1.2 : ordre stable des lignes pour la répartition FIFO
      .orderBy('lignes.id', 'ASC')
      .getMany();

    const factureMap = new Map<number, any>();
    for (const f of factures) {
      if (f.dispensationId != null) factureMap.set(f.dispensationId, f);
    }

    // ✅ Fallback : factures liées uniquement via `ligne_facture.dispensation_id`
    //    (facture.dispensation_id absent). Garantit la cohérence avec `dispenser()`.
    const dispIdsSansFacture = dispIds.filter(
      (id: number) => !factureMap.has(id),
    );
    if (dispIdsSansFacture.length > 0) {
      const facturesViaLignes = await this.factureRepo
        .createQueryBuilder('f')
        .leftJoinAndSelect('f.lignes', 'lignes')
        .where('lignes.dispensationId IN (:...ids)', {
          ids: dispIdsSansFacture,
        })
        .andWhere('f.userId = :userId', { userId })
        .orderBy('lignes.id', 'ASC')
        .getMany();
      for (const f of facturesViaLignes) {
        for (const l of (f.lignes || []) as any[]) {
          if (l.dispensationId != null && !factureMap.has(l.dispensationId)) {
            factureMap.set(l.dispensationId, f);
          }
        }
      }
    }

    // Récupérer les paiements VALIDE pour ces factures
    const factIds = factures.map(f => f.id);
    const paiements = factIds.length > 0
      ? await this.paiementRepo
          .createQueryBuilder('p')
          .where('p.factureId IN (:...factIds)', { factIds })
          .andWhere('p.statut = :statut', { statut: 'VALIDE' })
          .getMany()
      : [];

    const paiementParLigneFacture = new Map<number, number>();
    const paiementGlobalParFacture = new Map<number, number>();
    for (const p of paiements) {
      const montant = Number(p.montant || 0);
      if (p.ligneFactureId) {
        paiementParLigneFacture.set(p.ligneFactureId, (paiementParLigneFacture.get(p.ligneFactureId) || 0) + montant);
      } else {
        paiementGlobalParFacture.set(p.factureId, (paiementGlobalParFacture.get(p.factureId) || 0) + montant);
      }
    }

    for (const d of list as any[]) {
      const facture = factureMap.get(d.id);
      if (facture) {
        d._montantPaye = Number((facture as any).montantPaye || 0);
        d._montantNet = Number((facture as any).montantNet || 0);
        d._statutFacture = (facture as any).statut;

        // Déterminer quelles ligneDispensationId sont payées
        const lignesPayees: number[] = [];
        const paiementGlobal = paiementGlobalParFacture.get(facture.id) || 0;
        const lignesFacture = (facture as any).lignes || [];

        // ✅ v6.1.2 : Répartir le paiement GLOBAL partiel sur les lignes (FIFO).
        //    Quand un paiement sans ligne ciblée couvre une partie de la facture,
        //    les premières lignes (dans l'ordre) sont considérées payées jusqu'à
        //    concurrence du montant payé. Permet de dispenser les médicaments payés.
        let restePaiementGlobal = paiementGlobal;

        for (const lf of lignesFacture) {
          const ldId = (lf as any).ligneDispensationId;
          if (ldId == null) continue;

          const montantLigne = Number((lf as any).montantTTC || 0);
          if (montantLigne <= 0) continue;

          const paiementDirect = paiementParLigneFacture.get(lf.id) || 0;
          let montantCouvert = paiementDirect;

          // Compléter avec le paiement global restant (FIFO)
          if (restePaiementGlobal > 0) {
            const aPrendre = Math.min(restePaiementGlobal, Math.max(0, montantLigne - montantCouvert));
            montantCouvert += aPrendre;
            restePaiementGlobal -= aPrendre;
          }

          const estPayee = montantCouvert >= montantLigne;

          if (estPayee) {
            lignesPayees.push(ldId);
          }
        }

        // Cas particulier : facture entièrement réglée → toutes les lignes payées
        if (d._montantPaye > 0 && d._montantPaye >= d._montantNet) {
          lignesPayees.push(...lignesFacture.map((lf: any) => lf.ligneDispensationId).filter((x: any) => x != null));
        }

        d._lignesPayees = [...new Set(lignesPayees)];
      } else {
        d._montantPaye = 0;
        d._montantNet = 0;
        d._statutFacture = null;
        d._lignesPayees = [];
      }
    }

    return Array.isArray(items) ? list : list[0];
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getDispensations(
    userId: number,
    options?: {
      patientId?: number;
      ordonnanceId?: number;
      statut?: StatutDispensation;
      search?: string;
      page?: number;
      limit?: number;
      cursor?: string;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const cacheVersion = await this.getUserCacheVersion(userId);

    // ✅ Cache key basé sur les paramètres
    const filters = `${options?.patientId || ''}:${options?.ordonnanceId || ''}:${options?.statut || ''}:${options?.search || ''}`;
    const cacheKey = `${this.cacheKeys.dispensations(userId, filters)}:v${cacheVersion}:${page || 'cursor'}:${limit}:${options?.cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for dispensations list: ${cacheKey}`);
      // ✅ v5.9.1 : Ré-enrichir même sur cache HIT (montants facture frais)
      const rawCached = cached as any;
      const cachedItems = rawCached.data || rawCached.items || [];
      await this.enrichirDispensationsAvecFacture(cachedItems, userId);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const query = this.dispensationRepo
      .createQueryBuilder('dispensation')
      .leftJoinAndSelect('dispensation.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .leftJoinAndSelect('dispensation.patient', 'patient')
      .where('dispensation.userId = :userId', { userId })
      // ✅ v5.9.1 : Exclure les annulées par défaut (sauf demande explicite)
      .andWhere('dispensation.statut != :annulee', {
        annulee: StatutDispensation.ANNULEE,
      });

    if (options?.patientId) {
      query.andWhere('dispensation.patientId = :patientId', {
        patientId: options.patientId,
      });
    }

    if (options?.ordonnanceId) {
      query.andWhere('dispensation.ordonnanceId = :ordonnanceId', {
        ordonnanceId: options.ordonnanceId,
      });
    }

    if (options?.statut) {
      query.andWhere('dispensation.statut = :statut', {
        statut: options.statut,
      });
    }

    // ✅ v5.9.1 : Recherche par patient (nom) ou n° de dispensation
    if (options?.search) {
      query.andWhere(
        `(CAST(dispensation.id AS TEXT) ILIKE :search
          OR dispensation.nomClient ILIKE :search
          OR patient.firstName ILIKE :search
          OR patient.lastName ILIKE :search)`,
        { search: `%${options.search}%` },
      );
    }

    // ✅ Pagination cursor-based (si cursor fourni) ou offset (compatibilité)
    let result;
    if (options?.cursor) {
      result = await this.cursorPaginationService.paginate(
        query,
        options.cursor,
        limit,
        'id',
        'DESC',
      );
    } else {
      // Fallback: pagination offset
      const skip = (page - 1) * limit;
      const [items, total] = await query
        .skip(skip)
        .take(limit)
        // ✅ v5.9.1 : Trier par date de création DESC (dernière création en premier)
        .orderBy('dispensation.createdAt', 'DESC')
        .addOrderBy('dispensation.id', 'DESC')
        .getManyAndCount();

      result = {
        data: items,
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + items.length < total,
      };
    }

    // ✅ v5.9.1 : Enrichir avec les montants de facture
    const rawResult = result as any;
    const itemsToEnrich = rawResult.data || rawResult.items || [];
    await this.enrichirDispensationsAvecFacture(itemsToEnrich, userId);

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.LIST * 1000,
    );

    return result;
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder + Cache Redis + Isolation tenant stricte
   */
  async getDispensation(id: number, userId: number): Promise<Dispensation> {
    // ✅ Cache key versionnée
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.dispensation(userId, id)}:v${cacheVersion}`;

    // Vérifier le cache (on contourne le cache pour les données de paiement fraîches)
    const cached = await this.cacheManager.get<Dispensation>(cacheKey);
    if (cached && (cached as any)._montantPaye !== undefined) {
      this.logger.debug(`Cache HIT for dispensation: ${cacheKey}`);
      // Re-enrichir paiement même si cache HIT
      await this.enrichirDispensationsAvecFacture([cached] as any[], userId);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const dispensation = await this.dispensationRepo
      .createQueryBuilder('dispensation')
      .leftJoinAndSelect('dispensation.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .leftJoinAndSelect('dispensation.patient', 'patient')
      .leftJoinAndSelect('dispensation.ordonnance', 'ordonnance')
      .where('dispensation.id = :id', { id })
      .andWhere('dispensation.userId = :userId', { userId })
      .getOne();

    if (!dispensation) {
      throw new NotFoundException('Dispensation non trouvée');
    }

    // ✅ Enrichir avec les infos de paiement (facture + lignes payées)
    await this.enrichirDispensationsAvecFacture([dispensation] as any[], userId);

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      dispensation,
      this.cacheKeys.TTL.DETAIL * 1000,
    );

    return dispensation;
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getInventaires(
    userId: number,
    options?: {
      statut?: StatutInventaire;
      page?: number;
      limit?: number;
      cursor?: string;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const cacheVersion = await this.getUserCacheVersion(userId);

    // ✅ Cache key basé sur les paramètres
    const cacheKey = `${this.cacheKeys.inventaire(userId)}:v${cacheVersion}:${options?.statut || 'all'}:${page || 'cursor'}:${limit}:${options?.cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for inventaires list: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const query = this.inventaireRepo
      .createQueryBuilder('inventaire')
      .leftJoinAndSelect('inventaire.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .where('inventaire.userId = :userId', { userId });

    if (options?.statut) {
      query.andWhere('inventaire.statut = :statut', {
        statut: options.statut,
      });
    }

    // ✅ Pagination cursor-based (si cursor fourni) ou offset (compatibilité)
    let result;
    if (options?.cursor) {
      result = await this.cursorPaginationService.paginate(
        query,
        options.cursor,
        limit,
        'id',
        'DESC',
      );
    } else {
      // Fallback: pagination offset
      const skip = (page - 1) * limit;
      const [items, total] = await query
        .skip(skip)
        .take(limit)
        .orderBy('inventaire.dateInventaire', 'DESC')
        .getManyAndCount();

      result = {
        data: items,
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + items.length < total,
      };
    }

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.LIST * 1000,
    );

    return result;
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getSorties(
    userId: number,
    options?: {
      type?: TypeSortie;
      statut?: StatutSortie;
      page?: number;
      limit?: number;
      cursor?: string;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const cacheVersion = await this.getUserCacheVersion(userId);

    // ✅ Cache key basé sur les paramètres
    const filters = `${options?.type || ''}:${options?.statut || ''}`;
    const cacheKey = `${this.cacheKeys.sortie(userId)}:v${cacheVersion}:${filters}:${page || 'cursor'}:${limit}:${options?.cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for sorties list: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const query = this.sortieRepo
      .createQueryBuilder('sortie')
      .leftJoinAndSelect('sortie.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .where('sortie.userId = :userId', { userId });

    if (options?.type) {
      query.andWhere('sortie.type = :type', { type: options.type });
    }

    if (options?.statut) {
      query.andWhere('sortie.statut = :statut', { statut: options.statut });
    }

    // ✅ Pagination cursor-based (si cursor fourni) ou offset (compatibilité)
    let result;
    if (options?.cursor) {
      result = await this.cursorPaginationService.paginate(
        query,
        options.cursor,
        limit,
        'id',
        'DESC',
      );
    } else {
      // Fallback: pagination offset
      const skip = (page - 1) * limit;
      const [items, total] = await query
        .skip(skip)
        .take(limit)
        .orderBy('sortie.dateSortie', 'DESC')
        .getManyAndCount();

      result = {
        data: items,
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasMore: skip + items.length < total,
      };
    }

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.LIST * 1000,
    );

    return result;
  }

  // ========== STATISTIQUES ==========

  /**
   * Statistiques globales de la pharmacie
   */
  async getPharmacieStats(userId: number) {
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.dashboardStats(userId, 'pharmacie')}:v${cacheVersion}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      return cached;
    }

    const dateLimit = new Date();
    dateLimit.setDate(dateLimit.getDate() + 30);

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      totalMedicaments,
      stockValue,
      rupturesStock,
      peremptionsProches,
      dispensationsMois,
    ] = await Promise.all([
      this.medicamentRepo.count({ where: { userId } }),
      this.stockRepo
        .createQueryBuilder('s')
        .where('s.userId = :userId', { userId })
        .select(
          'SUM(s.quantiteDisponible * COALESCE(s.prixUnitaire, 0))',
          'totalValue',
        )
        .getRawOne(),
      this.stockRepo
        .createQueryBuilder('s')
        .where('s.userId = :userId', { userId })
        .andWhere('s.quantiteDisponible <= s.seuilMinimum')
        .getCount(),
      this.stockRepo
        .createQueryBuilder('s')
        .where('s.userId = :userId', { userId })
        .andWhere('s.datePeremption <= :dateLimit', { dateLimit })
        .andWhere('s.quantiteDisponible > 0')
        .getCount(),
      this.dispensationRepo
        .createQueryBuilder('d')
        .where('d.userId = :userId', { userId })
        .andWhere('d.createdAt >= :startOfMonth', { startOfMonth })
        .getCount(),
    ]);

    const valeurStock = Number(stockValue?.totalValue || 0);

    // ✅ NOUVEAU : Convertir la valeur du stock en toutes devises
    const valeurStockMultidevises = await this.currencyService.convertToAll(
      valeurStock,
      'FC',
    );

    const result = {
      totalMedicaments,
      valeurStock, // FC (compatibilité)
      valeurStockMultidevises, // ✅ NOUVEAU : Valeur dans toutes les devises
      rupturesStock,
      peremptionsProches,
      dispensationsMois,
    };

    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.STATS * 1000,
    );
    return result;
  }

  /**
   * Liste des médicaments en rupture de stock
   */
  async getRupturesStock(userId: number) {
    return await this.stockRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.medicament', 'm')
      .where('s.userId = :userId', { userId })
      .andWhere('s.quantiteDisponible <= s.seuilMinimum')
      .orderBy('s.quantiteDisponible', 'ASC')
      .limit(20)
      .getMany();
  }

  /**
   * Liste des médicaments proches de la péremption
   */
  async getPeremptionsProches(userId: number) {
    const dateLimit = new Date();
    dateLimit.setDate(dateLimit.getDate() + 30);

    return await this.stockRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.medicament', 'm')
      .where('s.userId = :userId', { userId })
      .andWhere('s.datePeremption <= :dateLimit', { dateLimit })
      .andWhere('s.quantiteDisponible > 0')
      .orderBy('s.datePeremption', 'ASC')
      .limit(20)
      .getMany();
  }

  /**
   * Top 10 médicaments les plus dispensés
   */
  async getTopDispensations(userId: number) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    return await this.ligneDispensationRepo
      .createQueryBuilder('ld')
      .leftJoin('ld.medicament', 'm')
      .leftJoin('ld.dispensation', 'd')
      .where('d.userId = :userId', { userId })
      .andWhere('d.createdAt >= :startOfMonth', { startOfMonth })
      .select('m.nomCommercial', 'nomMedicament')
      .addSelect('SUM(ld.quantite)', 'totalQuantite')
      .groupBy('m.id, m.nomCommercial')
      .orderBy('totalQuantite', 'DESC')
      .limit(10)
      .getRawMany();
  }

  // ========== AUTO-DISPENSATION ==========

  /**
   * 🏥 Auto-dispensation : quand une ordonnance est créée, générer automatiquement
   * une dispensation EN_ATTENTE dans le module Pharmacie.
   *
   * Le pharmacien n'a plus qu'à valider et exécuter la dispensation.
   */
  @OnEvent('ordonnance.creee')
  async handleOrdonnanceCreee(event: OrdonnanceCreeeEvent) {
    try {
      this.logger.log(
        `Auto-dispensation déclenchée pour ordonnance #${event.ordonnanceId}, patient #${event.patientId}, ${event.medicaments.length} médicaments`,
      );
      this.logger.log(
        `Médicaments reçus (IDs): ${JSON.stringify(event.medicaments.slice(0, 3).map((m: any) => ({ nom: m.nom, medicamentId: m.medicamentId, quantite: m.quantite })))}`,
      );

      // ✅ Valider : patientId doit être > 0
      const effectivePatientId = event.patientId ?? 0;
      if (effectivePatientId <= 0) {
        this.logger.warn(`Auto-dispensation ignorée : patientId=${effectivePatientId} invalide pour ordonnance #${event.ordonnanceId}`);
        return;
      }

      // Pré-calculer les prix depuis le catalogue
      const medicamentIds = event.medicaments
        .map((m: any) => m.medicamentId)
        .filter((id: any) => id != null && id > 0);

      // ✅ Fallback: résoudre par nom les médicaments sans ID
      const missingIds = event.medicaments.filter((m: any) => !m.medicamentId || m.medicamentId <= 0);
      let resolvedByName: Medicament[] = [];
      if (missingIds.length > 0) {
        const noms = missingIds.map((m: any) => m.nom).filter(Boolean);
        if (noms.length > 0) {
          resolvedByName = await this.medicamentRepo
            .createQueryBuilder('m')
            .where('m.userId = :uid', { uid: event.userId })
            .andWhere('LOWER(m.nom) IN (:...noms)', { noms: noms.map((n: string) => n.toLowerCase()) })
            .getMany();
        }
      }

      const byId = medicamentIds.length > 0
        ? await this.medicamentRepo.findBy({ id: In(medicamentIds as number[]) })
        : [];

      const allMedicaments = [...byId, ...resolvedByName];
      const catalogueIds = new Set(allMedicaments.map((m) => m.id));
      const prixMap = new Map(allMedicaments.map((m) => [m.id, m.prixVente]));
      const nomMap = new Map(allMedicaments.filter(m => m.nom).map((m) => [m.nom!.toLowerCase(), m.id]));

      // ✅ Résoudre chaque médicament vers le catalogue (ID direct ou fallback par nom).
      //    ⚠️ RÉTROCOMPATIBILITÉ TEMPORAIRE — le Frontend doit toujours envoyer le
      //    medicamentId. Ce fallback par nom pourra être supprimé une fois migré.
      const resolved = event.medicaments.map((med: any) => {
        let resolvedId: number | null = med.medicamentId ?? null;
        if (!resolvedId && med.nom) {
          resolvedId = nomMap.get(String(med.nom).toLowerCase()) ?? null;
        }
        const enCatalogue = resolvedId != null && catalogueIds.has(resolvedId);
        return { med, resolvedId, enCatalogue };
      });

      // ✅ Stock disponible par médicament du catalogue
      const resolvedIds = [
        ...new Set(
          resolved
            .filter((r) => r.enCatalogue)
            .map((r) => r.resolvedId as number),
        ),
      ];
      const stockMap = new Map<number, number>();
      if (resolvedIds.length > 0) {
        const stocks = await this.stockRepo.find({
          where: { medicamentId: In(resolvedIds), userId: event.userId },
        });
        for (const s of stocks) {
          stockMap.set(
            s.medicamentId,
            (stockMap.get(s.medicamentId) || 0) + Number(s.quantiteDisponible || 0),
          );
        }
      }

      // ✅ Exclure les médicaments hors catalogue et ceux épuisés en stock :
      //    ils restent imprimés sur l'ordonnance du patient mais ne génèrent
      //    ni dispensation ni facturation.
      const exclus: string[] = [];
      const aDispenser = resolved.filter(({ med, resolvedId, enCatalogue }) => {
        if (!enCatalogue || resolvedId == null) {
          exclus.push(`${med.nom || 'Médicament inconnu'} (hors catalogue)`);
          return false;
        }
        const dispo = stockMap.get(resolvedId) ?? 0;
        if (dispo <= 0) {
          exclus.push(`${med.nom || `#${resolvedId}`} (stock épuisé)`);
          return false;
        }
        return true;
      });

      if (exclus.length > 0) {
        this.logger.warn(
          `Ordonnance #${event.ordonnanceId} : ${exclus.length} médicament(s) exclu(s) de la dispensation/facturation → ${exclus.join(', ')}`,
        );
      }

      if (aDispenser.length === 0) {
        this.logger.warn(
          `Ordonnance #${event.ordonnanceId} : aucun médicament disponible au catalogue/stock — aucune dispensation ni facture créée`,
        );
        return;
      }

      // Créer une dispensation EN_ATTENTE avec prix estimés
      // (uniquement les médicaments au catalogue et en stock)
      const dispensation = this.dispensationRepo.create({
        patientId: effectivePatientId,
        ordonnanceId: event.ordonnanceId,
        consultationId: event.consultationId ?? undefined,
        hospitalizationId: event.hospitalizationId ?? undefined,
        userId: event.userId,
        dateDispensation: new Date(),
        statut: StatutDispensation.EN_ATTENTE,
        estOrdonnanceExterne: false,
        // ✅ Renseigner le membership de l'auteur de l'ordonnance
        prescripteurMembershipId: event.membershipId || undefined,
        lignes: aDispenser.map(({ med, resolvedId }) => {
          const prixUnitaire = prixMap.get(resolvedId as number) || undefined;
          const qte = med.quantite || 1;
          return this.ligneDispensationRepo.create({
            medicamentId: resolvedId ?? undefined,
            quantitePrescrite: qte,
            posologie: med.frequence,
            duree: med.duree,
            quantiteDispensée: 0,
            quantiteEnAttente: qte,
            prixUnitaire,
            prixTotal: prixUnitaire ? prixUnitaire * qte : undefined,
          });
        }),
      });

      await this.dispensationRepo.save(dispensation);
      await this.bumpUserCacheVersion(event.userId);

      // ✅ Facturation automatique : appeler directement FacturationService
      if (this.facturationService) {
        try {
          const facture = await this.facturationService.genererFactureDispensation(
            dispensation.id,
            event.userId,
            // ✅ Membership de l'auteur de l'ordonnance (jamais '' : uuid invalide)
            event.membershipId || null,
            event.consultationId,
            event.hospitalizationId,
          );
          this.logger.log(`Facture BROUILLON #${facture.id} générée pour auto-dispensation #${dispensation.id}`);
        } catch (factureErr: any) {
          this.logger.error(
            `Erreur facturation auto-dispensation #${dispensation.id}: ${factureErr?.message}${factureErr?.stack ? `\n${factureErr.stack}` : ''}`,
          );
        }
      } else {
        this.logger.warn(`FacturationService non disponible, facture non générée pour dispensation #${dispensation.id}`);
      }

      this.logger.log(
        `✅ Dispensation auto-créée #${dispensation.id} pour ordonnance #${event.ordonnanceId} (${aDispenser.length} ligne(s) dispensable(s), patient #${effectivePatientId})`,
      );
    } catch (error) {
      this.logger.error(
        `Échec auto-dispensation pour ordonnance #${event.ordonnanceId}: ${(error as Error).message}`,
      );
    }
  }

  @OnEvent(PAIEMENT_ENREGISTRE)
  async handlePaiementEnregistre(event: { factureId: number; userId: number; statutFacture: string; lignesFactureIds: number[] }) {
    try {
      this.logger.log('Evenement recu: paiement.enregistre facture #' + event.factureId);

      // ⚠️ IMPORTANT : le paiement ne change PAS le statut de dispensation.
      //    Une dispensation n'est « dispensée » (COMPLETE/PARTIELLE) qu'après
      //    l'action physique du pharmacien via `dispenser()`.
      //    Le statut métier (Payé / Payé–Non dispensé / Payé–Dispensé) est
      //    calculé côté frontend (WorkQueue) à partir du paiement (montantPaye)
      //    et du statut de dispensation.
      //    Avant : ce handler forçait COMPLETE au paiement → affichait
      //    « Dispensé » alors que le médicament n'avait pas été délivré.

      // Vérifier si des lignes de facture sont liées à des dispensations (log seul)
      const lignesFacture = await this.ligneFactureRepo.find({
        where: { factureId: event.factureId },
      });
      const dispensationIds = [...new Set(lignesFacture
        .map((l) => l.dispensationId)
        .filter((id): id is number => id != null))];

      if (dispensationIds.length === 0) return;
      this.logger.log(
        `Paiement #${event.factureId} lié à ${dispensationIds.length} dispensation(s) — statut inchangé (dispensation manuelle requise)`,
      );

      // Rafraîchir le cache pour refléter les montants payés (statut métier frontend)
      await this.bumpUserCacheVersion(event.userId);
    } catch (err: any) {
      this.logger.error('Erreur handler paiement dispensation: ' + err.message);
    }
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const versionKey = `pharmacie:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const versionKey = `pharmacie:cache-version:${userId}`;
    const current = await this.getUserCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
