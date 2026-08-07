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
import { Facture, StatutFacture, TypeFacture } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { Paiement, StatutPaiement, ModePaiement } from './paiement.entity';
import { Remise, TypeRemise } from './remise.entity';
import { Assurance } from './assurance.entity';
import { Tarif, TypeTarif } from './tarif.entity';
import { Caution, StatutCaution, MouvementCaution, TypeMouvementCaution } from './caution.entity';
import { CreateFactureDto } from './dto/create-facture.dto';
import { CreatePaiementDto } from './dto/create-paiement.dto';
import { CreateRemiseDto } from './dto/create-remise.dto';
import { CreateCautionDto, RembourserCautionDto, DeduireCautionDto } from './dto/create-caution.dto';
import { CreateTarifDto, UpdateTarifDto } from './dto/create-tarif.dto';
import { CreateAssuranceDto, UpdateAssuranceDto } from './dto/create-assurance.dto';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CacheKeys } from '../common/cache/cache-keys';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { Department } from '../department/department.entity';
import { CurrencyService } from '../common/currency/currency.service';
import { AuditService } from '../audit/audit.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PAIEMENT_ENREGISTRE } from './events/finances.events';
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
    @InjectRepository(Caution)
    private cautionRepo: Repository<Caution>,
    @InjectRepository(MouvementCaution)
    private mouvementCautionRepo: Repository<MouvementCaution>,
    @InjectRepository(Dispensation)
    private dispensationRepo: Repository<Dispensation>,
    @InjectRepository(Consultation)
    private consultationRepo: Repository<Consultation>,
    @InjectRepository(Hospitalization)
    private hospitalizationRepo: Repository<Hospitalization>,
    @InjectRepository(Department)
    private departmentRepo: Repository<Department>,
    private dataSource: DataSource,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly currencyService: CurrencyService,
    private readonly auditService: AuditService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ========== FACTURES ==========

  async createFacture(
    dto: CreateFactureDto,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    const numeroFacture = await this.genererNumeroFacture(userId);

    return await this.dataSource.transaction(async (manager) => {
      const lignes = dto.lignes.map((l) => {
        const montantHT = l.prixUnitaire * l.quantite;
        const tauxTVA = l.tauxTVA || 0;
        const montantTVA = (montantHT * tauxTVA) / 100;
        const montantTTC = montantHT + montantTVA;

        return manager.create(LigneFacture, {
          ...l,
          montantHT,
          montantTVA,
          montantTTC,
        });
      });

      const facture = manager.create(Facture, {
        ...dto,
        userId,
        creeParMembershipId: membershipId,
        numeroFacture,
        statut: StatutFacture.BROUILLON,
        lignes,
      } as any);

      const savedFacture = await manager.save(facture);
      savedFacture.calculerMontants();
      const finalFacture = await manager.save(savedFacture);

    // ✅ AUDIT EXPLICIT: Création de facture
    this.auditService
      .logAsync({
        userId,
        membershipId,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.FACTURE,
        resourceId: finalFacture.id,
        endpoint: '/facturation/factures',
        httpMethod: 'POST',
        metadata: {
          numeroFacture: finalFacture.numeroFacture,
          total: finalFacture.montantNet,
        },
        success: true,
        containsSensitiveData: true,
      })
      .catch((err) => this.logger.error('Audit failure', err));

    // ✅ Invalider cache après création
    await this.invalidateFacturationCache(userId);

      return finalFacture;
    });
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
        .addOrderBy('facture.createdAt', 'DESC')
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

    return await this.dataSource.transaction(async (manager) => {
      // Mettre à jour les lignes si fournies
      if (dto.lignes) {
        await manager.delete(LigneFacture, { factureId: id });

        const lignes = dto.lignes.map((l) => {
          const montantHT = l.prixUnitaire * l.quantite;
          const tauxTVA = l.tauxTVA || 0;
          const montantTVA = (montantHT * tauxTVA) / 100;
          const montantTTC = montantHT + montantTVA;

          return manager.create(LigneFacture, {
            ...l,
            factureId: id,
            montantHT,
            montantTVA,
            montantTTC,
          });
        });

        await manager.save(lignes);
        facture.lignes = lignes;
      }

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
      const updated = await manager.save(facture);

      await this.invalidateFacturationCache(userId, id);

      return updated;
    });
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

  async annulerFacture(
    id: number,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    const facture = await this.getFacture(id, userId);

    if (facture.statut === StatutFacture.ANNULEE) {
      throw new BadRequestException('Cette facture est deja annulee');
    }

    if (facture.statut === StatutFacture.PAYEE) {
      throw new BadRequestException(
        'Impossible d annuler une facture deja payee. Effectuez un remboursement.',
      );
    }

    facture.statut = StatutFacture.ANNULEE;
    facture.notes = (facture.notes || '') + ' [Annulee le ' + new Date().toISOString().slice(0, 10) + ' par ' + membershipId + ']';

    const saved = await this.factureRepo.save(facture);
    await this.invalidateFacturationCache(userId, id);

    this.logger.log('Facture #' + id + ' annulee');

    return saved;
  }

  // ========== GÉNÉRATION AUTOMATIQUE ==========

  /**
   * Génère (ou met à jour) la facture BROUILLON associée à une dispensation.
   *
   * ✅ Idempotence : une seule facture par dispensation (clé `dispensationId`).
   * ✅ Tarif récupéré depuis le catalogue (`medicament.prixVente`) — jamais codé en dur.
   * ✅ Statut BROUILLON.
   * ✅ Upsert : si la facture existe déjà, ses lignes et montants sont recalculés
   *    (quantités réellement dispensées), sans jamais créer de doublon.
   */
  async genererFactureDispensation(
    dispensationId: number,
    userId: number,
    membershipId: string,
    consultationId?: number,
    hospitalizationId?: number,
  ): Promise<Facture> {
    // QueryBuilder optimisé avec leftJoinAndSelect (anti N+1)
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

    // ════════════════════════════════════════════════
    // Calcul des lignes : tarif depuis le catalogue
    // ════════════════════════════════════════════════
    const lignesData: any[] = [];
    for (const l of dispensation.lignes) {
      const qte = l.quantiteDispensée || l.quantitePrescrite || 0;
      if (qte <= 0) continue;

      const medicamentNom = l.medicament?.nom || `Médicament #${l.medicamentId || '?'}`;
      // ✅ Tarif de référence depuis le catalogue (prix de vente du médicament),
      //    fallback sur le prix copié sur la ligne (rétrocompat).
      let prix = 0;
      if (l.medicament?.prixVente && Number(l.medicament.prixVente) > 0) {
        prix = Number(l.medicament.prixVente);
      } else if (l.prixUnitaire && Number(l.prixUnitaire) > 0) {
        prix = Number(l.prixUnitaire);
      }
      const montantHT = Math.round(prix * qte * 100) / 100;

      lignesData.push({
        type: TypeLigneFacture.MEDICAMENT,
        description: `${medicamentNom} — ${qte} unité(s)`,
        ligneDispensationId: l.id,
        quantite: qte,
        prixUnitaire: prix,
        tauxTVA: 0,
        montantHT,
        montantTVA: 0,
        montantTTC: montantHT,
        dispensationId,
      });
    }

    if (lignesData.length === 0) {
      throw new BadRequestException('Aucune ligne à facturer pour cette dispensation');
    }

    const totalHT = lignesData.reduce((s, ld) => s + ld.montantHT, 0);

    return await this.dataSource.transaction(async (manager) => {
      // ════════════════════════════════════════════════
      // IDEMPOTENCE : chercher la facture existante
      // ════════════════════════════════════════════════
      const factureExistante = await manager.findOne(Facture, {
        where: { dispensationId, userId } as any,
      });

      if (factureExistante) {
        // ✅ Upsert : remplacer les lignes et recalculer les totaux.
        //    ⚠️ NE JAMAIS écraser les montants payés ni recréer le montantRestant
        //    sans tenir compte des paiements déjà enregistrés.
        await manager.delete(LigneFacture, { factureId: factureExistante.id });

        for (const ld of lignesData) {
          await manager.insert(LigneFacture, { ...ld, factureId: factureExistante.id });
        }

        factureExistante.consultationId = consultationId || dispensation.consultationId || factureExistante.consultationId;
        factureExistante.hospitalizationId = hospitalizationId || dispensation.hospitalizationId || factureExistante.hospitalizationId;
        factureExistante.patientId = dispensation.patientId ?? factureExistante.patientId;
        factureExistante.nomClient = dispensation.nomClient ?? factureExistante.nomClient;
        factureExistante.montantHT = totalHT;
        factureExistante.montantTTC = totalHT;
        factureExistante.montantNet = totalHT;

        // ✅ Conserver le montant déjà payé et recalculer le RESTANT.
        //    (Le paiement n'efface jamais le montant payé ; le restant est recalculé.)
        const payeExistant = Number(factureExistante.montantPaye || 0);
        factureExistante.montantPaye = Math.min(payeExistant, totalHT);
        factureExistante.montantRestant = Math.max(0, totalHT - factureExistante.montantPaye);
        if (factureExistante.montantRestant <= 0) factureExistante.statut = StatutFacture.PAYEE;
        else if (factureExistante.montantPaye > 0) factureExistante.statut = StatutFacture.PARTIELLE;
        else factureExistante.statut = factureExistante.statut || StatutFacture.BROUILLON;

        const finalFacture = await manager.save(factureExistante);
        this.logger.log(`Facture #${finalFacture.id} MISE À JOUR pour dispensation #${dispensationId} (${lignesData.length} lignes, ${totalHT} FC, payé ${factureExistante.montantPaye})`);
        return finalFacture;
      }

      // ════════════════════════════════════════════════
      // Création (première fois)
      // ════════════════════════════════════════════════
      const numeroFacture = await this.genererNumeroFacture(userId);

      const facture = manager.create(Facture, {
        userId,
        patientId: dispensation.patientId,
        nomClient: dispensation.nomClient,
        consultationId: consultationId || dispensation.consultationId,
        hospitalizationId: hospitalizationId || dispensation.hospitalizationId,
        dispensationId,
        numeroFacture,
        dateFacture: new Date(),
        type: TypeFacture.PHARMACIE,
        statut: StatutFacture.BROUILLON,
        creeParMembershipId: membershipId,
      }) as any;

      const savedFacture = await manager.save(facture);

      // Sauvegarder chaque ligne avec factureId déjà défini
      for (const ld of lignesData) {
        await manager.insert(LigneFacture, { ...ld, factureId: savedFacture.id });
      }

      // Mettre à jour les montants de la facture
      savedFacture.montantHT = totalHT;
      savedFacture.montantTTC = totalHT;
      savedFacture.montantNet = totalHT;
      savedFacture.montantRestant = totalHT;
      const finalFacture = await manager.save(savedFacture);

      this.logger.log(`Facture BROUILLON #${finalFacture.id} créée pour dispensation #${dispensationId} (${lignesData.length} lignes, ${totalHT} FC)`);
      return finalFacture;
    }).then(async (finalFacture) => {
      await this.invalidateFacturationCache(userId, finalFacture.id);
      return finalFacture;
    });
  }

  // ========== AUTO-FACTURATION (Events) ==========

  async genererFactureDepuisConsultation(
    consultationId: number,
    patientId: number,
    typeConsultation: string,
    userId: number,
    membershipId: string,
    departmentId?: number,
  ): Promise<Facture> {
    const numeroFacture = await this.genererNumeroFacture(userId);

    // Idempotence: ne pas creer de doublon
    if (await this.checkFactureExistante('consultationId', consultationId, userId)) {
      const existante = await this.factureRepo.findOne({ where: { consultationId, userId } as any });
      if (existante) return existante;
    }

    // Résolution du tarif : chercher dans le catalogue par département
    let resolvedType = typeConsultation;
    let prixUnitaire = 0;
    let tauxTVA = 0;
    let description = `Consultation ${typeConsultation} #${consultationId}`;
    let tarif: Tarif | null = null;

    if (departmentId) {
      const department = await this.departmentRepo.findOne({ where: { id: departmentId } });
      if (department) {
        // 1. Chercher un tarif spécialisé correspondant au département (serviceConcerne = department.name)
        tarif = await this.tarifRepo.findOne({
          where: {
            userId,
            type: TypeTarif.CONSULTATION_SPECIALISEE,
            serviceConcerne: department.name,
            isActive: true,
          },
        });

        if (tarif) {
          resolvedType = TypeTarif.CONSULTATION_SPECIALISEE;
          description = tarif.libelle || `Consultation spécialisée - ${department.name} #${consultationId}`;
        } else {
          // 2. Chercher un tarif consultation générale
          tarif = await this.tarifRepo.findOne({
            where: {
              userId,
              type: TypeTarif.CONSULTATION_GENERALE,
              serviceConcerne: department.name,
              isActive: true,
            },
          });

          if (tarif) {
            resolvedType = TypeTarif.CONSULTATION_GENERALE;
            description = tarif.libelle || `Consultation générale #${consultationId}`;
          }
        }
      }
    }

    // 3. Fallback : chercher un tarif CONSULTATION_GENERALE sans serviceConcerne (rétrocompatibilité)
    if (!tarif) {
      tarif = await this.tarifRepo.findOne({
        where: { userId, type: TypeTarif.CONSULTATION_GENERALE as any, isActive: true },
      });
      if (tarif) {
        resolvedType = TypeTarif.CONSULTATION_GENERALE;
        description = tarif.libelle || `Consultation générale #${consultationId}`;
      }
    }

    if (!tarif) {
      const department = departmentId
        ? await this.departmentRepo.findOne({ where: { id: departmentId } })
        : null;
      const deptName = department?.name || `#${departmentId}`;
      this.logger.error(
        `Aucune tarification configurée pour le département ${deptName} (userId=${userId}). ` +
        `Impossible de générer la facture pour la consultation #${consultationId}.`,
      );
      throw new NotFoundException(
        `Aucune tarification n'est configurée pour le département "${deptName}". ` +
        `Veuillez ajouter un tarif dans le catalogue avant de facturer les consultations de ce département.`,
      );
    }

    prixUnitaire = Number(tarif.prixHT);
    tauxTVA = Number(tarif.tauxTVA);
    const montantHT = prixUnitaire;
    const montantTVA = (montantHT * tauxTVA) / 100;
    const montantTTC = montantHT + montantTVA;

    const ligne = this.ligneFactureRepo.create({
      type: TypeLigneFacture.CONSULTATION,
      description,
      consultationId,
      quantite: 1,
      prixUnitaire,
      tauxTVA,
      montantHT,
      montantTVA,
      montantTTC,
    });

    const facture = this.factureRepo.create({
      userId,
      patientId,
      consultationId,
      numeroFacture,
      dateFacture: new Date(),
      type: TypeFacture.CONSULTATION,
      statut: StatutFacture.BROUILLON,  // ✅ Modifiable par le caissier avant validation (spécialité, etc.)
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  async genererFactureDepuisHospitalisation(
    hospitalizationId: number,
    patientId: number,
    typeAdmission: string,
    userId: number,
    membershipId: string,
    isAdmission: boolean,
    forfaitNuit?: boolean,
    codeChambre?: string,
  ): Promise<Facture> {
    const numeroFacture = await this.genererNumeroFacture(userId);

    // Idempotence v6.0: billingAnchor = 'ADMISSION'
    if (isAdmission) {
      const existante = await this.factureRepo.findOne({
        where: { hospitalizationId, userId, billingAnchor: 'ADMISSION' } as any,
      });
      if (existante) return existante;
    }

    // v6.0: Résolution tarif par code chambre (catalogue)
    // Admission → code ADMISSION_<CHAMBRE> (ex: ADMISSION_VIP) puis fallback type HOSPITALISATION_ADMISSION
    let tarif = null;
    if (isAdmission && codeChambre) {
      const admissionCode = `ADMISSION_${codeChambre.replace('CHAMBRE_', '')}`;
      tarif = await this.tarifRepo.findOne({
        where: { userId, code: admissionCode, isActive: true },
      });
    } else if (!isAdmission && codeChambre) {
      tarif = await this.tarifRepo.findOne({
        where: { userId, code: codeChambre, isActive: true },
      });
    }
    if (!tarif) {
      tarif = await this.tarifRepo.findOne({
        where: { userId, type: isAdmission ? 'HOSPITALISATION_ADMISSION' as any : 'HOSPITALISATION' as any, isActive: true },
      });
    }

    const prixUnitaire = tarif?.prixHT || 0;
    const tauxTVA = tarif?.tauxTVA || 0;
    const montantHT = prixUnitaire;
    const montantTVA = (montantHT * tauxTVA) / 100;
    const montantTTC = montantHT + montantTVA;

    const ligne = this.ligneFactureRepo.create({
      type: TypeLigneFacture.HOSPITALISATION,
      description: `Hospitalisation ${typeAdmission} #${hospitalizationId}${forfaitNuit ? ' (avec nuit)' : ''}`,
      quantite: 1,
      prixUnitaire,
      tauxTVA,
      montantHT,
      montantTVA,
      montantTTC,
    });

    const facture = this.factureRepo.create({
      userId,
      patientId,
      hospitalizationId,
      numeroFacture,
      dateFacture: new Date(),
      type: TypeFacture.HOSPITALISATION,
      statut: StatutFacture.BROUILLON, // ✅ v6.0: aligné avec consultation/pharmacie
      creeParMembershipId: membershipId,
      billingAnchor: isAdmission ? 'ADMISSION' : 'SORTIE',
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  async genererFactureJourHospitalisation(
    hospitalizationId: number,
    patientId: number,
    jourCount: number,
    typeChambre: string,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    // ✅ v6.0: Idempotence par billingAnchor 'JOUR_<n>'
    const billingAnchor = `JOUR_${jourCount}`;
    const existante = await this.ligneFactureRepo
      .createQueryBuilder('lf')
      .leftJoin('lf.facture', 'f')
      .where('f.hospitalizationId = :hospId', { hospId: hospitalizationId })
      .andWhere('f.userId = :uid', { uid: userId })
      .andWhere('f.billingAnchor = :anchor', { anchor: billingAnchor })
      .getOne();
    if (existante) {
      // Mettre à jour la ligne existante au lieu de créer un doublon
      existante.prixUnitaire = existante.prixUnitaire; // conserver le prix
      await this.ligneFactureRepo.save(existante);
      return existante.facture;
    }

    const numeroFacture = await this.genererNumeroFacture(userId);
    const codeChambre = `CHAMBRE_${typeChambre}`;

    // v6.0: Résolution tarif par code chambre (catalogue)
    let tarif = await this.tarifRepo.findOne({
      where: { userId, code: codeChambre, isActive: true },
    });
    if (!tarif) {
      const typeTarif = typeChambre === 'VIP' ? 'CHAMBRE_VIP' : typeChambre === 'VVIP' ? 'CHAMBRE_VVIP' : 'CHAMBRE_SIMPLE';
      tarif = await this.tarifRepo.findOne({
        where: { userId, type: typeTarif as any, isActive: true },
      });
    }

    const prixUnitaire = tarif?.prixHT || 0;
    const tauxTVA = tarif?.tauxTVA || 0;
    const montantHT = prixUnitaire;
    const montantTVA = (montantHT * tauxTVA) / 100;
    const montantTTC = montantHT + montantTVA;

    const ligne = this.ligneFactureRepo.create({
      type: TypeLigneFacture.HOSPITALISATION,
      description: `Jour ${jourCount} d'hospitalisation #${hospitalizationId} - ${typeChambre}`,
      quantite: 1,
      prixUnitaire,
      tauxTVA,
      montantHT,
      montantTVA,
      montantTTC,
    });

    const facture = this.factureRepo.create({
      userId,
      patientId,
      hospitalizationId,
      billingAnchor,
      numeroFacture,
      dateFacture: new Date(),
      type: 'HOSPITALISATION' as any,
      statut: StatutFacture.BROUILLON, // ✅ v6.0: aligné
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  async genererFactureDepuisExamen(
    examenId: number,
    patientId: number,
    codeExamen: string,
    typeExamen: 'LABO' | 'IMAGERIE',
    userId: number,
    membershipId: string,
    consultationId?: number,
    hospitalizationId?: number,
    prixUnitaire?: number,
    quantite?: number,
    hospitalizationFollowUpId?: number,
  ): Promise<Facture> {
    // ════════════════════════════════════════════════
    // IDEMPOTENCE : ne pas créer de doublon pour CE même examen
    // ════════════════════════════════════════════════
    const ligneExistante = await this.ligneFactureRepo.findOne({
      where: { examenId } as any,
      relations: ['facture'],
    });
    if (ligneExistante?.facture && ligneExistante.facture.userId === userId) {
      this.logger.debug(`Facture existante pour examen #${examenId} — ignoré`);
      return ligneExistante.facture;
    }

    // ════════════════════════════════════════════════
    // VERROU POSTGRESQL : pg_advisory_xact_lock sérialise
    // les transactions concurrentes. Un seul thread à la fois
    // par clé (userId + patientId + consultationId).
    // ════════════════════════════════════════════════
    const lockKey = consultationId
      ? Math.abs(`${userId}:cons:${patientId}:${consultationId}`.split('').reduce((s, c) => s + c.charCodeAt(0), 0))
      : hospitalizationId
        ? Math.abs(`${userId}:hosp:${patientId}:${hospitalizationId}`.split('').reduce((s, c) => s + c.charCodeAt(0), 0))
        : Math.abs(`${userId}:libre:${patientId}`.split('').reduce((s, c) => s + c.charCodeAt(0), 0));

    const prix = prixUnitaire && Number(prixUnitaire) > 0 ? Number(prixUnitaire) : 0;
    const qte = quantite || 1;
    const montantHT = Math.round(prix * qte * 100) / 100;

    const final = await this.dataSource.transaction(async (manager) => {
      // Acquérir le verrou PostgreSQL (libéré automatiquement à la fin de la transaction)
      await manager.query(`SELECT pg_advisory_xact_lock(${lockKey})`);

      // Chercher une facture BROUILLON existante pour ce patient/contexte
      let existingFacture: Facture | null = null;
      if (consultationId) {
        existingFacture = await manager.findOne(Facture, {
          where: { userId, patientId, consultationId, type: TypeFacture.EXAMEN, statut: StatutFacture.BROUILLON },
          relations: ['lignes'],
        } as any);
      } else if (hospitalizationId) {
        existingFacture = await manager.findOne(Facture, {
          where: { userId, patientId, hospitalizationId, type: TypeFacture.EXAMEN, statut: StatutFacture.BROUILLON },
          relations: ['lignes'],
        } as any);
      } else {
        const candidates = await manager.find(Facture, {
          where: { userId, patientId, type: TypeFacture.EXAMEN, statut: StatutFacture.BROUILLON },
          relations: ['lignes'],
          order: { createdAt: 'DESC' },
        } as any);
        existingFacture = candidates[0] || null;
      }

      if (existingFacture) {
        // Ajouter une ligne via SQL brut (TypeORM manager.insert mappe mal les colonnes)
        await manager.query(
          `INSERT INTO ligne_facture (type, description, quantite, "prixUnitaire", "tauxTVA", "montantHT", "montantTVA", "montantTTC", "facture_id", "examen_id", "consultation_id")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [typeExamen === 'LABO' ? 'EXAMEN_LABO' : 'EXAMEN_IMAGERIE',
           `Examen ${codeExamen} #${examenId}`, qte, prix, 0, montantHT, 0, montantHT,
           existingFacture.id, examenId, consultationId]
        );
        const lignes = await manager.query(`SELECT SUM("montantHT") as s FROM ligne_facture WHERE facture_id=$1`, [existingFacture.id]);
        const total = Number(lignes[0]?.s || 0);
        await manager.query(
          `UPDATE facture SET "montantHT"=$1, "montantTTC"=$1, "montantNet"=$1, "montantRestant"=$1 - COALESCE("montantPaye",0) - COALESCE("montantRemise",0) WHERE id=$2`,
          [total, existingFacture.id]
        );
        this.logger.log(`Ligne ajoutée à facture #${existingFacture.id} pour examen #${examenId} (total=${total} FC)`);
        return existingFacture;
      }

      // Créer une nouvelle facture
      const numeroFacture = await this.genererNumeroFacture(userId);
      const ins = await manager.query(
        `INSERT INTO facture ("user_id", "patient_id", "consultation_id", "hospitalization_id", "followup_id",
          "numeroFacture", "dateFacture", type, statut, "cree_par_membership_id",
          "montantHT", "montantTTC", "montantNet", "montantRestant", "createdAt", "updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,NOW(),'EXAMEN','BROUILLON',$7,$8,$8,$8,$8,NOW(),NOW())
         RETURNING id`,
        [userId, patientId, consultationId, hospitalizationId, hospitalizationFollowUpId, numeroFacture, membershipId, montantHT]
      );
      const factureId = ins[0].id;
      await manager.query(
        `INSERT INTO ligne_facture (type, description, quantite, "prixUnitaire", "tauxTVA", "montantHT", "montantTVA", "montantTTC", "facture_id", "examen_id", "consultation_id")
         VALUES ($1,$2,$3,$4,0,$5,0,$5,$6,$7,$8)`,
        [typeExamen === 'LABO' ? 'EXAMEN_LABO' : 'EXAMEN_IMAGERIE',
         `Examen ${codeExamen} #${examenId}`, qte, prix, montantHT, factureId, examenId, consultationId]
      );
      this.logger.log(`Facture BROUILLON #${factureId} créée pour examen #${examenId}`);
      return { id: factureId } as Facture;
    });

    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  async genererFactureDepuisActeInfirmier(
    acteId: number,
    patientId: number,
    typeActe: string,
    userId: number,
    membershipId: string,
    consultationId?: number,
    hospitalizationId?: number,
  ): Promise<Facture> {
    // ════════════════════════════════════════════════
    // IDEMPOTENCE : ne pas créer de doublon
    // ════════════════════════════════════════════════
    if (await this.checkFactureExistante('acteInfirmierId', acteId, userId)) {
      const existante = await this.factureRepo.findOne({
        where: { acteInfirmierId: acteId, userId } as any,
      });
      if (existante) {
        this.logger.log(
          `Facture existante #${existante.id} pour acte infirmier #${acteId} — ignoré`,
        );
        return existante;
      }
    }

    const numeroFacture = await this.genererNumeroFacture(userId);

    // ════════════════════════════════════════════════
    // RÉSOLUTION DU TARIF (même logique que consultation)
    // 1. Tarif spécifique par code = typeActe
    // 2. Fallback : tarif générique ACTE_INFIRMIER
    // 3. Aucun tarif → BROUILLON avec prix=0 (modifiable manuellement)
    // ════════════════════════════════════════════════
    let tarif = await this.tarifRepo.findOne({
      where: { userId, code: typeActe, isActive: true },
    });

    if (!tarif) {
      tarif = await this.tarifRepo.findOne({
        where: { userId, type: 'ACTE_INFIRMIER' as any, isActive: true },
      });
    }

    let prixUnitaire = 0;
    let tauxTVA = 0;
    let description = `Acte infirmier: ${typeActe} #${acteId}`;

    if (tarif) {
      prixUnitaire = Number(tarif.prixHT) || 0;
      tauxTVA = Number(tarif.tauxTVA) || 0;
      description = tarif.libelle || description;
    } else {
      this.logger.warn(
        `Aucun tarif trouvé pour l'acte infirmier "${typeActe}" (userId=${userId}). ` +
        `Facture BROUILLON créée avec prix=0. Créez un tarif avec le code "${typeActe}" ou un tarif générique ACTE_INFIRMIER.`,
      );
    }

    const montantHT = prixUnitaire;
    const montantTVA = (montantHT * tauxTVA) / 100;
    const montantTTC = montantHT + montantTVA;

    const ligne = this.ligneFactureRepo.create({
      type: TypeLigneFacture.ACTE_MEDICAL,
      description,
      quantite: 1,
      prixUnitaire,
      tauxTVA,
      montantHT,
      montantTVA,
      montantTTC,
    });

    const facture = this.factureRepo.create({
      userId,
      patientId,
      consultationId,
      hospitalizationId,
      acteInfirmierId: acteId,
      numeroFacture,
      dateFacture: new Date(),
      type: TypeFacture.CONSULTATION,
      statut: StatutFacture.BROUILLON,
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);

    this.logger.log(
      `Facture BROUILLON #${final.id} créée pour acte infirmier #${acteId} (${typeActe})`,
    );
    return final;
  }

  async genererFactureDepuisSuiviHospitalisation(
    followupId: number,
    hospitalizationId: number,
    patientId: number,
    typeSuivi: string,
    userId: number,
    membershipId: string,
  ): Promise<Facture> {
    // ✅ v6.0: Idempotence par followupId
    const existante = await this.factureRepo.findOne({
      where: { userId, followupId } as any,
    });
    if (existante) return existante;

    const numeroFacture = await this.genererNumeroFacture(userId);

    let tarif = await this.tarifRepo.findOne({
      where: { userId, code: typeSuivi, isActive: true },
    });
    if (!tarif) {
      tarif = await this.tarifRepo.findOne({
        where: { userId, type: 'SUIVI_HOSPITALISATION' as any, isActive: true },
      });
    }

    const prixUnitaire = tarif?.prixHT || 0;
    const tauxTVA = tarif?.tauxTVA || 0;
    const montantHT = prixUnitaire;
    const montantTVA = (montantHT * tauxTVA) / 100;
    const montantTTC = montantHT + montantTVA;

    const ligne = this.ligneFactureRepo.create({
      type: TypeLigneFacture.HOSPITALISATION,
      description: `Suivi hospitalisation: ${typeSuivi} #${followupId} (Hosp #${hospitalizationId})`,
      quantite: 1,
      prixUnitaire,
      tauxTVA,
      montantHT,
      montantTVA,
      montantTTC,
    });

    const facture = this.factureRepo.create({
      userId,
      patientId,
      hospitalizationId,
      followupId, // ✅ v6.0: idempotence
      numeroFacture,
      dateFacture: new Date(),
      type: TypeFacture.HOSPITALISATION,
      statut: StatutFacture.BROUILLON, // ✅ v6.0: aligné
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  async genererFactureDepuisActeChirurgical(
    acteId: number,
    patientId: number,
    codeIntervention: string,
    userId: number,
    membershipId: string,
    consultationId?: number,
    hospitalizationId?: number,
    prixCatalogue?: number,
    categorie?: string,
    statut?: string,
  ): Promise<Facture> {
    const numeroFacture = await this.genererNumeroFacture(userId);

    // Idempotence: ne pas creer de doublon pour cet acte
    if (await this.checkFactureExistante('acteChirurgicalId', acteId, userId)) {
      const existante = await this.factureRepo.findOne({ where: { acteChirurgicalId: acteId, userId } as any });
      if (existante) return existante;
    }

    // ✅ v6.2: Le prix vient du CATALOGUE des actes (source unique), puis tarif manuel en fallback
    let prix = prixCatalogue !== undefined && prixCatalogue !== null ? Number(prixCatalogue) : 0;
    let libelleActe = `Intervention ${codeIntervention} #${acteId}`;
    let tva = 0;

    if (prix <= 0) {
      let tarif = await this.tarifRepo.findOne({
        where: { userId, code: codeIntervention, isActive: true },
      });
      if (!tarif) {
        tarif = await this.tarifRepo.findOne({
          where: { userId, type: (categorie as any) === 'OBSTETRIQUE' ? 'ACCOUCHEMENT' : 'ACTE_CHIRURGICAL' as any, isActive: true },
        });
      }
      if (!tarif) {
        tarif = await this.tarifRepo.findOne({
          where: { userId, type: 'ACTE_CHIRURGICAL' as any, isActive: true },
        });
      }
      prix = tarif?.prixHT || 0;
      tva = tarif?.tauxTVA || 0;
      if (tarif?.libelle) libelleActe = `Intervention ${tarif.libelle} #${acteId}`;
    }

    const montantHT = prix;
    const montantTVA = (montantHT * tva) / 100;
    const montantTTC = montantHT + montantTVA;

    const ligne = this.ligneFactureRepo.create({
      type: TypeLigneFacture.ACTE_CHIRURGICAL,
      description: libelleActe,
      acteChirurgicalId: acteId,
      consultationId,
      quantite: 1,
      prixUnitaire: prix,
      tauxTVA: tva,
      montantHT,
      montantTVA,
      montantTTC,
    });

    const facture = this.factureRepo.create({
      userId,
      patientId,
      consultationId,
      hospitalizationId,
      numeroFacture,
      dateFacture: new Date(),
      type: TypeFacture.ACTE_CHIRURGICAL,
      statut: StatutFacture.BROUILLON, // ✅ v6.2: BROUILLON dès la programmation (aligné sur les autres modules)
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  // ========== PAIEMENTS ==========

  /**
   * Enregistre un paiement avec support combine :
   * Paiement direct, deduction de caution (useCaution), prise en charge assurance
   * Combinaison : assurance -> caution -> direct
   */
  async enregistrerPaiement(
    dto: CreatePaiementDto,
    userId: number,
    membershipId: string,
  ): Promise<{ paiement: Paiement[]; caution?: Caution | null; montantRestantApres: number }> {
    return await this.dataSource.transaction(async (manager) => {
      const facture = await manager.findOne(Facture, {
        where: { id: dto.factureId, userId },
        relations: ['paiements', 'patient', 'lignes', 'remises', 'assurance'],
      });
      if (!facture) throw new NotFoundException('Facture non trouvee');
      if (facture.statut === StatutFacture.ANNULEE) {
        throw new BadRequestException('Impossible de payer une facture annulee');
      }

      const montantRestantReel = Math.max(0, facture.montantRestant);
      let montantADeduire = 0;
      let cautionUtilisee: Caution | null = null;
      const paiementsCrees: Paiement[] = [];

      // Etape 1 : Prise en charge assurance
      if (dto.assuranceId || dto.montantAssurance) {
        const assuranceId = dto.assuranceId || facture.assuranceId;
        if (assuranceId) {
          const assurance = await manager.findOne(Assurance, { where: { id: assuranceId, userId } });
          if (assurance && assurance.isActive) {
            const taux = Number(assurance.tauxPriseEnCharge) || 0;
            const restantDispo = montantRestantReel - montantADeduire;
            const montantCalc = dto.montantAssurance
              ? Math.min(dto.montantAssurance, restantDispo)
              : Math.round((restantDispo * taux) / 100);
            if (montantCalc > 0) {
              paiementsCrees.push(await manager.save(manager.create(Paiement, {
                factureId: dto.factureId, userId, patientId: facture.patientId,
                datePaiement: new Date(dto.datePaiement), montant: montantCalc,
                modePaiement: ModePaiement.ASSURANCE, encaisseParMembershipId: membershipId,
                reference: 'ASSUR-' + assuranceId, statut: StatutPaiement.VALIDE, currency: dto.currency || 'FC',
              })));
              montantADeduire += montantCalc;
            }
          }
        }
      }

      // Etape 2 : Deduction caution
      if (dto.useCaution) {
        const cautionsActives = await manager.find(Caution, {
          where: { patientId: facture.patientId, userId, statut: StatutCaution.ACTIVE },
        });
        for (const caution of cautionsActives) {
          const soldeDispo = Number(caution.soldeDisponible || 0);
          if (soldeDispo <= 0) continue;
          const restantApres = montantRestantReel - montantADeduire;
          if (restantApres <= 0) break;
          const montantPrev = Math.min(soldeDispo, restantApres);
          if (montantPrev <= 0) continue;
          caution.montantUtilise = (caution.montantUtilise || 0) + montantPrev;
          caution.soldeDisponible = soldeDispo - montantPrev;
          if (caution.soldeDisponible <= 0) caution.statut = StatutCaution.EPUISEE;
          await manager.save(caution);
          cautionUtilisee = caution;
          await manager.save(manager.create(MouvementCaution, {
            cautionId: caution.id, type: TypeMouvementCaution.DEDUCTION_ACTE,
            montant: montantPrev, soldeApres: caution.soldeDisponible,
            factureId: dto.factureId, description: 'Paiement facture ' + facture.numeroFacture,
            effectueParMembershipId: membershipId,
          }));
          paiementsCrees.push(await manager.save(manager.create(Paiement, {
            factureId: dto.factureId, userId, patientId: facture.patientId,
            datePaiement: new Date(dto.datePaiement), montant: montantPrev,
            modePaiement: ModePaiement.ESPECES, encaisseParMembershipId: membershipId,
            reference: 'CAUTION-' + caution.id, statut: StatutPaiement.VALIDE, currency: dto.currency || 'FC',
          })));
          montantADeduire += montantPrev;
        }
      }

      // Etape 3 : Paiement direct
      if (dto.ligneFactureId) {
        const ligne = facture.lignes.find((item) => item.id === dto.ligneFactureId);
        if (!ligne) throw new BadRequestException('La ligne de facture selectionnee n appartient pas a cette facture');
      }
      const montantDirectMax = Math.max(0, montantRestantReel - montantADeduire);
      const montantDirect = Math.min(dto.montant, montantDirectMax);
      if (montantDirect > 0.01) {
        paiementsCrees.push(await manager.save(manager.create(Paiement, {
          ...dto, userId, patientId: facture.patientId,
          encaisseParMembershipId: membershipId, montant: montantDirect,
          statut: StatutPaiement.VALIDE,
        })));
        montantADeduire += montantDirect;
      }

      // Recalcul
      facture.paiements = await manager.find(Paiement, { where: { factureId: facture.id } });
      facture.calculerMontants();
      if (facture.montantRestant <= 0) facture.statut = StatutFacture.PAYEE;
      else if (facture.montantPaye > 0) facture.statut = StatutFacture.PARTIELLE;
      await manager.save(facture);

      await this.invalidateFacturationCache(userId, dto.factureId);
      await this.cacheManager.set('examens:cache-version:' + userId, Date.now(), 24 * 60 * 60 * 1000);

      // Emettre evenement paiement pour les modules connectes (pharmacie, examens)
      try {
        this.eventEmitter.emit(PAIEMENT_ENREGISTRE, {
          factureId: dto.factureId,
          userId: userId,
          montantPaye: montantADeduire,
          montantRestantApres: Math.max(0, montantRestantReel - montantADeduire),
          statutFacture: facture.statut,
          lignesFactureIds: paiementsCrees.map(p => p.factureId).filter((v,i,a) => a.indexOf(v) === i),
        });
      } catch (eventErr: any) {
        this.logger.error('Erreur emission evenement paiement: ' + eventErr.message);
      }

      return { paiement: paiementsCrees, caution: cautionUtilisee, montantRestantApres: Math.max(0, montantRestantReel - montantADeduire) };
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

  // ========== ASSURANCES ==========

  async createAssurance(dto: CreateAssuranceDto, userId: number): Promise<Assurance> {
    const assurance = this.assuranceRepo.create({
      ...dto,
      userId,
      plafondAnnuel: dto.plafondAnnuel ? Number(dto.plafondAnnuel) : undefined,
      plafondParActe: dto.plafondParActe ? Number(dto.plafondParActe) : undefined,
      franchise: dto.franchise ? Number(dto.franchise) : undefined,
      dateDebut: dto.dateDebut ? new Date(dto.dateDebut) : undefined,
      dateFin: dto.dateFin ? new Date(dto.dateFin) : undefined,
    } as Assurance);
    return this.assuranceRepo.save(assurance);
  }

  async updateAssurance(id: number, dto: any, userId: number): Promise<Assurance> {
    const assurance = await this.assuranceRepo.findOne({ where: { id, userId } });
    if (!assurance) throw new NotFoundException('Assurance non trouvee');

    if (dto.type !== undefined) assurance.type = dto.type;
    if (dto.nom !== undefined) assurance.nom = dto.nom;
    if (dto.code !== undefined) assurance.code = dto.code;
    if (dto.tauxPriseEnCharge !== undefined) assurance.tauxPriseEnCharge = dto.tauxPriseEnCharge;
    if (dto.plafondAnnuel !== undefined) assurance.plafondAnnuel = Number(dto.plafondAnnuel);
    if (dto.plafondParActe !== undefined) assurance.plafondParActe = Number(dto.plafondParActe);
    if (dto.franchise !== undefined) assurance.franchise = Number(dto.franchise);
    if (dto.isActive !== undefined) assurance.isActive = dto.isActive;
    if (dto.dateDebut !== undefined) assurance.dateDebut = new Date(dto.dateDebut);
    if (dto.dateFin !== undefined) assurance.dateFin = new Date(dto.dateFin);
    if (dto.notes !== undefined) assurance.notes = dto.notes;

    return this.assuranceRepo.save(assurance);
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

  // ========== CRUD TARIFS ==========

  async createTarif(
    dto: CreateTarifDto,
    userId: number,
  ): Promise<Tarif> {
    const tva = dto.tauxTVA || 0;
    const prixTTC = dto.prixHT + (dto.prixHT * tva) / 100;

    // ✅ Auto-générer le code si vide → utilise le type
    const code = dto.code?.trim() || dto.type;

    const tarif = this.tarifRepo.create({
      userId,
      type: dto.type,
      categorie: dto.categorie,
      code,
      libelle: dto.libelle,
      description: dto.description,
      prixHT: dto.prixHT,
      tauxTVA: tva,
      prixTTC,
      dureeEstimee: dto.dureeEstimee,
      serviceConcerne: dto.serviceConcerne,
      dateDebut: dto.dateDebut ? new Date(dto.dateDebut) : undefined,
      dateFin: dto.dateFin ? new Date(dto.dateFin) : undefined,
      isActive: dto.isActive ?? true,
    });

    const saved = await this.tarifRepo.save(tarif);
    await this.invalidateFacturationCache(userId);
    return saved;
  }

  async updateTarif(
    id: number,
    dto: UpdateTarifDto,
    userId: number,
  ): Promise<Tarif> {
    const tarif = await this.tarifRepo.findOne({
      where: { id, userId },
    });

    if (!tarif) {
      throw new NotFoundException('Tarif non trouve');
    }

    if (dto.type !== undefined) tarif.type = dto.type;
    if (dto.categorie !== undefined) tarif.categorie = dto.categorie;
    if (dto.code !== undefined) tarif.code = dto.code;
    if (dto.libelle !== undefined) tarif.libelle = dto.libelle;
    if (dto.description !== undefined) tarif.description = dto.description;
    if (dto.prixHT !== undefined) tarif.prixHT = dto.prixHT;
    if (dto.tauxTVA !== undefined) tarif.tauxTVA = dto.tauxTVA;
    if (dto.dureeEstimee !== undefined) tarif.dureeEstimee = dto.dureeEstimee;
    if (dto.serviceConcerne !== undefined) tarif.serviceConcerne = dto.serviceConcerne;
    if (dto.dateDebut !== undefined) tarif.dateDebut = new Date(dto.dateDebut);
    if (dto.dateFin !== undefined) tarif.dateFin = new Date(dto.dateFin);
    if (dto.isActive !== undefined) tarif.isActive = dto.isActive;

    // Recalculer prixTTC
    const tva = tarif.tauxTVA || 0;
    tarif.prixTTC = tarif.prixHT + (tarif.prixHT * tva) / 100;

    const saved = await this.tarifRepo.save(tarif);
    await this.invalidateFacturationCache(userId);
    return saved;
  }

  async deleteTarif(id: number, userId: number): Promise<void> {
    const tarif = await this.tarifRepo.findOne({
      where: { id, userId },
    });

    if (!tarif) {
      throw new NotFoundException('Tarif non trouve');
    }

    // ✅ PROTECTION: Vérifier que le tarif n'est pas utilisé dans des factures
    const lignesLiees = await this.ligneFactureRepo.count({
      where: { facture: { userId } },
      relations: ['facture'],
    });
    // Vérifier via le type et code dans les lignes de facture
    const lignesUtilisees = await this.ligneFactureRepo
      .createQueryBuilder('l')
      .leftJoin('l.facture', 'f')
      .where('f.userId = :userId', { userId })
      .andWhere('l.description = :libelle OR l.type = :typeCode', { 
        libelle: tarif.libelle, 
        typeCode: tarif.code || tarif.type,
      })
      .getCount();
    
    if (lignesUtilisees > 0) {
      throw new BadRequestException(
        `Impossible de supprimer ce tarif : il est utilisé dans ${lignesUtilisees} ligne(s) de facture. Désactivez-le plutôt.`,
      );
    }

    await this.tarifRepo.remove(tarif);
    await this.invalidateFacturationCache(userId);
  }

  /**
   * Verifie si une facture existe deja pour un acte source
   * Garantit l idempotence (pas de doublon)
   */
  private async checkFactureExistante(field: string, value: number, userId: number): Promise<boolean> {
    const count = await this.factureRepo.count({
      where: { userId, [field]: value } as any,
    });
    return count > 0;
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

  // ========== CAUTIONS ==========

  async createCaution(
    dto: CreateCautionDto,
    userId: number,
    membershipId: string,
  ): Promise<Caution> {
    return await this.dataSource.transaction(async (manager) => {
      const caution = manager.create(Caution, {
        userId,
        patientId: dto.patientId,
        hospitalizationId: dto.hospitalizationId,
        dateCaution: new Date(dto.dateCaution),
        montant: dto.montant,
        soldeDisponible: dto.montant,
        statut: StatutCaution.ACTIVE,
        encaisseParMembershipId: membershipId,
        motif: dto.motif,
        notes: dto.notes,
      });

      const saved = await manager.save(caution);

      // Creer le mouvement d'encaissement
      const mouvement = manager.create(MouvementCaution, {
        cautionId: saved.id,
        type: TypeMouvementCaution.ENCAISSEMENT,
        montant: dto.montant,
        soldeApres: dto.montant,
        description: `Encaissement de ${dto.montant} FC - ${dto.motif || 'Caution hospitalisation'}`,
        effectueParMembershipId: membershipId,
      });
      await manager.save(mouvement);

      return manager.findOne(Caution, {
        where: { id: saved.id },
        relations: ['patient', 'mouvements'],
      }) as Promise<Caution>;
    });
  }

  async getCautions(
    userId: number,
    options?: {
      page?: number;
      limit?: number;
      patientId?: number;
      statut?: StatutCaution;
      hospitalizationId?: number;
    },
  ) {
    const page = options?.page || 1;
    const limit = options?.limit || 20;
    const skip = (page - 1) * limit;

    const query = this.cautionRepo
      .createQueryBuilder('caution')
      .leftJoinAndSelect('caution.patient', 'patient')
      .where('caution.userId = :userId', { userId });

    if (options?.patientId) {
      query.andWhere('caution.patientId = :patientId', { patientId: options.patientId });
    }
    if (options?.statut) {
      query.andWhere('caution.statut = :statut', { statut: options.statut });
    }
    if (options?.hospitalizationId) {
      query.andWhere('caution.hospitalizationId = :hospitalizationId', {
        hospitalizationId: options.hospitalizationId,
      });
    }

    const [items, total] = await query
      .orderBy('caution.dateCaution', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: items,
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getCaution(id: number, userId: number): Promise<Caution> {
    const caution = await this.cautionRepo
      .createQueryBuilder('caution')
      .leftJoinAndSelect('caution.patient', 'patient')
      .leftJoinAndSelect('caution.mouvements', 'mouvements')
      .leftJoinAndSelect('caution.encaisseParMembership', 'encaissePar')
      .leftJoinAndSelect('caution.rembourseParMembership', 'remboursePar')
      .where('caution.id = :id', { id })
      .andWhere('caution.userId = :userId', { userId })
      .getOne();

    if (!caution) {
      throw new NotFoundException('Caution non trouvee');
    }

    return caution;
  }

  async deduireCaution(
    id: number,
    dto: DeduireCautionDto,
    userId: number,
    membershipId: string,
  ): Promise<Caution> {
    return await this.dataSource.transaction(async (manager) => {
      const caution = await manager.findOne(Caution, {
        where: { id, userId },
      });

      if (!caution) {
        throw new NotFoundException('Caution non trouvee');
      }

      if (caution.statut === StatutCaution.REMBOURSEE) {
        throw new BadRequestException('Cette caution a deja ete remboursee');
      }

      if (dto.montant > caution.soldeDisponible) {
        throw new BadRequestException(
          `Solde insuffisant. Disponible: ${caution.soldeDisponible}, demande: ${dto.montant}`,
        );
      }

      caution.montantUtilise = Number(caution.montantUtilise) + dto.montant;
      caution.calculerSolde();

      const mouvement = manager.create(MouvementCaution, {
        cautionId: id,
        type: TypeMouvementCaution.DEDUCTION_ACTE,
        montant: dto.montant,
        soldeApres: caution.soldeDisponible,
        description: dto.description || `Deduction de ${dto.montant} FC`,
        factureId: dto.factureId,
        effectueParMembershipId: membershipId,
      });

      await manager.save(mouvement);
      await manager.save(caution);

      return manager.findOne(Caution, {
        where: { id },
        relations: ['mouvements'],
      }) as Promise<Caution>;
    });
  }

  async rembourserCaution(
    id: number,
    dto: RembourserCautionDto,
    userId: number,
    membershipId: string,
  ): Promise<Caution> {
    return await this.dataSource.transaction(async (manager) => {
      const caution = await manager.findOne(Caution, {
        where: { id, userId },
      });

      if (!caution) {
        throw new NotFoundException('Caution non trouvee');
      }

      const soldeRemboursable = caution.soldeDisponible;
      if (dto.montant > soldeRemboursable) {
        throw new BadRequestException(
          `Solde remboursable insuffisant. Disponible: ${soldeRemboursable}`,
        );
      }

      caution.montantRembourse = Number(caution.montantRembourse) + dto.montant;
      caution.dateRemboursement = new Date();
      caution.rembourseParMembershipId = membershipId;
      caution.calculerSolde();

      const mouvement = manager.create(MouvementCaution, {
        cautionId: id,
        type: TypeMouvementCaution.REMBOURSEMENT,
        montant: dto.montant,
        soldeApres: caution.soldeDisponible,
        description: dto.motif || `Remboursement de ${dto.montant} FC`,
        effectueParMembershipId: membershipId,
      });

      await manager.save(mouvement);
      await manager.save(caution);

      return manager.findOne(Caution, {
        where: { id },
        relations: ['mouvements'],
      }) as Promise<Caution>;
    });
  }

  async getStatistiquesCautions(userId: number) {
    const stats = await this.cautionRepo
      .createQueryBuilder('caution')
      .select('COUNT(*)', 'totalCautions')
      .addSelect('COALESCE(SUM(caution.montant), 0)', 'montantTotalCautions')
      .addSelect('COALESCE(SUM(caution.montantUtilise), 0)', 'montantTotalUtilise')
      .addSelect('COALESCE(SUM(caution.montantRembourse), 0)', 'montantTotalRembourse')
      .addSelect('COALESCE(SUM(caution.soldeDisponible), 0)', 'soldeTotalDisponible')
      .addSelect(
        `SUM(CASE WHEN caution.statut = :statutActif THEN 1 ELSE 0 END)`,
        'cautionsActives',
      )
      .addSelect(
        `SUM(CASE WHEN caution.statut = :statutRembourse THEN 1 ELSE 0 END)`,
        'cautionsRemboursees',
      )
      .setParameters({
        statutActif: StatutCaution.ACTIVE,
        statutRembourse: StatutCaution.REMBOURSEE,
      })
      .where('caution.userId = :userId', { userId })
      .getRawOne();

    return {
      totalCautions: Number(stats?.totalCautions || 0),
      montantTotalCautions: Number(stats?.montantTotalCautions || 0),
      montantTotalUtilise: Number(stats?.montantTotalUtilise || 0),
      montantTotalRembourse: Number(stats?.montantTotalRembourse || 0),
      soldeTotalDisponible: Number(stats?.soldeTotalDisponible || 0),
      cautionsActives: Number(stats?.cautionsActives || 0),
      cautionsRemboursees: Number(stats?.cautionsRemboursees || 0),
    };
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
  
  async enregistrerPaiementAssurance(
    assuranceId: number,
    montant: number,
    datePaiement: string,
    userId: number,
    membershipId: string,
    reference?: string,
    notes?: string,
  ): Promise<{ assurance: Assurance; montantRestant: number }> {
    const assurance = await this.assuranceRepo.findOne({ where: { id: assuranceId, userId } });
    if (!assurance) throw new NotFoundException('Assurance non trouvee');

    if (montant <= 0) throw new BadRequestException('Le montant doit etre positif');

    // Trouver les factures de cette assurance non payees
    const factures = await this.factureRepo.find({
      where: { assuranceId, userId },
      order: { dateFacture: 'ASC' },
    });

    let resteAaffecter = montant;
    const montantPayeInitial = Number(assurance.montantTotalPaye || 0);

    for (const facture of factures) {
      if (resteAaffecter <= 0) break;
      const restantFacture = Math.max(0, Number(facture.montantRestant || 0));
      if (restantFacture <= 0) continue;
      const montantPourCetteFacture = Math.min(resteAaffecter, restantFacture);
      if (montantPourCetteFacture <= 0) continue;

      // Creer un paiement pour cette facture
      const paiement = this.paiementRepo.create({
        factureId: facture.id,
        userId,
        patientId: facture.patientId,
        datePaiement: new Date(datePaiement),
        montant: montantPourCetteFacture,
        modePaiement: ModePaiement.ASSURANCE,
        reference: reference || 'REG-ASSUR-' + assuranceId + '-' + Date.now(),
        notes: notes || 'Reglement assurance ' + assurance.nom,
        encaisseParMembershipId: membershipId,
        statut: StatutPaiement.VALIDE,
        currency: 'FC',
      });
      await this.paiementRepo.save(paiement);
      resteAaffecter -= montantPourCetteFacture;
    }

    // Mettre a jour les totaux de l assurance
    const totalPaye = montantPayeInitial + (montant - resteAaffecter);
    assurance.montantTotalPaye = totalPaye;
    assurance.montantRestantDu = Math.max(0, Number(assurance.montantTotalFacture || 0) - totalPaye);
    await this.assuranceRepo.save(assurance);

    await this.invalidateFacturationCache(userId);

    return {
      assurance,
      montantRestant: assurance.montantRestantDu,
    };
  }

  async getPatientsByAssurance(assuranceId: number, userId: number) {
    const factures = await this.factureRepo.find({
      where: { assuranceId, userId },
      relations: ['patient'],
    });
    const patientsMap = new Map<number, any>();
    for (const f of factures) {
      if (f.patient && f.patientId != null && !patientsMap.has(f.patientId)) {
        patientsMap.set(f.patientId, f.patient);
      }
    }
    return Array.from(patientsMap.values());
  }

  async getFacturesByAssurance(assuranceId: number, userId: number) {
    return this.factureRepo.find({
      where: { assuranceId, userId },
      relations: ['patient', 'paiements', 'lignes', 'assurance'],
      order: { dateFacture: 'DESC' },
    });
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
