import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Between } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import PDFDocument from 'pdfkit';
import { Facture, StatutFacture } from './facture.entity';
import { LigneFacture } from './ligne-facture.entity';
import { Paiement, StatutPaiement } from './paiement.entity';
import { Remise, TypeRemise } from './remise.entity';
import { Assurance } from './assurance.entity';
import { Tarif } from './tarif.entity';
import { CreateFactureDto } from './dto/create-facture.dto';
import { CreatePaiementDto } from './dto/create-paiement.dto';
import { CreateRemiseDto } from './dto/create-remise.dto';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CacheKeys } from '../common/cache/cache-keys';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { CurrencyService } from '../common/currency/currency.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

@Injectable()
export class FacturationService {
  private readonly logger = new Logger(FacturationService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Facture)
    private factureRepo: Repository<Facture>,
    @InjectRepository(LigneFacture)
    private ligneFactureRepo: Repository<LigneFacture>,
    @InjectRepository(Paiement)
    private paiementRepo: Repository<Paiement>,
    @InjectRepository(Remise)
    private remiseRepo: Repository<Remise>,
    @InjectRepository(Assurance)
    private assuranceRepo: Repository<Assurance>,
    @InjectRepository(Tarif)
    private tarifRepo: Repository<Tarif>,
    @InjectRepository(Dispensation)
    private dispensationRepo: Repository<Dispensation>,
    @InjectRepository(Consultation)
    private consultationRepo: Repository<Consultation>,
    @InjectRepository(Hospitalization)
    private hospitalizationRepo: Repository<Hospitalization>,
    private dataSource: DataSource,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly currencyService: CurrencyService,
    private readonly auditService: AuditService,
  ) {}

  // ========== FACTURES ==========

  async createFacture(
    dto: CreateFactureDto,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    const numeroFacture = await this.genererNumeroFacture(userId);

    const lignes = dto.lignes.map((l) => {
      const montantHT = l.prixUnitaire * l.quantite;
      const tauxTVA = l.tauxTVA || 0;
      const montantTVA = (montantHT * tauxTVA) / 100;
      const montantTTC = montantHT + montantTVA;

      return this.ligneFactureRepo.create({
        ...l,
        montantHT,
        montantTVA,
        montantTTC,
      });
    });

    const facture = this.factureRepo.create({
      ...dto,
      userId,
      creeParMembershipId: membershipId,
      numeroFacture,
      statut: StatutFacture.BROUILLON,
      lignes,
    });

    const savedFacture = await this.factureRepo.save(facture);
    savedFacture.calculerMontants();
    const finalFacture = await this.factureRepo.save(savedFacture);

    // ✅ AUDIT EXPLICIT: Création de facture
    this.auditService
      .logAsync({
        userId,
        membershipId,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.FACTURE,
        resourceId: finalFacture.id,
        endpoint: '/facturation/factures', // Endpoint approx ou passer via les params si possible
        httpMethod: 'POST',
        metadata: {
          numeroFacture: finalFacture.numeroFacture,
          total: finalFacture.montantNet,
        },
        success: true,
        containsSensitiveData: true, // Contient des infos financières/patientes
      })
      .catch((err) => this.logger.error('Audit failure', err));

    // ✅ Invalider cache après création
    await this.invalidateFacturationCache(userId);

    return finalFacture;
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getFactures(
    userId: number,
    page: number = 1,
    limit: number = 10,
    patientId?: number,
    statut?: StatutFacture,
    cursor?: string,
  ) {
    // ✅ Cache key basé sur les paramètres
    const filters = `${patientId || ''}:${statut || ''}`;
    const cacheVersion = await this.getFacturationCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.factures(userId, filters)}:v${cacheVersion}:${page || 'cursor'}:${limit}:${cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for factures list: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const query = this.factureRepo
      .createQueryBuilder('facture')
      .leftJoinAndSelect('facture.patient', 'patient')
      .where('facture.userId = :userId', { userId });

    if (patientId) {
      query.andWhere('facture.patientId = :patientId', { patientId });
    }

    if (statut) {
      query.andWhere('facture.statut = :statut', { statut });
    }

    // ✅ Pagination cursor-based (si cursor fourni) ou offset (compatibilité)
    let result;
    if (cursor) {
      result = await this.cursorPaginationService.paginate(
        query,
        cursor,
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
        .orderBy('facture.dateFacture', 'DESC')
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
   * ✅ OPTIMISÉ: QueryBuilder + Cache Redis + Isolation tenant stricte
   */
  async getFacture(id: number, userId: number): Promise<Facture> {
    // ✅ Cache key
    const cacheVersion = await this.getFacturationCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.facture(userId, id)}:v${cacheVersion}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<Facture>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for facture: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const facture = await this.factureRepo
      .createQueryBuilder('facture')
      .leftJoinAndSelect('facture.lignes', 'lignes')
      .leftJoinAndSelect('facture.paiements', 'paiements')
      .leftJoinAndSelect('facture.remises', 'remises')
      .leftJoinAndSelect('facture.assurance', 'assurance')
      .leftJoinAndSelect('facture.patient', 'patient')
      .leftJoinAndSelect('facture.consultation', 'consultation')
      .leftJoinAndSelect('facture.hospitalization', 'hospitalization')
      .where('facture.id = :id', { id })
      .andWhere('facture.userId = :userId', { userId })
      .getOne();

    if (!facture) {
      throw new NotFoundException('Facture non trouvée');
    }

    // Mettre en cache
    await this.cacheManager.set(
      cacheKey,
      facture,
      this.cacheKeys.TTL.DETAIL * 1000,
    );

    return facture;
  }

  /**
   * ✅ OPTIMISÉ: Vérification ownership + Invalidation cache
   */
  async updateFacture(
    id: number,
    dto: Partial<CreateFactureDto>,
    userId: number,
    membershipId: string,
    staffRole: StaffRole,
  ): Promise<Facture> {
    const facture = await this.getFacture(id, userId);

    if (facture.statut !== StatutFacture.BROUILLON) {
      throw new BadRequestException(
        'Seules les factures en brouillon peuvent être modifiées',
      );
    }

    // ✅ SÉCURITÉ: Vérifier ownership (seul le créateur peut modifier)
    if (
      facture.creeParMembershipId &&
      facture.creeParMembershipId !== membershipId &&
      staffRole !== StaffRole.ADMIN_HOPITAL
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les factures que vous avez créées',
      );
    }

    // Mettre à jour les lignes si fournies
    if (dto.lignes) {
      // Supprimer les anciennes lignes
      await this.ligneFactureRepo.delete({ factureId: id });

      // Créer les nouvelles lignes
      const lignes = dto.lignes.map((l) => {
        const montantHT = l.prixUnitaire * l.quantite;
        const tauxTVA = l.tauxTVA || 0;
        const montantTVA = (montantHT * tauxTVA) / 100;
        const montantTTC = montantHT + montantTVA;

        return this.ligneFactureRepo.create({
          ...l,
          factureId: id,
          montantHT,
          montantTVA,
          montantTTC,
        });
      });

      await this.ligneFactureRepo.save(lignes);
      facture.lignes = lignes;
    }

    // Mettre à jour les autres champs
    if (dto.patientId) facture.patientId = dto.patientId;
    if (dto.dateFacture)
      facture.dateFacture =
        typeof dto.dateFacture === 'string'
          ? new Date(dto.dateFacture)
          : dto.dateFacture;
    if (dto.dateEcheance)
      facture.dateEcheance =
        typeof dto.dateEcheance === 'string'
          ? new Date(dto.dateEcheance)
          : dto.dateEcheance;
    if (dto.notes) facture.notes = dto.notes;

    facture.calculerMontants();
    const updated = await this.factureRepo.save(facture);

    // ✅ Invalider cache après modification
    await this.invalidateFacturationCache(userId, id);

    return updated;
  }

  /**
   * ✅ OPTIMISÉ: Vérification ADMIN_HOPITAL + Invalidation cache
   */
  async deleteFacture(
    id: number,
    userId: number,
    membershipId: string,
    staffRole: StaffRole,
  ): Promise<void> {
    // ✅ SÉCURITÉ: Seul ADMIN_HOPITAL peut supprimer
    if (staffRole !== StaffRole.ADMIN_HOPITAL) {
      throw new ForbiddenException(
        "Seul l'administrateur hôpital peut supprimer une facture",
      );
    }

    const facture = await this.getFacture(id, userId);

    if (facture.statut !== StatutFacture.BROUILLON) {
      throw new BadRequestException(
        'Seules les factures en brouillon peuvent être supprimées',
      );
    }

    // Supprimer les lignes associées
    await this.ligneFactureRepo.delete({ factureId: id });

    // Supprimer la facture
    await this.factureRepo.remove(facture);

    // ✅ AUDIT EXPLICIT: Suppression de facture
    this.auditService
      .logAsync({
        userId,
        membershipId,
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.FACTURE,
        resourceId: id,
        endpoint: `/facturation/factures/${id}`,
        httpMethod: 'DELETE',
        metadata: { numeroFacture: facture.numeroFacture },
        success: true,
      })
      .catch((err) => this.logger.error('Audit failure', err));

    // ✅ Invalider cache après suppression
    await this.invalidateFacturationCache(userId, id);
  }

  async validerFacture(
    id: number,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    const facture = await this.getFacture(id, userId);

    if (facture.statut !== StatutFacture.BROUILLON) {
      throw new BadRequestException(
        'Seules les factures en brouillon peuvent être validées',
      );
    }

    if (!facture.lignes || facture.lignes.length === 0) {
      throw new BadRequestException(
        'Une facture doit avoir au moins une ligne',
      );
    }

    facture.statut = StatutFacture.VALIDEE;
    facture.valideeParMembershipId = membershipId;
    facture.dateValidation = new Date();

    const saved = await this.factureRepo.save(facture);

    // ✅ AUDIT EXPLICIT: Validation de facture
    this.auditService
      .logAsync({
        userId,
        membershipId,
        action: AuditAction.VALIDATE,
        resourceType: AuditResourceType.FACTURE,
        resourceId: id,
        endpoint: `/facturation/factures/${id}/valider`,
        httpMethod: 'PATCH',
        metadata: { numeroFacture: facture.numeroFacture },
        success: true,
      })
      .catch((err) => this.logger.error('Audit failure', err));

    // ✅ Invalider cache après validation
    await this.invalidateFacturationCache(userId, id);

    return saved;
  }

  // ========== GÉNÉRATION AUTOMATIQUE ==========

  async genererFactureDispensation(
    dispensationId: number,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    const dispensation = await this.dispensationRepo
      .createQueryBuilder('dispensation')
      .leftJoinAndSelect('dispensation.lignes', 'lignes')
      .leftJoinAndSelect('lignes.medicament', 'medicament')
      .leftJoinAndSelect('dispensation.patient', 'patient')
      .where('dispensation.id = :dispensationId', { dispensationId })
      .andWhere('dispensation.userId = :userId', { userId })
      .getOne();

    if (!dispensation) {
      throw new NotFoundException('Dispensation non trouvée');
    }

    // Vérifier si une facture existe déjà
    const factureExistante = await this.factureRepo.findOne({
      where: {
        userId,
        lignes: {
          dispensationId,
        },
      },
    });

    if (factureExistante) {
      throw new BadRequestException(
        'Une facture existe déjà pour cette dispensation',
      );
    }

    const numeroFacture = await this.genererNumeroFacture(userId);

    const lignes = dispensation.lignes
      .filter((l) => l.quantiteDispensée > 0)
      .map((l) => {
        // Récupérer le prix depuis le médicament si non défini dans la ligne
        const prixUnitaire = Number(
          l.prixUnitaire || l.medicament?.prixVente || 0,
        );
        const quantite = l.quantiteDispensée;
        const montantHT = prixUnitaire * quantite;
        const tauxTVA = 18; // Par défaut 18%
        const montantTVA = (montantHT * tauxTVA) / 100;
        const montantTTC = montantHT + montantTVA;

        return this.ligneFactureRepo.create({
          type: 'MEDICAMENT' as any,
          description: `${l.medicament.nom} - ${l.quantiteDispensée} unité(s)`,
          quantite,
          prixUnitaire,
          tauxTVA,
          montantHT,
          montantTVA,
          montantTTC,
          dispensationId,
        });
      });

    const facture = this.factureRepo.create({
      userId,
      patientId: dispensation.patientId,
      numeroFacture,
      dateFacture: new Date(),
      type: 'PHARMACIE' as any,
      statut: StatutFacture.BROUILLON,
      creeParMembershipId: membershipId,
      lignes,
    });

    const savedFacture = await this.factureRepo.save(facture);
    savedFacture.calculerMontants();
    const finalFacture = await this.factureRepo.save(savedFacture);
    await this.invalidateFacturationCache(userId, finalFacture.id);
    return finalFacture;
  }

  // ========== PAIEMENTS ==========

  async enregistrerPaiement(
    dto: CreatePaiementDto,
    userId: number,
    membershipId: string,
  ): Promise<Paiement> {
    return await this.dataSource.transaction(async (manager) => {
      const facture = await manager.findOne(Facture, {
        where: { id: dto.factureId, userId },
        relations: ['paiements', 'patient', 'lignes', 'remises', 'assurance'],
      });

      if (!facture) {
        throw new NotFoundException('Facture non trouvée');
      }

      if (facture.statut === StatutFacture.ANNULEE) {
        throw new BadRequestException(
          'Impossible de payer une facture annulée',
        );
      }

      if (dto.montant > facture.montantRestant) {
        throw new BadRequestException(
          'Le montant du paiement dépasse le montant restant',
        );
      }

      const paiement = manager.create(Paiement, {
        ...dto,
        userId,
        patientId: facture.patientId,
        encaisseParMembershipId: membershipId,
        statut: StatutPaiement.VALIDE,
      });

      const savedPaiement = await manager.save(paiement);

      // Recalculer les montants de la facture
      facture.paiements = await manager.find(Paiement, {
        where: { factureId: facture.id },
      });
      facture.calculerMontants();

      // Mettre à jour le statut
      if (facture.montantRestant <= 0) {
        facture.statut = StatutFacture.PAYEE;
      } else if (facture.montantPaye > 0) {
        facture.statut = StatutFacture.PARTIELLE;
      }

      await manager.save(facture);

      // ✅ Invalider cache après paiement
      await this.invalidateFacturationCache(userId, dto.factureId);

      return savedPaiement;
    });
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
   */
  async getPaiementsByFacture(
    factureId: number,
    userId: number,
  ): Promise<Paiement[]> {
    // Vérifier que la facture existe et appartient à l'utilisateur
    const facture = await this.factureRepo.findOne({
      where: { id: factureId, userId },
    });

    if (!facture) {
      throw new NotFoundException('Facture non trouvée');
    }

    // ✅ QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
    return await this.paiementRepo
      .createQueryBuilder('paiement')
      .leftJoinAndSelect(
        'paiement.encaisseParMembership',
        'encaisseParMembership',
      )
      .leftJoinAndSelect('encaisseParMembership.identity', 'identity')
      .where('paiement.factureId = :factureId', { factureId })
      .andWhere('paiement.userId = :userId', { userId })
      .orderBy('paiement.datePaiement', 'DESC')
      .addOrderBy('paiement.createdAt', 'DESC')
      .getMany();
  }

  // ========== REMISES ==========

  async appliquerRemise(
    factureId: number,
    dto: CreateRemiseDto,
    userId: number,
    membershipId: string,
  ): Promise<Remise> {
    return await this.dataSource.transaction(async (manager) => {
      const facture = await manager.findOne(Facture, {
        where: { id: factureId, userId },
        relations: ['remises'],
      });

      if (!facture) {
        throw new NotFoundException('Facture non trouvée');
      }

      if (facture.statut !== StatutFacture.BROUILLON) {
        throw new BadRequestException(
          "Les remises ne peuvent être appliquées qu'aux factures en brouillon",
        );
      }

      let montant = 0;
      if (dto.type === TypeRemise.POURCENTAGE) {
        montant = (facture.montantTTC * dto.valeur) / 100;
      } else {
        montant = dto.valeur;
      }

      if (montant > facture.montantTTC) {
        throw new BadRequestException(
          'Le montant de la remise ne peut pas dépasser le montant TTC',
        );
      }

      const remise = manager.create(Remise, {
        ...dto,
        factureId,
        montant,
        accordeeParMembershipId: membershipId,
      });

      const savedRemise = await manager.save(remise);

      // Recalculer les montants
      facture.remises = await manager.find(Remise, {
        where: { factureId },
      });
      facture.calculerMontants();
      await manager.save(facture);

      // ✅ Invalider cache après remise
      await this.invalidateFacturationCache(userId, factureId);

      return savedRemise;
    });
  }

  // ========== UTILITAIRES ==========

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   */
  async getTarifs(
    userId: number,
    options?: {
      type?: string;
      isActive?: boolean | string;
      page?: number;
      limit?: number;
      cursor?: string;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;

    // ✅ Cache key basé sur les paramètres
    const filters = `${options?.type || ''}:${options?.isActive || ''}`;
    const cacheKey =
      this.cacheKeys.tarif(userId, filters) +
      `:${page || 'cursor'}:${limit}:${options?.cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for tarifs list: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé
    const query = this.tarifRepo
      .createQueryBuilder('tarif')
      .where('tarif.userId = :userId', { userId });

    if (options?.type) {
      query.andWhere('tarif.type = :type', { type: options.type });
    }

    if (options?.isActive !== undefined) {
      const isActiveBool =
        options.isActive === true ||
        options.isActive === 'true' ||
        options.isActive === '1';
      query.andWhere('tarif.isActive = :isActive', {
        isActive: isActiveBool,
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
        'ASC',
      );
    } else {
      // Fallback: pagination offset
      const skip = (page - 1) * limit;
      const [items, total] = await query
        .skip(skip)
        .take(limit)
        .orderBy('tarif.libelle', 'ASC')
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
  async getAssurances(
    userId: number,
    options?: {
      isActive?: boolean | string;
      page?: number;
      limit?: number;
      cursor?: string;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;

    // ✅ Cache key basé sur les paramètres
    const filters = `${options?.isActive || ''}`;
    const cacheKey =
      this.cacheKeys.assurance(userId, filters) +
      `:${page || 'cursor'}:${limit}:${options?.cursor || 'first'}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for assurances list: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé
    const query = this.assuranceRepo
      .createQueryBuilder('assurance')
      .where('assurance.userId = :userId', { userId });

    if (options?.isActive !== undefined) {
      const isActiveBool =
        options.isActive === true ||
        options.isActive === 'true' ||
        options.isActive === '1';
      query.andWhere('assurance.isActive = :isActive', {
        isActive: isActiveBool,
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
        'ASC',
      );
    } else {
      // Fallback: pagination offset
      const skip = (page - 1) * limit;
      const [items, total] = await query
        .skip(skip)
        .take(limit)
        .orderBy('assurance.nom', 'ASC')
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

  private async genererNumeroFacture(userId: number): Promise<string> {
    const year = new Date().getFullYear();
    const startOfYear = new Date(year, 0, 1);
    const endOfYear = new Date(year, 11, 31);

    // Utiliser une boucle pour garantir l'unicité du numéro
    let attempts = 0;
    const maxAttempts = 100;

    while (attempts < maxAttempts) {
      // Compter les factures existantes pour cette année
      const count = await this.factureRepo.count({
        where: {
          userId,
          dateFacture: Between(startOfYear, endOfYear),
        },
      });

      const nextNum = count + 1;
      const numeroFacture = `FACT-${year}-${String(nextNum).padStart(5, '0')}`;

      // Vérifier si ce numéro existe déjà (pour éviter les doublons en cas de création simultanée)
      const existing = await this.factureRepo.findOne({
        where: {
          numeroFacture,
          userId,
        },
      });

      if (!existing) {
        return numeroFacture;
      }

      attempts++;
      // Attendre un peu avant de réessayer (pour éviter les collisions en cas de création simultanée)
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Si on n'a pas trouvé de numéro unique après maxAttempts tentatives, utiliser un timestamp
    const timestamp = Date.now();
    return `FACT-${year}-${String(timestamp).slice(-5)}`;
  }

  async genererPDF(id: number, userId: number): Promise<Buffer> {
    const facture = await this.getFacture(id, userId);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers: Buffer[] = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(buffers);
        resolve(pdfBuffer);
      });
      doc.on('error', reject);

      // En-tête
      doc.fontSize(20).text('FACTURE', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`N° ${facture.numeroFacture}`, { align: 'center' });
      doc.moveDown(2);

      // Informations patient
      doc.fontSize(14).text('INFORMATIONS CLIENT', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(10);
      if (facture.patient) {
        doc.text(
          `Nom: ${facture.patient.firstName} ${facture.patient.lastName}`,
        );
        if (facture.patient.phone) {
          doc.text(`Téléphone: ${facture.patient.phone}`);
        }
        if (facture.patient.address) {
          doc.text(`Adresse: ${facture.patient.address}`);
        }
      }
      doc.moveDown();

      // Informations facture
      doc.fontSize(14).text('INFORMATIONS FACTURE', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(10);
      doc.text(
        `Date: ${new Date(facture.dateFacture).toLocaleDateString('fr-FR')}`,
      );
      if (facture.dateEcheance) {
        doc.text(
          `Date d'échéance: ${new Date(facture.dateEcheance).toLocaleDateString('fr-FR')}`,
        );
      }
      doc.text(`Statut: ${facture.statut}`);
      if (facture.assurance) {
        doc.text(
          `Assurance: ${facture.assurance.nom} (${facture.assurance.tauxPriseEnCharge}%)`,
        );
      }
      doc.moveDown();

      // Lignes de facture
      doc.fontSize(14).text('DÉTAIL DES PRESTATIONS', { underline: true });
      doc.moveDown(0.5);

      const tableTop = doc.y;
      const itemHeight = 20;
      let currentY = tableTop;

      // En-têtes de tableau
      doc.fontSize(9).font('Helvetica-Bold');
      doc.text('Description', 50, currentY);
      doc.text('Qté', 300, currentY);
      doc.text('P.U.', 350, currentY);
      doc.text('TVA %', 400, currentY);
      doc.text('Total TTC', 450, currentY, { width: 100, align: 'right' });
      currentY += itemHeight;

      // Ligne de séparation
      doc.moveTo(50, currentY).lineTo(550, currentY).stroke();
      currentY += 5;

      // Lignes de facture
      doc.font('Helvetica').fontSize(9);
      facture.lignes?.forEach((ligne) => {
        if (currentY > 700) {
          doc.addPage();
          currentY = 50;
        }
        doc.text(ligne.description, 50, currentY, { width: 240 });
        doc.text(ligne.quantite.toString(), 300, currentY);
        doc.text(`${ligne.prixUnitaire} FC`, 350, currentY);
        doc.text(`${ligne.tauxTVA || 0}%`, 400, currentY);
        doc.text(`${ligne.montantTTC} FC`, 450, currentY, {
          width: 100,
          align: 'right',
        });
        currentY += itemHeight;
      });

      currentY += 10;
      doc.moveTo(50, currentY).lineTo(550, currentY).stroke();
      currentY += 15;

      // Totaux
      doc.fontSize(10);
      doc.text(`Montant HT: ${facture.montantHT} FC`, 400, currentY, {
        width: 150,
        align: 'right',
      });
      currentY += 15;
      doc.text(`TVA: ${facture.montantTVA} FC`, 400, currentY, {
        width: 150,
        align: 'right',
      });
      currentY += 15;
      doc.text(`Montant TTC: ${facture.montantTTC} FC`, 400, currentY, {
        width: 150,
        align: 'right',
      });
      currentY += 15;

      if (facture.montantRemise > 0) {
        doc.text(`Remises: -${facture.montantRemise} FC`, 400, currentY, {
          width: 150,
          align: 'right',
        });
        currentY += 15;
      }

      doc.fontSize(12).font('Helvetica-Bold');
      doc.text(`Montant Net: ${facture.montantNet} FC`, 400, currentY, {
        width: 150,
        align: 'right',
      });
      currentY += 20;

      if (facture.assurance) {
        doc.fontSize(10).font('Helvetica');
        doc.text(
          `Prise en charge Assurance: ${facture.montantAssurance} FC`,
          400,
          currentY,
          {
            width: 150,
            align: 'right',
          },
        );
        currentY += 15;
        doc.text(
          `Montant Patient: ${facture.montantPatient} FC`,
          400,
          currentY,
          {
            width: 150,
            align: 'right',
          },
        );
        currentY += 20;
      }

      doc.fontSize(10).font('Helvetica');
      doc.text(`Montant Payé: ${facture.montantPaye} FC`, 400, currentY, {
        width: 150,
        align: 'right',
      });
      currentY += 15;
      doc.fontSize(11).font('Helvetica-Bold');
      // Utiliser fillColor au lieu de color dans les options
      doc.fillColor(facture.montantRestant > 0 ? 'red' : 'green');
      doc.text(`Reste à Payer: ${facture.montantRestant} FC`, 400, currentY, {
        width: 150,
        align: 'right',
      });

      // Notes
      if (facture.notes) {
        currentY += 30;
        doc.fontSize(10).font('Helvetica');
        doc.text('Notes:', 50, currentY);
        currentY += 15;
        doc.text(facture.notes, 50, currentY, { width: 500 });
      }

      // Conditions de paiement
      if (facture.conditionsPaiement) {
        currentY += 30;
        doc.fontSize(10).font('Helvetica');
        doc.text('Conditions de paiement:', 50, currentY);
        currentY += 15;
        doc.text(facture.conditionsPaiement, 50, currentY, { width: 500 });
      }

      // Pied de page
      const pageHeight = doc.page.height;
      doc.fontSize(8).font('Helvetica');
      doc.text(
        `Généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}`,
        50,
        pageHeight - 30,
        { align: 'center', width: 500 },
      );

      doc.end();
    });
  }

  // ========== STATISTIQUES ADMIN ==========

  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + QueryBuilder optimisé
   */
  async getStatistiquesFacturation(
    userId: number,
    startDate?: Date,
    endDate?: Date,
  ) {
    const cacheVersion = await this.getFacturationCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.statsFacturation(userId, startDate?.toISOString(), endDate?.toISOString())}:global:v${cacheVersion}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for stats facturation: ${cacheKey}`);
      return cached;
    }

    const baseQb = this.factureRepo
      .createQueryBuilder('facture')
      .where('facture.userId = :userId', { userId });

    if (startDate) {
      baseQb.andWhere('facture.dateFacture >= :startDate', { startDate });
    }
    if (endDate) {
      baseQb.andWhere('facture.dateFacture <= :endDate', { endDate });
    }

    const [summaryRaw, monthlyRaw] = await Promise.all([
      baseQb
        .clone()
        .select('COUNT(*)', 'totalFactures')
        .addSelect(
          `SUM(CASE WHEN facture.statut = :statutPayee OR facture.montantRestant <= 0 THEN 1 ELSE 0 END)`,
          'facturesPayees',
        )
        .addSelect(
          `SUM(CASE WHEN facture.montantRestant > 0 THEN 1 ELSE 0 END)`,
          'facturesNonPayees',
        )
        .addSelect(
          `SUM(CASE WHEN facture.statut = :statutValidee THEN 1 ELSE 0 END)`,
          'facturesValidees',
        )
        .addSelect(
          `SUM(CASE WHEN facture.statut = :statutBrouillon THEN 1 ELSE 0 END)`,
          'facturesBrouillon',
        )
        .addSelect(
          `SUM(CASE WHEN facture.statut = :statutAnnulee THEN 1 ELSE 0 END)`,
          'facturesAnnulees',
        )
        .addSelect('COALESCE(SUM(facture.montantHT), 0)', 'montantTotalHT')
        .addSelect('COALESCE(SUM(facture.montantTTC), 0)', 'montantTotalTTC')
        .addSelect('COALESCE(SUM(facture.montantNet), 0)', 'montantTotalNet')
        .addSelect('COALESCE(SUM(facture.montantPaye), 0)', 'montantTotalPaye')
        .addSelect(
          'COALESCE(SUM(facture.montantRestant), 0)',
          'montantTotalRestant',
        )
        .addSelect(
          'COALESCE(SUM(facture.montantRemise), 0)',
          'montantTotalRemises',
        )
        .addSelect(
          `COALESCE(SUM(CASE WHEN facture.statut = :statutPayee OR facture.montantRestant <= 0 THEN facture.montantNet ELSE 0 END), 0)`,
          'montantPaye',
        )
        .addSelect(
          `COALESCE(SUM(CASE WHEN facture.montantRestant > 0 THEN facture.montantRestant ELSE 0 END), 0)`,
          'montantNonPaye',
        )
        .setParameters({
          statutPayee: StatutFacture.PAYEE,
          statutValidee: StatutFacture.VALIDEE,
          statutBrouillon: StatutFacture.BROUILLON,
          statutAnnulee: StatutFacture.ANNULEE,
        })
        .getRawOne(),
      baseQb
        .clone()
        .select(`TO_CHAR(facture.dateFacture, 'YYYY-MM')`, 'mois')
        .addSelect('COUNT(*)', 'total')
        .addSelect(
          `SUM(CASE WHEN facture.montantRestant <= 0 THEN 1 ELSE 0 END)`,
          'payees',
        )
        .addSelect(
          `SUM(CASE WHEN facture.montantRestant > 0 THEN 1 ELSE 0 END)`,
          'nonPayees',
        )
        .addSelect(
          `COALESCE(SUM(CASE WHEN facture.montantRestant <= 0 THEN facture.montantNet ELSE 0 END), 0)`,
          'montantPaye',
        )
        .addSelect(
          `COALESCE(SUM(CASE WHEN facture.montantRestant > 0 THEN facture.montantRestant ELSE 0 END), 0)`,
          'montantNonPaye',
        )
        .groupBy('mois')
        .orderBy('mois', 'ASC')
        .getRawMany<{
          mois: string;
          total: string;
          payees: string;
          nonPayees: string;
          montantPaye: string;
          montantNonPaye: string;
        }>(),
    ]);

    const totalFactures = Number(summaryRaw?.totalFactures || 0);
    const facturesPayees = Number(summaryRaw?.facturesPayees || 0);
    const facturesNonPayees = Number(summaryRaw?.facturesNonPayees || 0);
    const facturesValidees = Number(summaryRaw?.facturesValidees || 0);
    const facturesBrouillon = Number(summaryRaw?.facturesBrouillon || 0);
    const facturesAnnulees = Number(summaryRaw?.facturesAnnulees || 0);

    const montantTotalHT = Number(summaryRaw?.montantTotalHT || 0);
    const montantTotalTTC = Number(summaryRaw?.montantTotalTTC || 0);
    const montantTotalNet = Number(summaryRaw?.montantTotalNet || 0);
    const montantTotalPaye = Number(summaryRaw?.montantTotalPaye || 0);
    const montantTotalRestant = Number(summaryRaw?.montantTotalRestant || 0);
    const montantTotalRemises = Number(summaryRaw?.montantTotalRemises || 0);
    const montantPaye = Number(summaryRaw?.montantPaye || 0);
    const montantNonPaye = Number(summaryRaw?.montantNonPaye || 0);

    // ✅ NOUVEAU : Convertir les montants principaux en toutes devises
    const montantsMultidevises = {
      totalPaye: await this.currencyService.convertToAll(
        montantTotalPaye,
        'FC',
      ),
      totalRestant: await this.currencyService.convertToAll(
        montantTotalRestant,
        'FC',
      ),
      totalNet: await this.currencyService.convertToAll(montantTotalNet, 'FC'),
    };

    const result = {
      periode: {
        startDate: startDate || null,
        endDate: endDate || null,
      },
      resume: {
        totalFactures,
        facturesPayees,
        facturesNonPayees,
        facturesValidees,
        facturesBrouillon,
        facturesAnnulees,
      },
      montants: {
        totalHT: montantTotalHT,
        totalTTC: montantTotalTTC,
        totalNet: montantTotalNet,
        totalPaye: montantTotalPaye,
        totalRestant: montantTotalRestant,
        totalRemises: montantTotalRemises,
        montantPaye,
        montantNonPaye,
      },
      montantsMultidevises, // ✅ NOUVEAU : Montants dans toutes les devises
      statsParMois: monthlyRaw.map((row) => ({
        mois: row.mois,
        total: Number(row.total || 0),
        payees: Number(row.payees || 0),
        nonPayees: Number(row.nonPayees || 0),
        montantPaye: Number(row.montantPaye || 0),
        montantNonPaye: Number(row.montantNonPaye || 0),
      })),
    };

    // Mettre en cache (TTL: 5 minutes pour les stats)
    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.STATS * 1000,
    );

    return result;
  }

  /**
   * Statistiques des moyens de paiement
   */
  async getStatsMoyensPaiement(
    userId: number,
    startDate?: Date,
    endDate?: Date,
  ) {
    const cacheVersion = await this.getFacturationCacheVersion(userId);
    const cacheKey = `${this.cacheKeys.statsFacturation(
      userId,
      startDate?.toISOString(),
      endDate?.toISOString(),
    )}:payments:v${cacheVersion}`;

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      return cached;
    }

    const query = this.paiementRepo
      .createQueryBuilder('p')
      .leftJoin('p.facture', 'f')
      .select('p.modePaiement', 'moyen')
      .addSelect('COUNT(*)', 'nombre')
      .addSelect('COALESCE(SUM(p.montant), 0)', 'montant')
      .where('f.userId = :userId', { userId })
      .andWhere('p.statut = :statut', { statut: StatutPaiement.VALIDE });

    if (startDate) {
      query.andWhere('p.datePaiement >= :startDate', { startDate });
    }
    if (endDate) {
      query.andWhere('p.datePaiement <= :endDate', { endDate });
    }

    const rows = await query.groupBy('p.modePaiement').getRawMany<{
      moyen: string;
      nombre: string;
      montant: string;
    }>();

    const totalPaiements = rows.reduce(
      (sum, row) => sum + Number(row.nombre || 0),
      0,
    );
    const montantTotal = rows.reduce(
      (sum, row) => sum + Number(row.montant || 0),
      0,
    );

    const result = {
      moyensPaiement: rows.map((row) => {
        const nombre = Number(row.nombre || 0);
        const montant = Number(row.montant || 0);
        return {
          moyen: row.moyen,
          nombre,
          montant,
          pourcentage: totalPaiements > 0 ? (nombre / totalPaiements) * 100 : 0,
        };
      }),
      totalPaiements,
      montantTotal,
    };

    await this.cacheManager.set(
      cacheKey,
      result,
      this.cacheKeys.TTL.STATS * 1000,
    );
    return result;
  }

  private async getFacturationCacheVersion(userId: number): Promise<number> {
    const versionKey = `facturation:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpFacturationCacheVersion(userId: number): Promise<void> {
    const versionKey = `facturation:cache-version:${userId}`;
    const current = await this.getFacturationCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }

  private async invalidateFacturationCache(
    userId: number,
    factureId?: number,
  ): Promise<void> {
    await this.bumpFacturationCacheVersion(userId);
    if (factureId) {
      await this.cacheManager.del(this.cacheKeys.facture(userId, factureId));
    }
    await this.cacheManager.del(this.cacheKeys.factures(userId));
  }
}
