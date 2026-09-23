import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Between, EntityManager, In } from 'typeorm';
import { randomUUID } from 'crypto';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import PDFDocument from 'pdfkit';
import { Facture, StatutFacture, TypeFacture, SourceRevenu } from './facture.entity';
import { LigneFacture, TypeLigneFacture } from './ligne-facture.entity';
import { Paiement, StatutPaiement, ModePaiement } from './paiement.entity';
import { Remise, TypeRemise } from './remise.entity';
import { Assurance, PriseEnCharge, TypeAssurance } from './assurance.entity';
import { Tarif, TypeTarif } from './tarif.entity';
import { Caution, StatutCaution, MouvementCaution, TypeMouvementCaution } from './caution.entity';
import { CompteFinancier } from './compte-financier.entity';
import { CreateFactureDto } from './dto/create-facture.dto';
import { CreatePaiementDto } from './dto/create-paiement.dto';
import { CreatePaiementGroupeDto } from './dto/create-paiement-groupe.dto';
import { CreateRemiseDto } from './dto/create-remise.dto';
import { CreateRemiseGroupeeDto } from './dto/create-remise-groupee.dto';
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
    @InjectRepository(PriseEnCharge)
    private priseEnChargeRepo: Repository<PriseEnCharge>,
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
        // ✅ Attribution AUTOMATIQUE de la source de revenu depuis les types de lignes
        //    (jamais saisie manuellement) — les workflows dédiés la définissent déjà.
        sourceRevenu: this.infererSourceRevenuDesLignes(lignes),
        lignes,
      } as any);

      // ✅ Répartition assurance/patient calculée dès la création si une assurance est liée
      if (facture.assuranceId) {
        const assurance = await manager.findOne(Assurance, { where: { id: facture.assuranceId, userId } });
        if (assurance && assurance.isActive) {
          facture.assurance = assurance;
        }
      }

      const savedFacture = await manager.save(facture);
      savedFacture.calculerMontants();
      const finalFacture = await manager.save(savedFacture);

      // ✅ Mettre à jour le grand livre de l'assurance (créances)
      if (finalFacture.assuranceId) {
        await this.recalculerAssuranceLedger(manager, finalFacture.assuranceId, userId);
      }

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
   * ✅ Attribution AUTOMATIQUE de la source de revenu (activité de soins)
   * pour les factures créées manuellement, à partir des types de lignes.
   *
   * Une facture de laboratoire doit apparaître dans le CA Laboratoire même si
   * le patient appartient à un département de médecine interne : la source de
   * revenu suit la RÉALITÉ de la facturation, pas le département administratif.
   */
  private infererSourceRevenuDesLignes(lignes: Array<{ type: TypeLigneFacture }>): SourceRevenu {
    if (!lignes || lignes.length === 0) return SourceRevenu.AUTRE;

    // Ordre de priorité si plusieurs types coexistent (facture MIXTE)
    if (lignes.some((l) => l.type === TypeLigneFacture.ACTE_CHIRURGICAL)) {
      return SourceRevenu.ACTES_CHIRURGICAUX;
    }
    if (lignes.some((l) => l.type === TypeLigneFacture.HOSPITALISATION)) {
      return SourceRevenu.HOSPITALISATION;
    }
    if (lignes.some((l) => l.type === TypeLigneFacture.EXAMEN_LABO)) {
      return SourceRevenu.LABORATOIRE;
    }
    if (lignes.some((l) => l.type === TypeLigneFacture.EXAMEN_IMAGERIE)) {
      return SourceRevenu.IMAGERIE;
    }
    if (lignes.some((l) => l.type === TypeLigneFacture.MEDICAMENT || l.type === TypeLigneFacture.CONSOMMABLE)) {
      return SourceRevenu.PHARMACIE;
    }
    if (lignes.some((l) => l.type === TypeLigneFacture.CONSULTATION)) {
      return SourceRevenu.CONSULTATION;
    }
    // EXAMEN générique, ACTE_MEDICAL, MATERIEL, AUTRE → non attribuable de façon fiable
    return SourceRevenu.AUTRE;
  }

  /**
   * ✅ Résolution automatique de la prise en charge assurance pour un patient.
   *
   * Objectif (besoin métier) : lorsqu'un patient possède une assurance/mutuelle
   * active, le système doit pouvoir déterminer DÈS la génération de la facture :
   *   - montant total
   *   - % de prise en charge
   *   - part assurance (créance)
   *   - part patient
   * et ce AVANT même que l'assurance ait payé.
   *
   * ⚠️ La part assurance est une CRÉANCE (facture.montantAssurance), jamais un
   *    encaissement. Elle ne devient un paiement que lors du règlement réel de
   *    l'assureur (enregistrerPaiementAssurance).
   *
   * Tenant isolation stricte : la PEC est cherchée avec `userId` (structure).
   * Aucun accès cross-tenant possible.
   */
  private async appliquerPriseEnChargeAutomatique(
    facture: Facture,
    userId: number,
  ): Promise<Facture> {
    if (!facture.patientId) return facture; // client externe → pas de PEC patient

    try {
      const pec = await this.priseEnChargeRepo.findOne({
        where: {
          patientId: facture.patientId,
          userId,
          isActive: true,
        },
        relations: ['assurance'],
        order: { createdAt: 'DESC' },
      });

      // PEC active mais non encore valable (dateDebut future) → ignorer
      if (!pec || !pec.assurance || !pec.assurance.isActive) return facture;
      if (pec.dateDebut && new Date(pec.dateDebut) > new Date()) return facture;
      if (pec.dateFin && new Date(pec.dateFin) < new Date()) return facture;

      facture.assuranceId = pec.assuranceId;
      facture.assurance = pec.assurance;
      facture.calculerMontants();

      // Créance : mettre à jour le grand livre de l'assurance (montantAssurance)
      await this.recalculerAssuranceLedger(this.factureRepo.manager, pec.assuranceId, userId);

      this.logger.log(
        `Prise en charge auto appliquée : facture #${facture.id} → assurance #${pec.assuranceId} ` +
        `(${pec.assurance.nom}, ${pec.assurance.tauxPriseEnCharge}%) — part assurance ${facture.montantAssurance} FC / part patient ${facture.montantPatient} FC`,
      );
    } catch (err: any) {
      // Non bloquant : si la résolution échoue, la facture reste payable en totalité
      this.logger.warn(`Prise en charge auto ignorée pour patient #${facture.patientId}: ${err.message}`);
    }

    return facture;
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
    onlyUnpaid = false,
    nomClient?: string,
  ) {
    // ✅ Cache key basé sur les paramètres
    const filters = `${patientId || ''}:${statut || ''}:${onlyUnpaid ? 'unpaid' : 'all'}:${nomClient || ''}`;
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

    // ✅ Factures d'un client externe (sans dossier patient) : filtrées par nom.
    if (nomClient) {
      query
        .andWhere('facture.nomClient = :nomClient', { nomClient })
        .andWhere('facture.patientId IS NULL');
    }

    if (statut) {
      query.andWhere('facture.statut = :statut', { statut });
    }

    // ✅ Créances uniquement : solde restant > 0 et facture non annulée.
    //    Une facture partiellement payée RESTE donc dans la liste jusqu'à
    //    ce que son solde soit strictement égal à zéro.
    if (onlyUnpaid) {
      query
        .andWhere('facture.montantRestant > 0')
        .andWhere('facture.statut <> :statutAnnulee', {
          statutAnnulee: StatutFacture.ANNULEE,
        });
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
   * Liste agrégée des patients ayant des factures (vue « Factures » par
   * patient : on clique un patient pour voir ses factures groupées).
   * Renvoie les totaux par patient (nb factures, impayées, montant, reste).
   */
  async getPatientsAvecFactures(
    userId: number,
    search?: string,
    page = 1,
    limit = 20,
  ) {
    const trimmedSearch = search?.trim();

    // ════════════════════════════════════════════════
    // 1) Patients avec dossier (patientId renseigné)
    // ════════════════════════════════════════════════
    const patientQb = () => {
      const qb = this.factureRepo
        .createQueryBuilder('f')
        .innerJoin('f.patient', 'p')
        .where('f.userId = :userId', { userId })
        .andWhere('f.statut <> :annulee', { annulee: StatutFacture.ANNULEE })
        .andWhere('f.patientId IS NOT NULL');
      if (trimmedSearch) {
        qb.andWhere(
          '(p.firstName ILIKE :search OR p.lastName ILIKE :search OR p.phone ILIKE :search)',
          { search: `%${trimmedSearch}%` },
        );
      }
      return qb;
    };

    const patientRows = await patientQb()
      .select('f.patientId', 'patientId')
      .addSelect('p.firstName', 'firstName')
      .addSelect('p.lastName', 'lastName')
      .addSelect('p.phone', 'phone')
      .addSelect('COUNT(f.id)', 'nbFactures')
      .addSelect(
        `SUM(CASE WHEN f.montantRestant > 0 THEN 1 ELSE 0 END)`,
        'nbImpayees',
      )
      .addSelect('COALESCE(SUM(f.montantTTC),0)', 'montantTotal')
      .addSelect('COALESCE(SUM(f.montantRestant),0)', 'montantRestant')
      .groupBy('f.patientId')
      .addGroupBy('p.firstName')
      .addGroupBy('p.lastName')
      .addGroupBy('p.phone')
      .getRawMany();

    // ════════════════════════════════════════════════
    // 2) Clients externes : factures sans dossier patient (nomClient).
    //    Permet de rendre visibles les factures déjà générées avant la
    //    création automatique de la fiche patient.
    // ════════════════════════════════════════════════
    const externeQb = () => {
      const qb = this.factureRepo
        .createQueryBuilder('f')
        .where('f.userId = :userId', { userId })
        .andWhere('f.statut <> :annulee', { annulee: StatutFacture.ANNULEE })
        .andWhere('f.patientId IS NULL')
        .andWhere('f.nomClient IS NOT NULL')
        .andWhere("f.nomClient <> ''");
      if (trimmedSearch) {
        qb.andWhere('f.nomClient ILIKE :search', {
          search: `%${trimmedSearch}%`,
        });
      }
      return qb;
    };

    const externeRows = await externeQb()
      .select('f.nomClient', 'nomClient')
      .addSelect('COUNT(f.id)', 'nbFactures')
      .addSelect(
        `SUM(CASE WHEN f.montantRestant > 0 THEN 1 ELSE 0 END)`,
        'nbImpayees',
      )
      .addSelect('COALESCE(SUM(f.montantTTC),0)', 'montantTotal')
      .addSelect('COALESCE(SUM(f.montantRestant),0)', 'montantRestant')
      .groupBy('f.nomClient')
      .getRawMany();

    const items = [
      ...patientRows.map((r: any) => ({
        kind: 'PATIENT' as const,
        patientId: Number(r.patientId),
        nomClient: null,
        firstName: r.firstName || '',
        lastName: r.lastName || '',
        phone: r.phone || null,
        nbFactures: Number(r.nbFactures || 0),
        nbImpayees: Number(r.nbImpayees || 0),
        montantTotal: Number(r.montantTotal || 0),
        montantRestant: Number(r.montantRestant || 0),
      })),
      ...externeRows.map((r: any) => ({
        kind: 'EXTERNE' as const,
        patientId: null,
        nomClient: r.nomClient || '',
        firstName: r.nomClient || '',
        lastName: '',
        phone: null,
        nbFactures: Number(r.nbFactures || 0),
        nbImpayees: Number(r.nbImpayees || 0),
        montantTotal: Number(r.montantTotal || 0),
        montantRestant: Number(r.montantRestant || 0),
      })),
    ];

    // Tri alphabétique unifié (patients et clients externes mêlés).
    items.sort((a, b) => {
      const nomA = `${a.lastName} ${a.firstName}`.trim().toLowerCase();
      const nomB = `${b.lastName} ${b.firstName}`.trim().toLowerCase();
      return nomA.localeCompare(nomB);
    });

    const total = items.length;
    const skip = (Math.max(1, page) - 1) * limit;
    const paged = items.slice(skip, skip + limit);

    return {
      items: paged,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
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
      // ✅ Traçabilité : qui a accordé chaque remise
      .leftJoinAndSelect('remises.accordeeParMembership', 'remisePar')
      .leftJoinAndSelect('remisePar.identity', 'remiseParIdentity')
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
    membershipId?: string | null,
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

    // ✅ Renseigner le membership à l'origine de la facture.
    //    Priorité : membership explicite (appel manuel) → dispensateur → prescripteur.
    //    Jamais de chaîne vide : une colonne uuid n'accepte pas ''.
    const resolvedMembershipId =
      (membershipId && String(membershipId).trim()) ||
      dispensation.dispensateurMembershipId ||
      dispensation.prescripteurMembershipId ||
      null;

    // ════════════════════════════════════════════════
    // Calcul des lignes : tarif depuis le catalogue
    // ════════════════════════════════════════════════
    const lignesData: any[] = [];
    for (const l of dispensation.lignes) {
      const qte = l.quantiteDispensée || l.quantitePrescrite || 0;
      if (qte <= 0) continue;

      // ✅ Seul le VRAI hors-catalogue (aucun médicament du catalogue lié) est
      //    exclu de la facturation. Un médicament DU catalogue sans prix reste
      //    facturé comme avant (ligne à 0 en attendant la tarification).
      const estHorsCatalogue =
        !l.medicament && !(l.medicamentId && Number(l.medicamentId) > 0);
      if (estHorsCatalogue) {
        this.logger.debug(
          `Ligne hors catalogue ignorée dans la facture (dispensation #${dispensationId}, ligne #${l.id})`,
        );
        continue;
      }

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
        // ✅ UPSERT SÉCURISÉ : conserver les IDs de lignes existantes (ligneDispensationId),
        //    sinon les paiements partiels (ligneFactureId) deviennent obsolètes après re-facturation.
        const lignesExistantes = await manager.find(LigneFacture, {
          where: { factureId: factureExistante.id } as any,
        });
        const lignesParLigneDisp = new Map<number, LigneFacture>();
        for (const lf of lignesExistantes) {
          if (lf.ligneDispensationId != null) lignesParLigneDisp.set(lf.ligneDispensationId, lf);
        }

        // Montant déjà payé (on le conserve strictement)
        const payeExistant = Math.min(Number(factureExistante.montantPaye || 0), totalHT);
        const ligneDispIdsActuels = new Set(lignesData.map((ld) => ld.ligneDispensationId));

        for (const ld of lignesData) {
          const lfExistante = ld.ligneDispensationId != null
            ? lignesParLigneDisp.get(ld.ligneDispensationId)
            : undefined;
          if (lfExistante) {
            // Mise à jour en place (l'ID de la ligne est PRESERVÉ → paiements partiels valides)
            await manager.update(LigneFacture, lfExistante.id, {
              type: ld.type,
              description: ld.description,
              quantite: ld.quantite,
              prixUnitaire: ld.prixUnitaire,
              tauxTVA: ld.tauxTVA,
              montantHT: ld.montantHT,
              montantTVA: ld.montantTVA,
              montantTTC: ld.montantTTC,
              dispensationId,
            });
          } else {
            await manager.insert(LigneFacture, { ...ld, factureId: factureExistante.id });
          }
        }

        // Supprimer uniquement les lignes devenues obsolètes (médicaments retirés)
        // ET qui n'ont aucun paiement rattaché (sinon on perdrait la traçabilité).
        for (const lf of lignesExistantes) {
          const encorePresente = lf.ligneDispensationId != null && ligneDispIdsActuels.has(lf.ligneDispensationId);
          if (encorePresente) continue;
          const nbPaiements = await manager.count(Paiement, { where: { ligneFactureId: lf.id } as any });
          if (nbPaiements === 0) {
            await manager.delete(LigneFacture, lf.id);
          }
        }

        factureExistante.consultationId = consultationId || dispensation.consultationId || factureExistante.consultationId;
        factureExistante.hospitalizationId = hospitalizationId || dispensation.hospitalizationId || factureExistante.hospitalizationId;
        factureExistante.patientId = dispensation.patientId ?? factureExistante.patientId;
        factureExistante.nomClient = dispensation.nomClient ?? factureExistante.nomClient;
        factureExistante.montantHT = totalHT;
        factureExistante.montantTTC = totalHT;
        factureExistante.montantNet = totalHT;

        // ✅ Recalculer le reste à payer à partir des paiements réels (source de vérité).
        //    - Les paiements ciblés (ligneFactureId) s'appliquent aux lignes conservées.
        //    - Les paiements globaux (sans ligne) s'appliquent en FIFO sur les lignes restantes.
        const paiementsFacture = await manager.find(Paiement, { where: { factureId: factureExistante.id, statut: StatutPaiement.VALIDE } as any });
        const lignesAFacturer = await manager.find(LigneFacture, {
          where: { factureId: factureExistante.id } as any,
          order: { id: 'ASC' },
        });
        const payeParLigne = new Map<number, number>();
        let restePaiementGlobal = 0;
        for (const p of paiementsFacture) {
          if (p.ligneFactureId != null) {
            payeParLigne.set(p.ligneFactureId, (payeParLigne.get(p.ligneFactureId) || 0) + Number(p.montant || 0));
          } else {
            restePaiementGlobal += Number(p.montant || 0);
          }
        }
        let totalPayeRecalcule = 0;
        for (const lf of lignesAFacturer) {
          const montantLigne = Number(lf.montantTTC || 0);
          let couvert = payeParLigne.get(lf.id) || 0;
          if (restePaiementGlobal > 0 && montantLigne > 0) {
            const aPrendre = Math.min(restePaiementGlobal, Math.max(0, montantLigne - couvert));
            couvert += aPrendre;
            restePaiementGlobal -= aPrendre;
          }
          totalPayeRecalcule += Math.min(couvert, montantLigne);
        }
        factureExistante.montantPaye = Math.min(totalPayeRecalcule, totalHT);
        factureExistante.montantRestant = Math.max(0, totalHT - factureExistante.montantPaye);
        if (factureExistante.montantRestant <= 0 && totalHT > 0) factureExistante.statut = StatutFacture.PAYEE;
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
        sourceRevenu: SourceRevenu.PHARMACIE,
        statut: StatutFacture.BROUILLON,
        creeParMembershipId: resolvedMembershipId ?? undefined,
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
      // ✅ Prise en charge assurance auto (créance, pas encaissement) — hors transaction
      const avecPec = await this.appliquerPriseEnChargeAutomatique(finalFacture, userId);
      if (avecPec.assuranceId != null) {
        const saved = await this.factureRepo.save(avecPec);
        await this.invalidateFacturationCache(userId, saved.id);
        return saved;
      }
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
      sourceRevenu: SourceRevenu.CONSULTATION,
      statut: StatutFacture.BROUILLON,  // ✅ Modifiable par le caissier avant validation (spécialité, etc.)
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    // ✅ Prise en charge assurance auto (créance, pas encaissement)
    await this.appliquerPriseEnChargeAutomatique(saved, userId);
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
      sourceRevenu: SourceRevenu.HOSPITALISATION,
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
      sourceRevenu: SourceRevenu.HOSPITALISATION,
      statut: StatutFacture.BROUILLON, // ✅ v6.0: aligné
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    // ✅ Prise en charge assurance auto (créance, pas encaissement)
    await this.appliquerPriseEnChargeAutomatique(saved, userId);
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
      // ✅ Source de revenu : Laboratoire ou Imagerie selon le type d'examen
      const sourceRevenu = typeExamen === 'LABO' ? 'LABORATOIRE' : 'IMAGERIE';
      const ins = await manager.query(
        `INSERT INTO facture ("user_id", "patient_id", "consultation_id", "hospitalization_id", "followup_id",
          "numeroFacture", "dateFacture", type, statut, "cree_par_membership_id", "source_revenu",
          "montantHT", "montantTTC", "montantNet", "montantRestant", "createdAt", "updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,NOW(),'EXAMEN','BROUILLON',$7,$8,$9,$9,$9,$9,NOW(),NOW())
         RETURNING id`,
        [userId, patientId, consultationId, hospitalizationId, hospitalizationFollowUpId, numeroFacture, membershipId, sourceRevenu, montantHT]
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

    // ✅ Prise en charge assurance auto (créance, pas encaissement) — hors transaction
    if (final.id) {
      const factureComplete = await this.factureRepo.findOne({
        where: { id: final.id, userId },
        relations: ['assurance'],
      });
      if (factureComplete) {
        const avecPec = await this.appliquerPriseEnChargeAutomatique(factureComplete, userId);
        if (avecPec.assuranceId != null) {
          await this.factureRepo.save(avecPec);
        }
      }
    }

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
      // ✅ Source de revenu : acte infirmier → SOINS_INFIRMIERS (séparé de la consultation)
      sourceRevenu: SourceRevenu.SOINS_INFIRMIERS,
      statut: StatutFacture.BROUILLON,
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    // ✅ Prise en charge assurance auto (créance, pas encaissement)
    await this.appliquerPriseEnChargeAutomatique(saved, userId);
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
      sourceRevenu: SourceRevenu.HOSPITALISATION,
      statut: StatutFacture.BROUILLON, // ✅ v6.0: aligné
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    // ✅ Prise en charge assurance auto (créance, pas encaissement)
    await this.appliquerPriseEnChargeAutomatique(saved, userId);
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
      sourceRevenu: SourceRevenu.ACTES_CHIRURGICAUX,
      statut: StatutFacture.BROUILLON, // ✅ v6.2: BROUILLON dès la programmation (aligné sur les autres modules)
      creeParMembershipId: membershipId,
      lignes: [ligne],
    });

    const saved = await this.factureRepo.save(facture);
    // ✅ Prise en charge assurance auto (créance, pas encaissement)
    await this.appliquerPriseEnChargeAutomatique(saved, userId);
    saved.calculerMontants();
    const final = await this.factureRepo.save(saved);
    await this.invalidateFacturationCache(userId, final.id);
    return final;
  }

  // ========== STATUT FACTURATION ACTES CHIRURGICAUX ==========

  /**
   * Retourne l'état de facturation d'un acte chirurgical.
   *
   * - `facture` : la facture liée à l'acte (ou null si aucune)
   * - `paye`    : true si la facture est intégralement réglée
   * - `statut`  : statut de facturation lisible (PAYEE / PARTIELLE / NON_PAYEE / EN_ATTENTE)
   */
  async getStatutFacturationActe(
    acteId: number,
    userId: number,
  ): Promise<{
    facture: Facture | null;
    paye: boolean;
    statut: 'PAYEE' | 'PARTIELLE' | 'NON_PAYEE' | 'EN_ATTENTE';
  }> {
    // ✅ Cherche la facture liée à l'acte via le champ facture.acteChirurgicalId
    // OU via une ligne de facture (ligne.acteChirurgicalId) — certains anciens
    // enregistrements n'ont le lien que sur la ligne.
    const facture = await this.factureRepo
      .createQueryBuilder('facture')
      .leftJoinAndSelect('facture.paiements', 'paiements')
      .leftJoinAndSelect('facture.remises', 'remises')
      .leftJoinAndSelect('facture.assurance', 'assurance')
      .leftJoinAndSelect('facture.lignes', 'lignes')
      .where('facture.acteChirurgicalId = :acteId', { acteId })
      .orWhere('lignes.acteChirurgicalId = :acteId', { acteId })
      .andWhere('facture.userId = :userId', { userId })
      .orderBy('facture.id', 'DESC')
      .getOne();

    if (!facture) {
      return { facture: null, paye: false, statut: 'EN_ATTENTE' };
    }

    // ✅ Le paiement est évalué sur les montants réels (recalculés) :
    // - PAYEE : restant <= 0 (ou statut PAYEE)
    // - PARTIELLE : montantPaye > 0 mais restant > 0
    // - NON_PAYEE : aucun paiement
    const montantPaye = Number(facture.montantPaye || 0);
    const montantRestant = Number(facture.montantRestant || 0);

    if (
      facture.statut === StatutFacture.PAYEE ||
      (montantRestant <= 0 && montantPaye > 0)
    ) {
      return { facture, paye: true, statut: 'PAYEE' };
    }

    if (montantPaye > 0 && montantRestant > 0) {
      return { facture, paye: false, statut: 'PARTIELLE' };
    }

    return { facture, paye: false, statut: 'NON_PAYEE' };
  }

  /**
   * Retourne l'état de facturation de plusieurs actes en UNE seule requête
   * (évite le N+1 sur les listes d'actes).
   */
  async getStatutsFacturationActes(
    acteIds: number[],
    userId: number,
  ): Promise<
    Record<
      number,
      {
        factureId: number | null;
        paye: boolean;
        statut: 'PAYEE' | 'PARTIELLE' | 'NON_PAYEE' | 'EN_ATTENTE';
      }
    >
  > {
    const resultat: Record<
      number,
      {
        factureId: number | null;
        paye: boolean;
        statut: 'PAYEE' | 'PARTIELLE' | 'NON_PAYEE' | 'EN_ATTENTE';
      }
    > = {};

    if (!acteIds.length) {
      return resultat;
    }

    const factures = await this.factureRepo
      .createQueryBuilder('facture')
      .leftJoinAndSelect('facture.lignes', 'lignes')
      .select([
        'facture.id',
        'facture.acteChirurgicalId',
        'facture.statut',
        'facture.montantPaye',
        'facture.montantRestant',
        'lignes.acteChirurgicalId',
      ])
      .where('facture.acteChirurgicalId IN (:...acteIds)', { acteIds })
      .orWhere('lignes.acteChirurgicalId IN (:...acteIds)', { acteIds })
      .andWhere('facture.userId = :userId', { userId })
      .getMany();

    for (const facture of factures) {
      // ✅ Déterminer l'acteId : via le champ facture OU via une ligne
      const acteId =
        facture.acteChirurgicalId ??
        facture.lignes?.find((l: LigneFacture) => l.acteChirurgicalId)
          ?.acteChirurgicalId;
      if (!acteId) continue;
      const montantPaye = Number(facture.montantPaye || 0);
      const montantRestant = Number(facture.montantRestant || 0);
      let statut: 'PAYEE' | 'PARTIELLE' | 'NON_PAYEE' | 'EN_ATTENTE';
      let paye = false;

      if (
        facture.statut === StatutFacture.PAYEE ||
        (montantRestant <= 0 && montantPaye > 0)
      ) {
        statut = 'PAYEE';
        paye = true;
      } else if (montantPaye > 0 && montantRestant > 0) {
        statut = 'PARTIELLE';
      } else {
        statut = 'NON_PAYEE';
      }

      resultat[acteId] = { factureId: facture.id, paye, statut };
    }

    return resultat;
  }

  // ========== PAIEMENTS ==========

  /**
   * Enregistre un paiement avec support combine :
   * Paiement direct, deduction de caution (useCaution), prise en charge assurance
   * Combinaison : assurance -> caution -> direct
   *
   * ✅ Modèle comptable : la part ASSURANCE non encore réglée par l'assureur est une
   *    CRÉANCE (facture.montantAssurance + assurance.montantRestantDu), PAS un encaissement.
   *    Un Paiement ModePaiement.ASSURANCE n'est créé que lors du règlement réel de l'assureur
   *    (voir enregistrerPaiementAssurance).
   */
  async enregistrerPaiement(
    dto: CreatePaiementDto,
    userId: number,
    membershipId: string,
  ): Promise<{ paiement: Paiement[]; caution?: Caution | null; montantRestantApres: number }> {
    return await this.dataSource.transaction((manager) =>
      this.executerPaiementFacture(manager, dto, userId, membershipId),
    );
  }

  /**
   * Cœur du paiement d'UNE facture, exécuté dans un manager/transaction fourni.
   * ✅ Réutilisé tel quel par le paiement simple et le paiement groupé :
   *    aucune duplication de la logique assurance / caution / ligne / statut.
   */
  private async executerPaiementFacture(
    manager: EntityManager,
    dto: CreatePaiementDto,
    userId: number,
    membershipId: string,
    options?: { groupeId?: string },
  ): Promise<{ paiement: Paiement[]; caution?: Caution | null; montantRestantApres: number }> {
    const facture = await manager.findOne(Facture, {
        where: { id: dto.factureId, userId },
        relations: ['paiements', 'patient', 'lignes', 'remises', 'assurance'],
      });
      if (!facture) throw new NotFoundException('Facture non trouvee');
      if (facture.statut === StatutFacture.ANNULEE) {
        throw new BadRequestException('Impossible de payer une facture annulee');
      }

      const montantRestantReel = Math.max(0, facture.montantRestant);
      let montantADeduire = 0; // part déjà couverte (assurance créance + caution + direct)
      let cautionUtilisee: Caution | null = null;
      const paiementsCrees: Paiement[] = [];
      let assuranceLiee: Assurance | null = null;

      // ════════════════════════════════════════════════════════════════
      // Etape 1 : Prise en charge assurance — enregistre la CRÉANCE.
      //    La facture est liée à l'assurance ; la part assurance reste due
      //    (à recouvrer) et n'est PAS comptée comme encaissée.
      // ════════════════════════════════════════════════════════════════
      if (dto.assuranceId || dto.montantAssurance) {
        const assuranceId = dto.assuranceId || facture.assuranceId;
        if (assuranceId) {
          const assurance = await manager.findOne(Assurance, { where: { id: assuranceId, userId } });
          if (assurance && assurance.isActive) {
            const taux = Number(assurance.tauxPriseEnCharge) || 0;
            const restantDispo = Math.max(0, montantRestantReel - montantADeduire);
            const montantCalc = dto.montantAssurance
              ? Math.min(Math.max(0, dto.montantAssurance), restantDispo)
              : Math.round((restantDispo * taux) / 100);
            if (montantCalc > 0) {
              // Lier la facture à l'assurance → calcul de la répartition (montantAssurance/montantPatient)
              facture.assuranceId = assuranceId;
              facture.assurance = assurance;
              montantADeduire += montantCalc;
              assuranceLiee = assurance;
              this.logger.log(
                `Prise en charge assurance #${assuranceId} sur facture #${facture.id}: créance ${montantCalc} FC (taux ${taux}%)`,
              );
            }
          }
        }
      }

      // ════════════════════════════════════════════════════════════════
      // Etape 2 : Déduction caution (moyen de paiement réel — mode CAUTION)
      //    ✅ Solde jamais négatif (min(soldeDispo, restant))
      //    ✅ Traçabilité complète via MouvementCaution (facture, solde avant/après, utilisateur)
      // ════════════════════════════════════════════════════════════════
      if (dto.useCaution) {
        const cautionsActives = await manager.find(Caution, {
          where: { patientId: facture.patientId, userId, statut: StatutCaution.ACTIVE },
          order: { createdAt: 'ASC' },
        });
        for (const caution of cautionsActives) {
          const soldeDispo = Number(caution.soldeDisponible || 0);
          if (soldeDispo <= 0) continue;
          const restantApres = Math.max(0, montantRestantReel - montantADeduire);
          if (restantApres <= 0) break;
          // Cap explicite si fourni (montantCaution), sinon le reste à payer
          const capCaution = dto.montantCaution && dto.montantCaution > 0
            ? Math.max(0, Math.min(dto.montantCaution, montantRestantReel - montantADeduire))
            : restantApres;
          const montantPrev = Math.min(soldeDispo, capCaution);
          if (montantPrev <= 0) continue;

          // Jamais de solde négatif
          const soldeApres = Math.max(0, soldeDispo - montantPrev);
          caution.montantUtilise = (caution.montantUtilise || 0) + montantPrev;
          caution.soldeDisponible = soldeApres;
          if (soldeApres <= 0) caution.statut = StatutCaution.EPUISEE;
          else caution.calculerSolde();
          await manager.save(caution);
          cautionUtilisee = caution;

          // Traçabilité : mouvement de caution (solde avant/après, facture, utilisateur)
          await manager.save(manager.create(MouvementCaution, {
            cautionId: caution.id,
            type: TypeMouvementCaution.DEDUCTION_ACTE,
            montant: montantPrev,
            soldeAvant: soldeDispo,
            soldeApres,
            factureId: dto.factureId,
            description: `Paiement facture ${facture.numeroFacture} (${montantPrev} FC)`,
            effectueParMembershipId: membershipId,
          }));

          // Paiement réel mode CAUTION
          paiementsCrees.push(await manager.save(manager.create(Paiement, {
            factureId: dto.factureId, userId, patientId: facture.patientId,
            datePaiement: new Date(dto.datePaiement), montant: montantPrev,
            modePaiement: ModePaiement.CAUTION, encaisseParMembershipId: membershipId,
            reference: 'CAUTION-' + caution.id, statut: StatutPaiement.VALIDE, currency: dto.currency || 'FC',
            groupeId: options?.groupeId,
          })));
          montantADeduire += montantPrev;
        }
      }

      // ════════════════════════════════════════════════════════════════
      // Etape 3 : Paiement direct patient
      //    ⚠️ Une ligne entièrement payée ne peut PAS être re-sélectionnée :
      //    le montant max par ligne = max(0, montantTTC ligne − déjà payé ligne).
      // ════════════════════════════════════════════════════════════════
      if (dto.ligneFactureId) {
        const ligne = facture.lignes.find((item) => item.id === dto.ligneFactureId);
        if (!ligne) throw new BadRequestException('La ligne de facture selectionnee n appartient pas a cette facture');
        // Montant restant sur CETTE ligne (paiements ciblés déjà enregistrés)
        const dejaPayeLigne = (facture.paiements || [])
          .filter((p) => p.statut === StatutPaiement.VALIDE && p.ligneFactureId === ligne.id)
          .reduce((s, p) => s + Number(p.montant || 0), 0);
        // ✅ Reste de ligne = TTC − remise ventilée − paiements ciblés.
        const netLigne = Math.max(
          0,
          Number(ligne.montantTTC || 0) - Number(ligne.montantRemise || 0),
        );
        const restantLigne = Math.max(0, netLigne - dejaPayeLigne);
        if (restantLigne <= 0) {
          throw new BadRequestException('Cette ligne de facture est deja entierement reglee');
        }
      }

      const montantDirectMax = Math.max(0, montantRestantReel - montantADeduire);
      const montantDirect = Math.min(dto.montant, montantDirectMax);
      if (montantDirect > 0.01) {
        paiementsCrees.push(await manager.save(manager.create(Paiement, {
          ...dto,
          userId,
          patientId: facture.patientId,
          encaisseParMembershipId: membershipId,
          montant: montantDirect,
          ligneFactureId: dto.ligneFactureId,
          statut: StatutPaiement.VALIDE,
          currency: dto.currency || 'FC',
          montantEnFC: dto.montantEnFC,
          groupeId: options?.groupeId,
        })));
        montantADeduire += montantDirect;
      }

      // ════════════════════════════════════════════════════════════════
      // Recalcul — les montants de la facture sont recalculés depuis les
      // paiements VALIDE réels (le montantPaye ne contient PAS la créance assurance)
      // ════════════════════════════════════════════════════════════════
      facture.paiements = await manager.find(Paiement, {
        where: { factureId: facture.id, statut: StatutPaiement.VALIDE } as any,
      });
      facture.calculerMontants();

      // Statut : PAYEE si plus rien à payer, PARTIELLE si la part patient est réglée
      // mais qu'une créance assurance (ou un solde) demeure, sinon BROUILLON.
      if (facture.montantRestant <= 0) facture.statut = StatutFacture.PAYEE;
      else if (facture.montantPaye > 0 || facture.assuranceId) facture.statut = StatutFacture.PARTIELLE;
      await manager.save(facture);

      // Mettre à jour le grand livre de l'assurance (créances réelles)
      if (assuranceLiee) {
        await this.recalculerAssuranceLedger(manager, assuranceLiee.id, userId);
      }

      await this.invalidateFacturationCache(userId, dto.factureId);
      await this.cacheManager.set('examens:cache-version:' + userId, Date.now(), 24 * 60 * 60 * 1000);

      // Emettre evenement paiement pour les modules connectes (pharmacie, examens)
      try {
        this.eventEmitter.emit(PAIEMENT_ENREGISTRE, {
          factureId: dto.factureId,
          userId,
          montantPaye: montantADeduire,
          montantRestantApres: Math.max(0, montantRestantReel - montantADeduire),
          statutFacture: facture.statut,
          lignesFactureIds: [...new Set(paiementsCrees.map((p) => p.ligneFactureId).filter((id): id is number => id != null))],
        });
      } catch (eventErr: any) {
        this.logger.error('Erreur emission evenement paiement: ' + eventErr.message);
      }

    return {
      paiement: paiementsCrees,
      caution: cautionUtilisee,
      montantRestantApres: Math.max(0, montantRestantReel - montantADeduire),
    };
  }

  /**
   * Paiement GROUPÉ : règle en une seule opération plusieurs factures d'un
   * même patient (non payées ou partiellement payées).
   *
   * ✅ Additif : chaque facture est traitée par le même cœur que le paiement
   *    simple (`executerPaiementFacture`). La logique par facture est donc
   *    strictement identique ; seule l'orchestration est mutualisée.
   * ✅ Une facture entièrement payée ou annulée ne peut pas être incluse.
   */
  async enregistrerPaiementsGroupes(
    dto: CreatePaiementGroupeDto,
    userId: number,
    membershipId: string,
  ): Promise<{
    groupeId: string;
    patientId: number;
    nombreFactures: number;
    totalEncaisse: number;
    paiements: Paiement[];
    factures: Array<{
      factureId: number;
      numeroFacture: string;
      statut: StatutFacture;
      montantPaye: number;
      montantRestant: number;
      montantRemise: number;
      montantEncaisse: number;
    }>;
  }> {
    return await this.dataSource.transaction(async (manager) => {
      if (!dto.allocations?.length) {
        throw new BadRequestException('Aucune facture sélectionnée');
      }

      // ✅ Identifiant commun à tous les paiements créés → reçu groupé unique.
      const groupeId = randomUUID();

      const factureIds = dto.allocations.map((a) => a.factureId);
      if (new Set(factureIds).size !== factureIds.length) {
        throw new BadRequestException(
          'Une même facture est présente plusieurs fois dans le paiement groupé',
        );
      }

      const factures = await manager.find(Facture, {
        where: { id: In(factureIds), userId },
        relations: ['paiements', 'patient', 'lignes', 'remises', 'assurance'],
      });
      if (factures.length !== factureIds.length) {
        throw new NotFoundException('Une ou plusieurs factures sont introuvables');
      }

      // ✅ Toutes les factures doivent concerner le même patient (sécurité).
      const patientIds = new Set(factures.map((f) => f.patientId));
      if (patientIds.size > 1 || !patientIds.has(dto.patientId)) {
        throw new BadRequestException(
          'Toutes les factures d’un paiement groupé doivent appartenir au même patient',
        );
      }

      const paiements: Paiement[] = [];
      const resultats: Array<{
        factureId: number;
        numeroFacture: string;
        statut: StatutFacture;
        montantPaye: number;
        montantRestant: number;
        montantRemise: number;
        montantEncaisse: number;
      }> = [];
      let totalEncaisse = 0;

      for (const alloc of dto.allocations) {
        const facture = factures.find((f) => f.id === alloc.factureId);
        if (!facture) {
          throw new NotFoundException(`Facture #${alloc.factureId} introuvable`);
        }
        if (facture.statut === StatutFacture.ANNULEE) {
          throw new BadRequestException(
            `Impossible de payer la facture ${facture.numeroFacture} : facture annulée`,
          );
        }

        const restant = Math.max(0, Number(facture.montantRestant || 0));
        if (restant <= 0) {
          throw new BadRequestException(
            `La facture ${facture.numeroFacture} est déjà entièrement payée`,
          );
        }

        // ✅ Sélection ligne par ligne (examens, médicaments…).
        //    - 1 ligne cochée  → paiement ciblé sur cette ligne ;
        //    - plusieurs lignes → paiement de la somme de leur reste dû.
        let ligneFactureId = alloc.ligneFactureId;
        let montantCible =
          alloc.montant != null ? Number(alloc.montant) : restant;

        if (alloc.ligneFactureIds?.length) {
          const restantsParLigne = this.calculerRestantParLigne(facture);
          const lignesValides = alloc.ligneFactureIds.filter(
            (id) => (restantsParLigne.get(id) || 0) > 0,
          );
          if (!lignesValides.length) {
            throw new BadRequestException(
              `Aucune ligne payable sélectionnée sur la facture ${facture.numeroFacture}`,
            );
          }
          const totalLignes = lignesValides.reduce(
            (s, id) => s + (restantsParLigne.get(id) || 0),
            0,
          );
          if (lignesValides.length === 1) {
            const [ligneUnique] = lignesValides;
            ligneFactureId = ligneUnique;
            montantCible =
              alloc.montant != null
                ? Number(alloc.montant)
                : restantsParLigne.get(ligneUnique!) || 0;
          } else {
            ligneFactureId = undefined;
            montantCible =
              alloc.montant != null ? Number(alloc.montant) : totalLignes;
          }
        }

        if (!Number.isFinite(montantCible) || montantCible <= 0) {
          throw new BadRequestException(
            `Montant invalide pour la facture ${facture.numeroFacture}`,
          );
        }

        const paiementDto: CreatePaiementDto = {
          factureId: facture.id,
          ligneFactureId,
          datePaiement: dto.datePaiement,
          montant: montantCible,
          modePaiement: dto.modePaiement,
          useCaution: dto.useCaution,
          assuranceId: dto.assuranceId ?? facture.assuranceId ?? undefined,
          montantAssurance: alloc.montantAssurance,
          montantCaution: alloc.montantCaution,
          reference: dto.reference,
          notes: dto.notes,
          currency: dto.currency || facture.currency || 'FC',
          montantEnFC: dto.montantEnFC,
        };

        const res = await this.executerPaiementFacture(
          manager,
          paiementDto,
          userId,
          membershipId,
          { groupeId },
        );
        paiements.push(...res.paiement);
        const montantEncaisse = res.paiement.reduce(
          (s, p) => s + Number(p.montant || 0),
          0,
        );
        totalEncaisse += montantEncaisse;

        const maj = await manager.findOne(Facture, {
          where: { id: facture.id, userId },
        });
        resultats.push({
          factureId: facture.id,
          numeroFacture: facture.numeroFacture,
          statut: (maj?.statut ?? facture.statut) as StatutFacture,
          montantPaye: Number(maj?.montantPaye || 0),
          montantRestant: Number(maj?.montantRestant || 0),
          montantRemise: Number(maj?.montantRemise || 0),
          montantEncaisse,
        });
      }

      await this.invalidateFacturationCache(userId);

      return {
        groupeId,
        patientId: dto.patientId,
        nombreFactures: resultats.length,
        totalEncaisse,
        paiements,
        factures: resultats,
      };
    });
  }

  /**
   * Reste dû par ligne de facture, en répliquant la logique FIFO utilisée par
   * le frontend : les paiements ciblés d'une ligne s'imputent à cette ligne,
   * les paiements globaux (sans ligne) couvrent les lignes dans l'ordre.
   * Sert à la sélection ligne par ligne du paiement groupé.
   */
  private calculerRestantParLigne(facture: Facture): Map<number, number> {
    const paiementsValides = (facture.paiements || []).filter(
      (p) => p.statut === StatutPaiement.VALIDE,
    );
    const paiementsParLigne = new Map<number, number>();
    let restePaiementGlobal = 0;
    for (const p of paiementsValides) {
      if (p.ligneFactureId != null) {
        paiementsParLigne.set(
          p.ligneFactureId,
          (paiementsParLigne.get(p.ligneFactureId) || 0) + Number(p.montant || 0),
        );
      } else {
        restePaiementGlobal += Number(p.montant || 0);
      }
    }

    const restants = new Map<number, number>();
    for (const ligne of facture.lignes || []) {
      // ✅ Net de ligne = TTC − remise ventilée sur la ligne.
      const montantLigne = Math.max(
        0,
        Number(ligne.montantTTC || 0) - Number(ligne.montantRemise || 0),
      );
      let dejaPaye = paiementsParLigne.get(ligne.id) || 0;
      if (restePaiementGlobal > 0 && montantLigne > 0) {
        const aPrendre = Math.min(
          restePaiementGlobal,
          Math.max(0, montantLigne - dejaPaye),
        );
        dejaPaye += aPrendre;
        restePaiementGlobal -= aPrendre;
      }
      restants.set(ligne.id, Math.max(0, montantLigne - dejaPaye));
    }
    return restants;
  }

  /**
   * ✅ Ventile une remise (au niveau facture) sur les lignes de la facture,
   * proportionnellement au TTC restant de chaque ligne, et persiste la part
   * par ligne (`ligne.montantRemise`). Chaque ligne garde ainsi son propre
   * reste dû : elle n'est soldée que lorsqu'il atteint 0.
   */
  private async ventilerRemiseSurLignes(
    manager: EntityManager,
    facture: Facture,
    montant: number,
  ): Promise<void> {
    const lignes = (facture.lignes || []) as LigneFacture[];
    if (!lignes.length || montant <= 0) return;

    const bases = lignes.map((l) =>
      Math.max(0, Number(l.montantTTC || 0) - Number(l.montantRemise || 0)),
    );
    const totalBase = bases.reduce((a, b) => a + b, 0);
    if (totalBase <= 0) return;

    const cible = Math.min(montant, totalBase);
    const allocs = bases.map(
      (b) => Math.round(((cible * b) / totalBase) * 100) / 100,
    );
    let delta =
      Math.round(
        (cible - allocs.reduce((a, b) => a + b, 0)) * 100,
      ) / 100;

    // Reporter le reliquat d'arrondi sur les lignes ayant encore de la marge.
    const ordre = lignes
      .map((_, i) => i)
      .sort((a, b) => bases[b]! - bases[a]!);
    for (const i of ordre) {
      if (Math.abs(delta) < 0.005) break;
      const marge = bases[i]! - allocs[i]!;
      const ajust =
        delta > 0 ? Math.min(marge, delta) : Math.max(-allocs[i]!, delta);
      allocs[i] = Math.round((allocs[i]! + ajust) * 100) / 100;
      delta = Math.round((delta - ajust) * 100) / 100;
    }

    for (let i = 0; i < lignes.length; i += 1) {
      if (allocs[i]! <= 0) continue;
      lignes[i]!.montantRemise =
        Math.round(
          (Number(lignes[i]!.montantRemise || 0) + allocs[i]!) * 100,
        ) / 100;
    }
    await manager.save(lignes);
  }

  /**
   * Recalcule le grand livre comptable d'une assurance :
   *   montantTotalFacture  = Σ montantAssurance des factures liées (créances)
   *   montantTotalPaye     = Σ paiements ASSURANCE réellement reçus (encaissés)
   *   montantRestantDu     = montantTotalFacture − montantTotalPaye (jamais négatif)
   */
  private async recalculerAssuranceLedger(
    manager: any,
    assuranceId: number,
    userId: number,
  ): Promise<void> {
    const assurance = await manager.findOne(Assurance, { where: { id: assuranceId, userId } });
    if (!assurance) return;

    const factures = await manager.find(Facture, {
      where: { assuranceId, userId } as any,
    }) as Array<Facture>;
    const montantTotalFacture = factures.reduce(
      (s: number, f: Facture) => s + Number(f.montantAssurance || 0),
      0,
    );

    let montantTotalPaye = 0;
    if (factures.length > 0) {
      const ids: number[] = factures.map((f: Facture) => f.id);
      const raw = await manager
        .createQueryBuilder(Paiement, 'p')
        .select('COALESCE(SUM(p.montant), 0)', 'total')
        .where('p.factureId IN (:...ids)', { ids })
        .andWhere('p.modePaiement = :mode', { mode: ModePaiement.ASSURANCE })
        .andWhere('p.statut = :statut', { statut: StatutPaiement.VALIDE })
        .getRawOne();
      montantTotalPaye = Number(raw?.total || 0);
    }

    assurance.montantTotalFacture = Math.round(montantTotalFacture * 100) / 100;
    assurance.montantTotalPaye = Math.round(montantTotalPaye * 100) / 100;
    assurance.montantRestantDu = Math.max(0, Math.round((montantTotalFacture - montantTotalPaye) * 100) / 100);
    await manager.save(assurance);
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

  /**
   * Historique des paiements encaissés (onglet Encaissements).
   * Filtres : période, mode de paiement, patient. Pagination offset.
   */
  async getPaiementsHistorique(
    userId: number,
    options: {
      startDate?: Date;
      endDate?: Date;
      modePaiement?: ModePaiement;
      patientId?: number;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(200, Math.max(1, options.limit || 20));

    const build = () => {
      const qb = this.paiementRepo
        .createQueryBuilder('p')
        .innerJoin('p.facture', 'f')
        .leftJoin('p.patient', 'patient')
        .leftJoin('p.encaisseParMembership', 'm')
        .leftJoin('m.identity', 'identity')
        .where('f.userId = :userId', { userId })
        .andWhere('p.statut = :valide', { valide: StatutPaiement.VALIDE });
      if (options.startDate) {
        qb.andWhere('p.datePaiement >= :startDate', {
          startDate: options.startDate,
        });
      }
      if (options.endDate) {
        qb.andWhere('p.datePaiement <= :endDate', { endDate: options.endDate });
      }
      if (options.modePaiement) {
        qb.andWhere('p.modePaiement = :modePaiement', {
          modePaiement: options.modePaiement,
        });
      }
      if (options.patientId) {
        qb.andWhere('p.patientId = :patientId', { patientId: options.patientId });
      }
      return qb;
    };

    const total = await build().getCount();
    const rows = await build()
      .select('p.id', 'id')
      .addSelect('p.datePaiement', 'datePaiement')
      .addSelect('p.montant', 'montant')
      .addSelect('p.modePaiement', 'modePaiement')
      .addSelect('p.reference', 'reference')
      .addSelect('p.groupeId', 'groupeId')
      .addSelect('p.factureId', 'factureId')
      .addSelect('f.numeroFacture', 'numeroFacture')
      .addSelect('p.patientId', 'patientId')
      .addSelect(`COALESCE(patient.firstName, '')`, 'patientFirstName')
      .addSelect(`COALESCE(patient.lastName, '')`, 'patientLastName')
      .addSelect(`COALESCE(identity.prenom, '')`, 'caissierPrenom')
      .addSelect(`COALESCE(identity.nom, '')`, 'caissierNom')
      .orderBy('p.datePaiement', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany();

    return {
      items: rows.map((r: any) => ({
        id: Number(r.id),
        datePaiement: r.datePaiement,
        montant: Number(r.montant || 0),
        modePaiement: r.modePaiement,
        reference: r.reference || null,
        groupeId: r.groupeId || null,
        factureId: Number(r.factureId),
        numeroFacture: r.numeroFacture,
        patientId: r.patientId ? Number(r.patientId) : null,
        patientNom:
          `${r.patientFirstName || ''} ${r.patientLastName || ''}`.trim() ||
          'Client externe',
        encaissePar:
          `${r.caissierPrenom || ''} ${r.caissierNom || ''}`.trim() || null,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ========== REMISES ==========

  async appliquerRemise(
    factureId: number,
    dto: CreateRemiseDto,
    userId: number,
    membershipId: string,
  ): Promise<Remise> {
    return await this.dataSource.transaction((manager) =>
      this.executerRemiseFacture(manager, factureId, dto, userId, membershipId),
    );
  }

  /**
   * Cœur de l'application d'une remise sur UNE facture (manager fourni).
   * ✅ Réutilisé par la remise simple et la remise groupée.
   *
   * @param options.permettreFacturesPartiellementPayees
   *   true → remise groupée : autorise une facture validée/partielle (même
   *   déjà partiellement payée), à condition que la remise n'excède pas le
   *   reste à payer. false/défaut → règle historique : brouillon uniquement.
   */
  private async executerRemiseFacture(
    manager: EntityManager,
    factureId: number,
    dto: CreateRemiseDto,
    userId: number,
    membershipId: string,
    options?: {
      permettreFacturesPartiellementPayees?: boolean;
      /** Ventilation : montant exact imposé (remise globale répartie). */
      montantImpose?: number;
      /** Regroupement : lot de remises issues d'une même remise globale. */
      groupeRemiseId?: string;
    },
  ): Promise<Remise> {
    const facture = await manager.findOne(Facture, {
      where: { id: factureId, userId },
      // ✅ CRITIQUE : charger `lignes` (sinon calculerMontants() remet le TTC
      //    à 0 → net 0 → reste 0 → la facture serait marquée « payée » à tort).
      relations: ['remises', 'lignes', 'paiements', 'assurance'],
    });

    if (!facture) {
      throw new NotFoundException('Facture non trouvée');
    }

    if (options?.permettreFacturesPartiellementPayees) {
      if (facture.statut === StatutFacture.ANNULEE) {
        throw new BadRequestException(
          `Impossible d'accorder une remise sur la facture ${facture.numeroFacture} : facture annulée`,
        );
      }
      if (facture.statut === StatutFacture.PAYEE) {
        throw new BadRequestException(
          `Impossible d'accorder une remise sur la facture ${facture.numeroFacture} : elle est déjà entièrement payée`,
        );
      }
    } else if (facture.statut !== StatutFacture.BROUILLON) {
      throw new BadRequestException(
        "Les remises ne peuvent être appliquées qu'aux factures en brouillon",
      );
    }

      let montant = 0;
      if (options?.montantImpose != null) {
        montant = Math.max(0, Number(options.montantImpose));
      } else if (dto.type === TypeRemise.POURCENTAGE) {
        montant = (facture.montantTTC * dto.valeur) / 100;
      } else {
        montant = dto.valeur;
      }
      montant = Math.round(montant * 100) / 100;

      // ✅ Plafond cumulé : la somme des remises ne peut pas dépasser le TTC.
      const dejaRemise = (facture.remises || []).reduce(
        (s, r) => s + Number(r.montant || 0),
        0,
      );
      if (montant + dejaRemise > Number(facture.montantTTC || 0) + 0.005) {
        throw new BadRequestException(
          `Le cumul des remises ne peut pas dépasser le montant TTC de la facture ${facture.numeroFacture}`,
        );
      }
      if (montant <= 0) {
        throw new BadRequestException(
          `Le montant de la remise doit être supérieur à 0 (facture ${facture.numeroFacture})`,
        );
      }

      // ✅ Remise sur facture partiellement payée (groupée) : la remise ne peut
      //    pas faire descendre le net sous ce qui a déjà été encaissé.
      if (
        options?.permettreFacturesPartiellementPayees &&
        Number(facture.montantPaye || 0) > 0 &&
        montant > Number(facture.montantRestant || 0)
      ) {
        throw new BadRequestException(
          `Remise trop élevée sur la facture ${facture.numeroFacture} : le reste à payer est de ${facture.montantRestant}`,
        );
      }

      const remise = manager.create(Remise, {
        ...dto,
        type:
          options?.montantImpose != null ? TypeRemise.MONTANT_FIXE : dto.type,
        valeur: options?.montantImpose != null ? montant : dto.valeur,
        factureId,
        montant,
        accordeeParMembershipId: membershipId,
        groupeRemiseId: options?.groupeRemiseId,
      });

      const savedRemise = await manager.save(remise);

      // ✅ Ventiler la remise sur les lignes (persistée par ligne) : chaque
      //    ligne voit son reste dû diminuer et ne sera soldée qu'au paiement.
      await this.ventilerRemiseSurLignes(manager, facture, montant);

      // Recalculer les montants
      facture.remises = await manager.find(Remise, {
        where: { factureId },
      });
      facture.calculerMontants();

      // ✅ Statut cohérent après remise : soldée si le net devient nul,
      //    partielle si un encaissement existe, sinon statut inchangé.
      if (facture.montantRestant <= 0) {
        facture.statut = StatutFacture.PAYEE;
      } else if (Number(facture.montantPaye || 0) > 0) {
        facture.statut = StatutFacture.PARTIELLE;
      }
      await manager.save(facture);

      // ✅ Comptabilisation : répercuter la remise dans le compte financier
      // du patient (totalFacture / totalRemise / totalDu), pour que la remise
      // apparaisse dans le compte de l'hôpital et pas seulement sur la facture.
      if (facture.compteFinancierId) {
        const compte = await manager.findOne(CompteFinancier, {
          where: { id: facture.compteFinancierId, userId },
        });
        if (compte) {
          const [facturesCompte, paiementsCompte, cautionsCompte] =
            await Promise.all([
              manager.find(Facture, {
                where: { compteFinancierId: facture.compteFinancierId, userId },
              }),
              manager.find(Paiement, {
                where: { compteFinancierId: facture.compteFinancierId, userId },
              }),
              manager.find(Caution, {
                where: { compteFinancierId: facture.compteFinancierId, userId },
              }),
            ]);
          compte.recalculerSynthese(
            facturesCompte,
            paiementsCompte,
            cautionsCompte,
          );
          await manager.save(compte);
        }
      }

    // ✅ Invalider cache après remise
    await this.invalidateFacturationCache(userId, factureId);

    return savedRemise;
  }

  /**
   * Remise GROUPÉE sur plusieurs factures d'un même patient.
   *
   * Deux modes :
   *  1. Remise GLOBALE (`montantGlobal`) : ventilée automatiquement sur chaque
   *     facture (proportionnelle au TTC, ou à parts égales) puis persistée
   *     facture par facture → chaque facture reste soldable indépendamment.
   *  2. Remise PAR FACTURE (`type` + `valeur`) : même règle appliquée à chaque
   *     facture (mode historique).
   *
   * Toutes les remises du lot partagent un `groupeRemiseId` pour l'audit.
   */
  async appliquerRemisesGroupees(
    dto: CreateRemiseGroupeeDto,
    userId: number,
    membershipId: string,
  ): Promise<{
    groupeRemiseId: string;
    modeGlobal: boolean;
    nombreRemises: number;
    montantTotalRemises: number;
    remises: Array<{
      remiseId: number;
      factureId: number;
      numeroFacture: string;
      montant: number;
      montantRemiseFacture: number;
      montantNetFacture: number;
      montantRestantFacture: number;
    }>;
  }> {
    return await this.dataSource.transaction(async (manager) => {
      const factureIds = [...new Set(dto.factureIds || [])];
      if (!factureIds.length) {
        throw new BadRequestException('Aucune facture sélectionnée');
      }

      const factures = await manager.find(Facture, {
        where: { id: In(factureIds), userId },
        relations: ['remises'],
      });
      if (factures.length !== factureIds.length) {
        throw new NotFoundException('Une ou plusieurs factures sont introuvables');
      }
      const patientIds = new Set(factures.map((f) => f.patientId));
      if (patientIds.size > 1) {
        throw new BadRequestException(
          'Toutes les factures d’une remise groupée doivent appartenir au même patient',
        );
      }

      const groupeRemiseId = randomUUID();
      const modeGlobal =
        dto.montantGlobal != null && Number(dto.montantGlobal) > 0;

      // ✅ Ventilation calculée AVANT écriture (validation + répartition).
      const allocations = this.calculerAllocationsRemise(
        factures,
        dto,
        factureIds,
      );
      const byId = new Map(factures.map((f) => [f.id, f]));

      const remises: Array<{
        remiseId: number;
        factureId: number;
        numeroFacture: string;
        montant: number;
        montantRemiseFacture: number;
        montantNetFacture: number;
        montantRestantFacture: number;
      }> = [];
      let montantTotalRemises = 0;

      for (const alloc of allocations) {
        if (alloc.remise <= 0) continue;
        const remiseDto: CreateRemiseDto = {
          type: dto.type ?? TypeRemise.MONTANT_FIXE,
          valeur: dto.valeur ?? 0,
          motif: dto.motif,
          notes: dto.notes,
        };
        const remise = await this.executerRemiseFacture(
          manager,
          alloc.factureId,
          remiseDto,
          userId,
          membershipId,
          {
            permettreFacturesPartiellementPayees: true,
            groupeRemiseId,
            montantImpose: modeGlobal ? alloc.remise : undefined,
          },
        );

        const maj = await manager.findOne(Facture, {
          where: { id: alloc.factureId, userId },
        });
        montantTotalRemises += Number(remise.montant || 0);
        remises.push({
          remiseId: remise.id,
          factureId: alloc.factureId,
          numeroFacture:
            maj?.numeroFacture ||
            byId.get(alloc.factureId)?.numeroFacture ||
            alloc.factureId.toString(),
          montant: Number(remise.montant || 0),
          montantRemiseFacture: Number(maj?.montantRemise || 0),
          montantNetFacture: Number(maj?.montantNet || 0),
          montantRestantFacture: Number(maj?.montantRestant || 0),
        });
      }

      await this.invalidateFacturationCache(userId);

      return {
        groupeRemiseId,
        modeGlobal,
        nombreRemises: remises.length,
        montantTotalRemises: Math.round(montantTotalRemises * 100) / 100,
        remises,
      };
    });
  }

  /**
   * Simule une remise groupée SANS écrire en base : support de la validation
   * inline côté frontend (dépassement + prévisualisation de la ventilation).
   */
  async simulerRemiseGroupee(dto: CreateRemiseGroupeeDto, userId: number) {
    const factureIds = [...new Set(dto.factureIds || [])];
    if (!factureIds.length) {
      throw new BadRequestException('Aucune facture sélectionnée');
    }
    const factures = await this.factureRepo.find({
      where: { id: In(factureIds), userId },
      relations: ['remises'],
    });
    if (factures.length !== factureIds.length) {
      throw new NotFoundException('Une ou plusieurs factures sont introuvables');
    }
    const patientIds = new Set(factures.map((f) => f.patientId));
    if (patientIds.size > 1) {
      throw new BadRequestException(
        'Toutes les factures doivent appartenir au même patient',
      );
    }

    const totalFactures = factures.reduce(
      (s, f) => s + Number(f.montantTTC || 0),
      0,
    );
    const montantRemisableTotal = factures.reduce(
      (s, f) => s + this.plafondRemiseFacture(f),
      0,
    );

    try {
      const allocations = this.calculerAllocationsRemise(
        factures,
        dto,
        factureIds,
      );
      const montantTotalRemises = allocations.reduce(
        (s, a) => s + a.remise,
        0,
      );
      return {
        valide: montantTotalRemises > 0,
        message: 'Remise valide',
        montantGlobal: Number(dto.montantGlobal || 0),
        totalFactures: Math.round(totalFactures * 100) / 100,
        montantRemisableTotal: Math.round(montantRemisableTotal * 100) / 100,
        montantTotalRemises: Math.round(montantTotalRemises * 100) / 100,
        allocations: allocations.map((a) => ({
          factureId: a.factureId,
          numeroFacture: a.numeroFacture,
          montantTTC: a.base,
          plafond: a.maxRemise,
          remise: a.remise,
          montantNetApres: Math.max(0, Math.round((a.base - a.remise) * 100) / 100),
        })),
      };
    } catch (e) {
      return {
        valide: false,
        message: e instanceof Error ? e.message : 'Remise invalide',
        montantGlobal: Number(dto.montantGlobal || 0),
        totalFactures: Math.round(totalFactures * 100) / 100,
        montantRemisableTotal: Math.round(montantRemisableTotal * 100) / 100,
        montantTotalRemises: 0,
        allocations: [],
      };
    }
  }

  /** Plafond de remise encore applicable sur une facture (cumul inclus). */
  private plafondRemiseFacture(facture: Facture): number {
    if (
      facture.statut === StatutFacture.ANNULEE ||
      facture.statut === StatutFacture.PAYEE
    ) {
      return 0;
    }
    const dejaRemise = (facture.remises || []).reduce(
      (s, r) => s + Number(r.montant || 0),
      0,
    );
    const restantTTC = Math.max(
      0,
      Number(facture.montantTTC || 0) - dejaRemise,
    );
    const paye = Number(facture.montantPaye || 0);
    if (paye > 0) {
      return Math.max(
        0,
        Math.min(restantTTC, Number(facture.montantRestant || 0)),
      );
    }
    return restantTTC;
  }

  /**
   * Calcule la remise par facture (pure, sans I/O → testable).
   * - mode global : ventilation de `montantGlobal` avec plafonds ;
   * - mode par facture : même règle (pourcentage/fixe) sur chaque facture.
   */
  private calculerAllocationsRemise(
    factures: Facture[],
    dto: CreateRemiseGroupeeDto,
    ordre: number[],
  ): Array<{
    factureId: number;
    numeroFacture: string;
    base: number;
    maxRemise: number;
    remise: number;
  }> {
    const byId = new Map(factures.map((f) => [f.id, f]));
    const items = ordre
      .map((id) => byId.get(id))
      .filter((f): f is Facture => Boolean(f))
      .map((f) => ({
        factureId: f.id,
        numeroFacture: f.numeroFacture,
        base: Number(f.montantTTC || 0),
        maxRemise: this.plafondRemiseFacture(f),
      }));

    const modeGlobal =
      dto.montantGlobal != null && Number(dto.montantGlobal) > 0;

    if (!modeGlobal) {
      const valeur = Number(dto.valeur || 0);
      const type = dto.type ?? TypeRemise.MONTANT_FIXE;
      return items.map((it) => {
        const brute =
          type === TypeRemise.POURCENTAGE ? (it.base * valeur) / 100 : valeur;
        const remise = Math.round(brute * 100) / 100;
        if (remise <= 0) {
          throw new BadRequestException(
            'Le montant de la remise doit être supérieur à 0',
          );
        }
        if (remise > it.maxRemise + 0.005) {
          throw new BadRequestException(
            `La remise (${remise}) dépasse le montant remisable de la facture ${it.numeroFacture} (${Math.round(it.maxRemise * 100) / 100})`,
          );
        }
        return { ...it, remise };
      });
    }

    const montantGlobal = Math.round(Number(dto.montantGlobal) * 100) / 100;
    const capacite = items.reduce((s, it) => s + it.maxRemise, 0);
    if (montantGlobal > capacite + 0.005) {
      throw new BadRequestException(
        `La remise globale (${montantGlobal}) dépasse le montant remisable total (${Math.round(capacite * 100) / 100})`,
      );
    }

    const shares = this.ventilerRemiseGlobale(
      items,
      montantGlobal,
      dto.repartition || 'PROPORTIONNELLE',
    );
    return items.map((it) => ({ ...it, remise: shares.get(it.factureId) || 0 }));
  }

  /**
   * Ventilation d'un montant global sur des factures avec plafonds.
   * Remplissage itératif : la somme retournée = montantGlobal (arrondi 2).
   */
  private ventilerRemiseGlobale(
    items: Array<{ factureId: number; base: number; maxRemise: number }>,
    montantGlobal: number,
    repartition: 'PROPORTIONNELLE' | 'EGALE',
  ): Map<number, number> {
    const result = new Map<number, number>();
    if (!items.length || montantGlobal <= 0) {
      items.forEach((i) => result.set(i.factureId, 0));
      return result;
    }

    const restantCap = new Map(
      items.map((i) => [i.factureId, Math.max(0, i.maxRemise)]),
    );
    const weightOf = (i: { base: number; maxRemise: number }) =>
      repartition === 'EGALE' ? 1 : Math.max(0, i.base);

    let restant = montantGlobal;
    for (let passe = 0; passe <= items.length && restant > 0.005; passe += 1) {
      const actifs = items.filter(
        (i) => (restantCap.get(i.factureId) || 0) > 0.005,
      );
      if (!actifs.length) break;
      const poidsTotal = actifs.reduce((s, i) => s + weightOf(i), 0);

      if (poidsTotal <= 0) {
        const part = restant / actifs.length;
        for (const i of actifs) {
          const cap = restantCap.get(i.factureId) || 0;
          const take = Math.min(cap, part, restant);
          result.set(i.factureId, (result.get(i.factureId) || 0) + take);
          restantCap.set(i.factureId, cap - take);
          restant -= take;
        }
      } else {
        let distribue = 0;
        for (const i of actifs) {
          const poids = weightOf(i);
          if (poids <= 0) continue;
          const cap = restantCap.get(i.factureId) || 0;
          const take = Math.min(cap, (restant * poids) / poidsTotal);
          result.set(i.factureId, (result.get(i.factureId) || 0) + take);
          restantCap.set(i.factureId, cap - take);
          distribue += take;
        }
        if (distribue <= 0.005) break;
        restant -= distribue;
      }
    }

    // Arrondi 2 décimales et ajustement du reliquat sur la facture la plus marge.
    const arrondi = new Map<number, number>();
    let cumul = 0;
    for (const it of items) {
      const v = Math.round((result.get(it.factureId) || 0) * 100) / 100;
      arrondi.set(it.factureId, v);
      cumul += v;
    }
    const delta = Math.round((montantGlobal - cumul) * 100) / 100;
    if (delta !== 0) {
      const cible = [...items].sort(
        (a, b) =>
          b.maxRemise -
          (arrondi.get(b.factureId) || 0) -
          (a.maxRemise - (arrondi.get(a.factureId) || 0)),
      )[0];
      if (cible) {
        arrondi.set(
          cible.factureId,
          Math.round(((arrondi.get(cible.factureId) || 0) + delta) * 100) / 100,
        );
      }
    }
    return arrondi;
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

    // ════════════════════════════════════════════════════════════════════
    // ENCAISSEMENT RÉEL : Σ des paiements VALIDÉS de la période.
    // C'est le montant réellement encaissé (patient + caution utilisée +
    // assureur réglé), indépendant du montantPaye stocké sur la facture
    // (qui est clampé à montantNet et peut ignorer un trop-payé).
    // Le CA encaissé affiché dans les rapports doit reposer sur CETTE valeur.
    // ════════════════════════════════════════════════════════════════════
    const encaissementQb = this.paiementRepo
      .createQueryBuilder('p')
      .innerJoin('p.facture', 'f')
      .select('COALESCE(SUM(p.montant), 0)', 'encaissementReel')
      .where('f.userId = :userId', { userId })
      .andWhere('p.statut = :statut', { statut: StatutPaiement.VALIDE });
    if (startDate) {
      encaissementQb.andWhere('p.datePaiement >= :startDate', { startDate });
    }
    if (endDate) {
      encaissementQb.andWhere('p.datePaiement <= :endDate', { endDate });
    }
    const encaissementRaw = await encaissementQb.getRawOne();
    const encaissementReel = Number(encaissementRaw?.encaissementReel || 0);

    // ════════════════════════════════════════════════════════════════════
    // REMISES ACCORDÉES : agrégat du rapport global de comptabilité.
    // On ventile le montant total des remises par auteur (qui a accordé),
    // sur la période (remise.createdAt). C'est la contrepartie « perte de
    // revenu » que la structure doit retrouver dans sa comptabilité.
    // ════════════════════════════════════════════════════════════════════
    const remiseQb = this.remiseRepo
      .createQueryBuilder('remise')
      .innerJoin('remise.facture', 'facture')
      .leftJoin('remise.accordeeParMembership', 'membership')
      .leftJoin('membership.identity', 'identity')
      .where('facture.userId = :userId', { userId });
    if (startDate) {
      remiseQb.andWhere('remise.createdAt >= :startDate', { startDate });
    }
    if (endDate) {
      remiseQb.andWhere('remise.createdAt <= :endDate', { endDate });
    }
    const remisesParAuteurRaw = await remiseQb
      .select('remise.accordeeParMembershipId', 'membershipId')
      .addSelect(`COALESCE(identity.prenom, '')`, 'prenom')
      .addSelect(`COALESCE(identity.nom, '')`, 'nom')
      .addSelect('COUNT(remise.id)', 'nombreRemises')
      .addSelect('COALESCE(SUM(remise.montant), 0)', 'montantTotal')
      .groupBy('remise.accordeeParMembershipId')
      .addGroupBy('identity.prenom')
      .addGroupBy('identity.nom')
      .getRawMany();

    const remisesParAuteur = remisesParAuteurRaw
      .map((r: any) => ({
        membershipId: r.membershipId || null,
        nom: `${r.prenom || ''} ${r.nom || ''}`.trim() || 'Non tracé',
        nombreRemises: Number(r.nombreRemises || 0),
        montantTotal: Number(r.montantTotal || 0),
      }))
      .sort((a, b) => b.montantTotal - a.montantTotal);

    const remisesNombreTotal = remisesParAuteur.reduce(
      (s, r) => s + r.nombreRemises,
      0,
    );
    const remisesMontantTotal = remisesParAuteur.reduce(
      (s, r) => s + r.montantTotal,
      0,
    );

    // ✅ Convertir les montants principaux en toutes devises.
    // IMPORTANT : on passe userId pour que le CurrencyService utilise les
    // TAUX DE LA STRUCTURE (isolation multi-tenant), pas les taux par défaut.
    const montantsMultidevises = {
      totalPaye: await this.currencyService.convertToAll(
        encaissementReel,
        'FC',
        userId,
      ),
      totalRestant: await this.currencyService.convertToAll(
        montantTotalRestant,
        'FC',
        userId,
      ),
      totalNet: await this.currencyService.convertToAll(
        montantTotalNet,
        'FC',
        userId,
      ),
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
        // ✅ Encaissement réel (Σ paiements VALIDÉS de la période)
        encaissementReel,
      },
      // ✅ Remises accordées : traçabilité par auteur pour la comptabilité
      remises: {
        nombreRemises: remisesNombreTotal,
        montantTotalRemises: remisesMontantTotal,
        montantMoyenRemise:
          remisesNombreTotal > 0
            ? remisesMontantTotal / remisesNombreTotal
            : 0,
        parAuteur: remisesParAuteur,
      },
      montantsMultidevises, // ✅ NOUVEAU : Montants dans toutes les devises (taux de la structure)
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
        soldeAvant: 0,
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
      .leftJoinAndSelect('mouvements.facture', 'mouvementFacture')
      .leftJoinAndSelect('mouvements.effectueParMembership', 'effectueParMembership')
      .leftJoinAndSelect('effectueParMembership.identity', 'effectueParIdentity')
      .leftJoinAndSelect('caution.encaisseParMembership', 'encaissePar')
      .leftJoinAndSelect('caution.rembourseParMembership', 'remboursePar')
      .leftJoinAndSelect('encaissePar.identity', 'encaisseParIdentity')
      .leftJoinAndSelect('remboursePar.identity', 'rembourseParIdentity')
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

      const soldeAvant = Number(caution.soldeDisponible || 0);
      caution.montantUtilise = Number(caution.montantUtilise) + dto.montant;
      caution.calculerSolde();

      const mouvement = manager.create(MouvementCaution, {
        cautionId: id,
        type: TypeMouvementCaution.DEDUCTION_ACTE,
        montant: dto.montant,
        soldeAvant,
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

      const soldeAvant = Number(caution.soldeDisponible || 0);
      caution.montantRembourse = Number(caution.montantRembourse) + dto.montant;
      caution.dateRemboursement = new Date();
      caution.rembourseParMembershipId = membershipId;
      caution.calculerSolde();

      const mouvement = manager.create(MouvementCaution, {
        cautionId: id,
        type: TypeMouvementCaution.REMBOURSEMENT,
        montant: dto.montant,
        soldeAvant,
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
  
  /**
   * Enregistre un paiement (règlement) d'un assureur vers l'hôpital.
   *
   * ✅ Transactionnel + idempotent.
   * ✅ Ne peut PAS dépasser la CRÉANCE de l'assurance (facture.montantAssurance),
   *    jamais la part patient.
   * ✅ Chaque règlement crée un Paiement ModePaiement.ASSURANCE (encaissement réel
   *    → chiffre d'affaires), met à jour les factures (statut, montantPaye,
   *    montantRestant) et le grand livre de l'assurance.
   */
  async enregistrerPaiementAssurance(
    assuranceId: number,
    montant: number,
    datePaiement: string,
    userId: number,
    membershipId: string,
    reference?: string,
    notes?: string,
  ): Promise<{ assurance: Assurance; montantRestant: number; affecte: number }> {
    if (montant <= 0) throw new BadRequestException('Le montant doit etre positif');

    return await this.dataSource.transaction(async (manager) => {
      const assurance = await manager.findOne(Assurance, { where: { id: assuranceId, userId } });
      if (!assurance) throw new NotFoundException('Assurance non trouvee');

      const factures = await manager.find(Facture, {
        where: { assuranceId, userId } as any,
        relations: ['paiements', 'assurance'],
        order: { dateFacture: 'ASC' },
      });

      let resteAaffecter = montant;
      let affecte = 0;

      for (const facture of factures) {
        if (resteAaffecter <= 0) break;

        // CRÉANCE restante de l'assurance sur CETTE facture :
        //   = montantAssurance − paiements ASSURANCE déjà reçus
        //   (jamais la part patient)
        const dejaPayeAssureur = (facture.paiements || [])
          .filter((p) => p.statut === StatutPaiement.VALIDE && p.modePaiement === ModePaiement.ASSURANCE)
          .reduce((s, p) => s + Number(p.montant || 0), 0);
        const taux = Number(facture.assurance?.tauxPriseEnCharge || assurance.tauxPriseEnCharge || 0);
        const creanceFacture = Number(facture.montantAssurance || 0) > 0
          ? Number(facture.montantAssurance)
          : Math.round((Number(facture.montantNet || 0) * taux) / 100);
        const creanceRestante = Math.max(0, creanceFacture - dejaPayeAssureur);
        if (creanceRestante <= 0) continue;

        const montantPourCetteFacture = Math.min(resteAaffecter, creanceRestante);
        if (montantPourCetteFacture <= 0) continue;

        await manager.save(manager.create(Paiement, {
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
        }));

        // Recalculer la facture (montantPaye, montantRestant, statut)
        facture.paiements = await manager.find(Paiement, {
          where: { factureId: facture.id, statut: StatutPaiement.VALIDE } as any,
        });
        facture.calculerMontants();
        if (facture.montantRestant <= 0) facture.statut = StatutFacture.PAYEE;
        else if (facture.montantPaye > 0) facture.statut = StatutFacture.PARTIELLE;
        await manager.save(facture);

        resteAaffecter -= montantPourCetteFacture;
        affecte += montantPourCetteFacture;

        // Débloquer les modules connectés (pharmacie, examens)
        try {
          this.eventEmitter.emit(PAIEMENT_ENREGISTRE, {
            factureId: facture.id,
            userId,
            montantPaye: montantPourCetteFacture,
            montantRestantApres: Math.max(0, facture.montantRestant),
            statutFacture: facture.statut,
            lignesFactureIds: [],
          });
        } catch (eventErr: any) {
          this.logger.error('Erreur emission evenement paiement assurance: ' + eventErr.message);
        }
      }

      // Grand livre de l'assurance recalculé depuis les faits
      await this.recalculerAssuranceLedger(manager, assuranceId, userId);
      const miseAJour = await manager.findOne(Assurance, { where: { id: assuranceId, userId } });

      await this.invalidateFacturationCache(userId);

      this.logger.log(
        `Règlement assurance #${assuranceId}: ${affecte} FC affectés sur ${montant} FC reçus (créance restante ${miseAJour?.montantRestantDu || 0})`,
      );

      return {
        assurance: miseAJour as Assurance,
        montantRestant: Number(miseAJour?.montantRestantDu || 0),
        affecte,
      };
    });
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
