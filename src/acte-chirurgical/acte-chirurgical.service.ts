import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Logger,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, MoreThanOrEqual } from 'typeorm';
import { SubscriptionLimitsService } from '../subscription/subscription-limits.service';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { StatutActe } from './acte-chirurgical.entity';
import { CreateActeChirurgicalDto } from './dto/create-acte-chirurgical.dto';
import { UpdateActeChirurgicalDto } from './dto/update-acte-chirurgical.dto';
import { CatalogueActeService } from './catalogue-acte.service';
import { CategorieActe } from './catalogue-acte.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { User } from '../user/user.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { FacturationService } from '../facturation/facturation.service';
import {
  PAIEMENT_ENREGISTRE,
  PaiementEnregistreEvent,
} from '../facturation/events/finances.events';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class ActeChirurgicalService {
  private readonly logger = new Logger(ActeChirurgicalService.name);

  constructor(
    @InjectRepository(ActeChirurgical)
    private readonly acteRepo: Repository<ActeChirurgical>,

    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,

    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,

    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,

    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly subscriptionLimitsService: SubscriptionLimitsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly catalogueActeService: CatalogueActeService,
    // ✅ Vérification du paiement avant réalisation (injection optionnelle pour éviter
    // un échec au bootstrap si FacturationModule n'est pas disponible)
    @Inject(forwardRef(() => FacturationService))
    private readonly facturationService?: FacturationService,
  ) {}

  private formatStaffName(membership: StaffMembership): string {
    if (!membership) return 'Staff inconnu';
    return (
      membership.identity?.email || `Membership #${membership.id ?? 'unknown'}`
    );
  }

  /**
   * ✅ Invalide le cache des actes quand un paiement est enregistré sur une
   * facture liée à un acte chirurgical. Sans cela, l'UI continuerait d'afficher
   * l'ancien statut (non payé) et bloquerait la réalisation pendant la durée
   * du TTL (60s liste / 300s détail).
   */
  @OnEvent(PAIEMENT_ENREGISTRE)
  async handlePaiementEnregistre(event: PaiementEnregistreEvent): Promise<void> {
    try {
      if (!event?.userId) return;
      // Bumper la version du cache des actes pour cette structure → régénération
      // au prochain findAll/findOne avec le statut de facturation à jour.
      await this.bumpUserCacheVersion(event.userId);
      this.logger.log(
        `✅ Cache des actes invalidé après paiement (userId=${event.userId}, factureId=${event.factureId}, statut=${event.statutFacture})`,
      );
    } catch (err: any) {
      this.logger.warn(
        `Erreur invalidation cache actes après paiement: ${err.message}`,
      );
    }
  }

  /**
   * Vérifie qu'un membership appartient bien à la structure.
   */
  private async ensureMembershipInStructure(
    membershipId: string,
    structureId: string,
  ): Promise<StaffMembership> {
    const membership = await this.membershipRepo.findOne({
      where: { id: membershipId, structureId },
      relations: ['identity', 'roles'],
    });

    if (!membership) {
      throw new NotFoundException('Membership introuvable ou hors structure');
    }

    return membership;
  }

  async create(
    createDto: CreateActeChirurgicalDto,
    membership: StaffMembership,
    userId: number,
  ) {
    const structureId = membership.structureId;

    if (!structureId) {
      throw new BadRequestException('Structure inconnue');
    }

    // ✅ VÉRIFICATION LIMITE ABONNEMENT: Actes chirurgicaux ce mois
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const user = await this.userRepository.findOne({
      where: { publicId: structureId },
    });

    if (!user) {
      throw new NotFoundException('Structure non trouvée');
    }

    const monthlySurgeryCount = await this.acteRepo.count({
      where: {
        user: { id: user.id },
        createdAt: MoreThanOrEqual(startOfMonth),
      },
    });
    await this.subscriptionLimitsService.checkSurgeryLimit(
      user.id,
      monthlySurgeryCount,
    );
    this.logger.log(
      `✅ Limite abonnement vérifiée: ${monthlySurgeryCount} actes chirurgicaux ce mois`,
    );

    const patient = await this.patientRepo.findOne({
      where: { id: createDto.patientId, user: { id: user.id } },
    });

    if (!patient) {
      throw new NotFoundException('Patient non trouvé ou accès non autorisé');
    }

    const whereCondition: any = { patient: { id: patient.id } };
    if (createDto.consultationId) {
      whereCondition.id = createDto.consultationId;
    }

    // NOTE: validations regarding assistant/anesthesiste lists moved AFTER consultation lookup

    const uniqueAssistantMembershipIds = Array.from(
      new Set(createDto.assistantMembershipIds),
    );
    const uniqueAnesthesisteMembershipIds = Array.from(
      new Set(createDto.anesthesisteMembershipIds),
    );

    const consultation = await this.consultationRepo.findOne({
      where: whereCondition,
    });

    if (!consultation) {
      throw new NotFoundException('Consultation liée non trouvée');
    }

    // Le chirurgien est le membership connecté
    const chirurgienMembership = membership;

    // Exclure le chirurgien des listes d'assistants/anesthésistes s'il y figure
    const filteredAnesthesisteMembershipIds =
      uniqueAnesthesisteMembershipIds.filter(
        (id) => id !== chirurgienMembership.id,
      );
    const filteredAssistantMembershipIds = uniqueAssistantMembershipIds.filter(
      (id) => id !== chirurgienMembership.id,
    );

    if (filteredAnesthesisteMembershipIds.includes(chirurgienMembership.id)) {
      throw new BadRequestException(
        'Le chirurgien ne peut pas être anesthésiste',
      );
    }

    if (filteredAssistantMembershipIds.includes(chirurgienMembership.id)) {
      throw new BadRequestException('Le chirurgien ne peut pas être assistant');
    }

    const anesthesistes = await this.membershipRepo.find({
      where: {
        id: In(filteredAnesthesisteMembershipIds),
        structureId: structureId,
      },
      relations: ['identity', 'roles'],
    });

    if (anesthesistes.length !== filteredAnesthesisteMembershipIds.length) {
      throw new NotFoundException(
        'Certains anesthésistes sont introuvables dans la structure',
      );
    }

    if (
      uniqueAssistantMembershipIds.some((id) =>
        uniqueAnesthesisteMembershipIds.includes(id),
      )
    ) {
      throw new BadRequestException(
        'Un anesthésiste ne peut pas être assistant',
      );
    }

    const assistants = await this.membershipRepo.find({
      where: {
        id: In(filteredAssistantMembershipIds),
        structureId: structureId,
      },
      relations: ['identity', 'roles'],
    });

    if (assistants.length !== filteredAssistantMembershipIds.length) {
      throw new NotFoundException(
        'Certains assistants sont introuvables dans la structure',
      );
    }

    const acte = new ActeChirurgical();
    acte.patient = patient;
    acte.consultation = consultation;
    acte.medecinMembership = chirurgienMembership;
    acte.medecinMembershipId = chirurgienMembership.id;
    acte.user = user;
    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Enregistrer le créateur
    acte.createdByMembershipId = membership.id;
    acte.dateOperation = new Date(createDto.dateOperation);
    acte.constats = createDto.constats ?? '';
    acte.typeIntervention = createDto.typeIntervention ?? '';
    acte.deroulement = createDto.deroulement ?? '';
    acte.indication = createDto.indication ?? '';
    acte.diagnosticPreOp = createDto.diagnosticPreOp ?? '';
    acte.actesPoses = createDto.actesPoses ?? '';
    acte.surveillancePostOp = createDto.surveillancePostOp ?? '';
    acte.chirurgienPrincipal = this.formatStaffName(chirurgienMembership);
    acte.chirurgienMembership = chirurgienMembership;
    acte.chirurgienMembershipId = chirurgienMembership.id;
    acte.anesthesisteMembershipIds = anesthesistes.map((a) => a.id);
    acte.anesthesistes = anesthesistes.map((a) => this.formatStaffName(a));
    acte.assistantMembershipIds = assistants.map((a) => a.id);
    acte.assistants = assistants.map((a) => this.formatStaffName(a));

    acte.typeAnesthesie = createDto.typeAnesthesie;
    acte.scoreAsa = createDto.scoreAsa;

    // ============ NOUVEAU : CYCLE & CATALOGUE ============
    acte.codeActe = createDto.codeActe;
    acte.nomActe = createDto.nomActe;
    acte.categorie = createDto.categorie ?? CategorieActe.CHIRURGIE;
    acte.statut = createDto.statut ?? StatutActe.PROGRAMME;
    acte.salleBloc = createDto.salleBloc;
    acte.preparation = createDto.preparation;

    // ============ OBSTÉTRIQUE / NÉONATOLOGIE ============
    acte.apgar1 = createDto.apgar1;
    acte.apgar5 = createDto.apgar5;
    acte.apgar10 = createDto.apgar10;
    acte.modeAccouchement = createDto.modeAccouchement;
    acte.delivrance = createDto.delivrance;
    acte.poidsNaissance = createDto.poidsNaissance;
    acte.tailleNaissance = createDto.tailleNaissance;
    acte.perimetreCranien = createDto.perimetreCranien;
    acte.sexeNouveauNe = createDto.sexeNouveauNe;
    acte.lieuNaissance = createDto.lieuNaissance;
    acte.heureNaissance = createDto.heureNaissance
      ? new Date(createDto.heureNaissance)
      : undefined;
    acte.accoucheur = createDto.accoucheur;
    acte.actesPosesSalle = createDto.actesPosesSalle;
    acte.suitesPostOp = createDto.suitesPostOp;

    if (createDto.heureDebut) {
      acte.heureDebut = new Date(createDto.heureDebut);
    }

    if (createDto.heureFin) {
      acte.heureFin = new Date(createDto.heureFin);
    }

    if (createDto.dureeMinutes !== undefined) {
      acte.dureeMinutes = createDto.dureeMinutes;
    } else if (acte.heureDebut && acte.heureFin) {
      const delta = Math.floor(
        (acte.heureFin.getTime() - acte.heureDebut.getTime()) / 60000,
      );
      acte.dureeMinutes =
        Number.isFinite(delta) && delta >= 0 ? delta : undefined;
    }

    acte.diagnosticPostOp = createDto.diagnosticPostOp;

    acte.type = 'PROTOCOLE_OPERATOIRE';
    acte.description = '';
    acte.remarques = createDto.remarques ?? acte.remarques;

    const saved = await this.acteRepo.save(acte);

    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.ACTE_CHIRURGICAL,
      resourceId: saved.id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      httpMethod: 'POST',
      endpoint: '/api/acte-chirurgical',
      newValues: saved,
      metadata: {
        message: 'Protocole opératoire créé',
      },
    });

    await this.bumpUserCacheVersion(userId);

    // Evenement de facturation
    try {
      const codeActe =
        (saved as any).codeActe || saved.typeIntervention || '';
      // ✅ Résolution du prix depuis le catalogue (source unique du tarif)
      let prixCatalogue: number | undefined;
      let catalogue = await this.catalogueActeService.resoudreActe(
        codeActe,
        userId,
      );
      if (!catalogue && (saved as any).categorie) {
        catalogue = await this.catalogueActeService.resoudreParCategorie(
          (saved as any).categorie,
          userId,
        );
      }
      prixCatalogue = catalogue ? Number(catalogue.prix) || 0 : undefined;

      this.eventEmitter.emit('acte-chirurgical.facturable', {
        acteId: saved.id,
        patientId: (saved as any).patient?.id || (saved as any).patientId,
        codeIntervention: codeActe,
        prixCatalogue,
        categorie: (saved as any).categorie,
        statut: (saved as any).statut,
        userId,
        membershipId: membership.id,
        consultationId: (saved as any).consultation?.id || (saved as any).consultationId,
      });
      this.logger.log(
        `Evenement facturation emis pour acte #${saved.id} (code=${codeActe}, prix=${prixCatalogue ?? 'non trouvé'})`,
      );
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation: ${eventErr.message}`);
    }

    return saved;
  }

  /**
   * ✅ OPTIMISÉ: Lister les actes chirurgicaux avec pagination cursor-based
   * - Pagination cursor-based (plus efficace)
   * - Cache Redis (TTL: 60s)
   * - QueryBuilder optimisé
   */
  async findAll(
    userContext: { user: { id: number } },
    patientId?: number,
    startDate?: string,
    endDate?: string,
    page?: number,
    limit: number = 50,
    cursor?: string,
  ) {
    const structureId = userContext?.user?.id;

    if (!structureId) {
      throw new BadRequestException('Structure inconnue');
    }

    // ✅ Cache key versionnée (invalidation fiable)
    const cacheVersion = await this.getUserCacheVersion(structureId);
    const cacheKey = `actes:v${cacheVersion}:${structureId}:${cursor || page || 'first'}:${limit}:${patientId || ''}:${startDate || ''}:${endDate || ''}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      // ✅ S'assurer que les données en cache sont enrichies du statut de
      // facturation (anciens caches sans ce champ → régénérer).
      const premierActe = cached?.data?.[0];
      if (premierActe && premierActe.statutFacturation !== undefined) {
        this.logger.debug(`Cache HIT for actes list: ${cacheKey}`);
        return cached;
      }
      this.logger.debug(
        `Cache HIT obsolète (sans statutFacturation) — régénération: ${cacheKey}`,
      );
    }

    // ✅ OPTIMISATION SQL: QueryBuilder optimisé avec leftJoinAndSelect
    const query = this.acteRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.patient', 'patient')
      .leftJoinAndSelect('a.consultation', 'consultation')
      .leftJoinAndSelect('a.user', 'user')
      .where('a.userId = :userId', { userId: structureId });

    if (patientId) {
      query.andWhere('a.patientId = :patientId', { patientId });
    }

    if (startDate) {
      query.andWhere('a.dateOperation >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('a.dateOperation <= :endDate', { endDate });
    }

    // ✅ PAGINATION CURSOR-BASED (plus efficace que skip/take)
    if (cursor || !page) {
      const result = await this.cursorPaginationService.paginate(
        query,
        cursor,
        Math.min(limit, 100),
        'id',
        'DESC',
      );

      const response = {
        ...result,
        data: result.data,
      };

      // ✅ Enrichir les actes avec le statut de facturation (batch, anti N+1)
      await this.enrichirStatutsFacturation(response.data, structureId);

      // ✅ Mettre en cache (TTL: 60s)
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
      return response;
    } else {
      // Fallback pagination offset pour compatibilité
      const [results, total] = await query
        .orderBy('a.dateOperation', 'DESC')
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

      const response = {
        data: results,
        total,
        currentPage: page,
        totalPages: Math.ceil(total / limit),
      };

      // ✅ Enrichir les actes avec le statut de facturation (batch, anti N+1)
      await this.enrichirStatutsFacturation(response.data, structureId);

      // ✅ Mettre en cache (TTL: 60s)
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
      return response;
    }
  }

  /**
   * Enrichit une liste d'actes avec leur statut de facturation (batch).
   */
  private async enrichirStatutsFacturation(
    actes: ActeChirurgical[],
    userId: number,
  ): Promise<void> {
    if (!actes || !actes.length || !this.facturationService) {
      return;
    }
    try {
      const ids = actes.map((a) => a.id);
      const statuts = await this.facturationService.getStatutsFacturationActes(
        ids,
        userId,
      );
      for (const acte of actes) {
        (acte as any).statutFacturation =
          statuts[acte.id] ?? {
            factureId: null,
            paye: false,
            statut: 'EN_ATTENTE',
          };
      }
    } catch (err: any) {
      this.logger.warn(
        `Impossible d'enrichir les statuts de facturation: ${err.message}`,
      );
    }
  }

  /**
   * ✅ OPTIMISÉ: Récupérer un acte chirurgical par ID
   * - QueryBuilder optimisé avec leftJoinAndSelect
   * - Cache Redis (TTL: 300s)
   * - Isolation tenant stricte
   */
  async findOne(id: number, userContext: { user: { id: number } }) {
    const structureId = userContext?.user?.id;

    if (!structureId) {
      throw new BadRequestException('Structure inconnue');
    }

    // ✅ Cache key versionnée (invalidation fiable)
    const cacheVersion = await this.getUserCacheVersion(structureId);
    const cacheKey = `acte:v${cacheVersion}:${id}:${structureId}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      // ✅ S'assurer que les données en cache sont enrichies du statut de
      // facturation (anciens caches sans ce champ → régénérer).
      if (cached.statutFacturation !== undefined) {
        this.logger.debug(`Cache HIT for acte: ${cacheKey}`);
        return cached;
      }
      this.logger.debug(
        `Cache HIT obsolète (sans statutFacturation) — régénération: ${cacheKey}`,
      );
    }

    // ✅ OPTIMISATION SQL: QueryBuilder optimisé
    const acte = await this.acteRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.patient', 'patient')
      .leftJoinAndSelect('patient.user', 'patientUser')
      .leftJoinAndSelect('a.consultation', 'consultation')
      .leftJoinAndSelect('a.user', 'user')
      .where('a.id = :id', { id })
      .andWhere('a.userId = :userId', { userId: structureId })
      .getOne();

    if (!acte) {
      throw new NotFoundException(
        'Acte chirurgical introuvable ou accès refusé',
      );
    }

    // ✅ Enrichir avec le statut de facturation (facture + paiement)
    // pour permettre à l'UI d'afficher clairement si l'acte est réalisable.
    try {
      const statutFacturation = await this.getStatutFacturationActe(
        acte,
        structureId,
      );
      (acte as any).statutFacturation = statutFacturation;
    } catch (err: any) {
      (acte as any).statutFacturation = {
        factureId: null,
        paye: false,
        statut: 'EN_ATTENTE',
      };
    }

    // ✅ Mettre en cache (TTL: 300s = 5 minutes)
    await this.cacheManager.set(cacheKey, acte, 300 * 1000);

    return acte;
  }

  /**
   * Retourne l'état de facturation d'un acte (facture liée + statut de paiement).
   * Sans FacturationService, renvoie un état neutre (EN_ATTENTE).
   */
  private async getStatutFacturationActe(
    acte: ActeChirurgical,
    userId: number,
  ): Promise<{
    factureId: number | null;
    paye: boolean;
    statut: 'PAYEE' | 'PARTIELLE' | 'NON_PAYEE' | 'EN_ATTENTE';
  }> {
    if (!this.facturationService) {
      return { factureId: null, paye: false, statut: 'EN_ATTENTE' };
    }
    try {
      const resultat = await this.facturationService.getStatutFacturationActe(
        acte.id,
        userId,
      );
      return {
        factureId: resultat.facture ? resultat.facture.id : null,
        paye: resultat.paye,
        statut: resultat.statut,
      };
    } catch (err: any) {
      this.logger.warn(
        `Impossible de vérifier la facturation de l'acte #${acte.id}: ${err.message}`,
      );
      return { factureId: null, paye: false, statut: 'EN_ATTENTE' };
    }
  }

  /**
   * Vérifie que l'acte peut progresser vers une étape de RÉALISATION
   * (préparation, intervention, post-opératoire).
   *
   * ⚠️ RÈGLE : la facturation de l'acte doit être réglée avant de pouvoir
   * réaliser l'acte. Cette vérification est côté BACKEND (non contournable
   * en appelant directement l'API).
   *
   * Les étapes de programmation restent autorisées tant que la facture
   * n'existe pas encore (EN_ATTENTE) — la facture est générée à la programmation.
   */
  private async verifierPaiementPourRealisation(
    acte: ActeChirurgical,
    userId: number,
    nouveauStatut?: StatutActe,
  ): Promise<void> {
    // Les statuts de programmation / finalisation ne nécessitent PAS de paiement.
    const statutsRealisation: StatutActe[] = [
      StatutActe.PREPARATION,
      StatutActe.REALISE,
      StatutActe.TERMINE,
    ];

    // Seulement si le changement de statut (ou le statut actuel) concerne la réalisation
    const viseRealisation =
      nouveauStatut !== undefined &&
      statutsRealisation.includes(nouveauStatut as StatutActe);
    const dejaEnRealisation = statutsRealisation.includes(
      acte.statut as StatutActe,
    );

    if (!viseRealisation && !dejaEnRealisation) {
      return;
    }

    if (!this.facturationService) {
      // Mode dégradé : on autorise (la facturation n'est pas disponible)
      this.logger.warn(
        `⚠️ FacturationService indisponible — vérification de paiement ignorée pour l'acte #${acte.id}`,
      );
      return;
    }

    const etat = await this.getStatutFacturationActe(acte, userId);

    if (etat.statut === 'EN_ATTENTE' && !viseRealisation) {
      return;
    }

    if (!etat.paye) {
      const message =
        etat.statut === 'PARTIELLE'
          ? 'Facturation partiellement réglée — le paiement complet de l\'acte est requis avant de poursuivre.'
          : 'Facturation non réglée — le paiement de l\'acte est requis avant de poursuivre.';
      throw new ForbiddenException(message);
    }
  }

  async update(
    id: number,
    dto: UpdateActeChirurgicalDto,
    membership: StaffMembership,
    userId: number,
  ) {
    const acte = await this.findOne(id, { user: { id: userId } });

    // structureId (UUID publicId) pour les requêtes StaffMembership
    const updateStructureId = membership.structureId;

    const updatePayload: Partial<ActeChirurgical> = {};

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier que seul le créateur peut modifier
    const isCreator =
      acte.createdByMembershipId === membership.id ||
      acte.medecinMembershipId === membership.id;
    const isAdmin = membership.hasAdminRoles();
    if (!isCreator && !isAdmin) {
      throw new ForbiddenException(
        'Seul le membership ayant créé le protocole peut le modifier.',
      );
    }

    // ✅ VÉRIFICATION PAIEMENT : bloquer le passage vers la RÉALISATION
    // (préparation / intervention / post-op) si la facturation n'est pas réglée.
    // Côté BACKEND — non contournable par un appel API direct.
    if (dto.statut !== undefined) {
      await this.verifierPaiementPourRealisation(acte, userId, dto.statut);
    }

    if (dto.patientId && dto.patientId !== acte.patient?.id) {
      throw new BadRequestException(
        'Le patient associé à ce protocole ne peut pas être modifié.',
      );
    }

    if (dto.patientId !== undefined && dto.patientId !== acte.patient.id) {
      if (!isAdmin) {
        throw new ForbiddenException(
          'Modification du patient réservée à l’administrateur local.',
        );
      }

      const newPatient = await this.patientRepo.findOne({
        where: { id: dto.patientId, user: { id: userId } },
      });

      if (!newPatient) {
        throw new NotFoundException(
          'Nouveau patient introuvable dans la structure',
        );
      }

      updatePayload.patient = newPatient;

      if (dto.consultationId === undefined) {
        // set undefined instead of null to match entity typings
        updatePayload.consultation = undefined as any;
      }
    }

    if (dto.consultationId !== undefined) {
      if (!dto.consultationId) {
        // set undefined instead of null to match entity typings
        updatePayload.consultation = undefined as any;
      } else {
        const consultation = await this.consultationRepo.findOne({
          where: {
            id: dto.consultationId,
            patient: { id: (updatePayload.patient ?? acte.patient).id },
          },
        });

        if (!consultation) {
          throw new NotFoundException(
            'Consultation liée introuvable pour ce patient',
          );
        }

        updatePayload.consultation = consultation;
      }
    }

    if (dto.dateOperation) {
      updatePayload.dateOperation = new Date(dto.dateOperation) as any;
    }

    if (dto.indication !== undefined) {
      updatePayload.indication =
        dto.indication === '' ? acte.indication : dto.indication;
    }
    if (dto.diagnosticPreOp !== undefined) {
      updatePayload.diagnosticPreOp =
        dto.diagnosticPreOp === '' ? acte.diagnosticPreOp : dto.diagnosticPreOp;
    }
    if (dto.typeIntervention !== undefined) {
      updatePayload.typeIntervention =
        dto.typeIntervention === ''
          ? acte.typeIntervention
          : dto.typeIntervention;
    }
    if (dto.deroulement !== undefined) {
      updatePayload.deroulement = dto.deroulement;
    }
    if (dto.constats !== undefined) {
      updatePayload.constats = dto.constats;
    }
    if (dto.actesPoses !== undefined) {
      updatePayload.actesPoses = dto.actesPoses;
    }
    if (dto.surveillancePostOp !== undefined) {
      updatePayload.surveillancePostOp = dto.surveillancePostOp;
    }
    if (dto.remarques !== undefined) {
      updatePayload.remarques = dto.remarques;
    }

    if (dto.anesthesisteMembershipIds !== undefined) {
      if (dto.anesthesisteMembershipIds.length === 0) {
        throw new BadRequestException('Au moins un anesthésiste est requis');
      }

      const uniqueAnesthesisteMembershipIds = Array.from(
        new Set(dto.anesthesisteMembershipIds),
      );

      if (
        uniqueAnesthesisteMembershipIds.includes(
          acte.chirurgienMembershipId ?? '',
        )
      ) {
        throw new BadRequestException(
          'Le chirurgien ne peut pas être anesthésiste',
        );
      }

      const anesthesistes = await this.membershipRepo.find({
        where: {
          id: In(uniqueAnesthesisteMembershipIds),
          structureId: updateStructureId,
        },
        relations: ['identity', 'roles'],
      });

      if (anesthesistes.length !== uniqueAnesthesisteMembershipIds.length) {
        throw new NotFoundException(
          'Certains anesthésistes sont introuvables dans la structure',
        );
      }

      updatePayload.anesthesisteMembershipIds = anesthesistes.map((a) => a.id);
      updatePayload.anesthesistes = anesthesistes.map((a) =>
        this.formatStaffName(a),
      );
    }

    if (dto.assistantMembershipIds !== undefined) {
      if (dto.assistantMembershipIds.length === 0) {
        throw new BadRequestException(
          "L'équipe chirurgicale doit comporter au moins un assistant",
        );
      }

      const uniqueAssistantMembershipIds = Array.from(
        new Set(dto.assistantMembershipIds),
      );

      if (
        uniqueAssistantMembershipIds.includes(acte.chirurgienMembershipId ?? '')
      ) {
        throw new BadRequestException(
          'Le chirurgien ne peut pas être assistant',
        );
      }

      const anesthesisteRefs =
        dto.anesthesisteMembershipIds ?? acte.anesthesisteMembershipIds ?? [];
      if (
        anesthesisteRefs.some((id: string) =>
          uniqueAssistantMembershipIds.includes(id),
        )
      ) {
        throw new BadRequestException(
          'Un anesthésiste ne peut pas être assistant',
        );
      }

      const assistants = await this.membershipRepo.find({
        where: {
          id: In(uniqueAssistantMembershipIds),
          structureId: updateStructureId,
        },
        relations: ['identity', 'roles'],
      });

      if (assistants.length !== uniqueAssistantMembershipIds.length) {
        throw new NotFoundException(
          'Certains assistants sont introuvables dans la structure',
        );
      }

      updatePayload.assistantMembershipIds = assistants.map((a) => a.id);
      updatePayload.assistants = assistants.map((a) => this.formatStaffName(a));
    }

    if (dto.typeAnesthesie !== undefined) {
      updatePayload.typeAnesthesie =
        dto.typeAnesthesie === '' ? acte.typeAnesthesie : dto.typeAnesthesie;
    }

    if (dto.scoreAsa !== undefined) {
      updatePayload.scoreAsa =
        dto.scoreAsa === '' ? acte.scoreAsa : dto.scoreAsa;
    }

    if (dto.heureDebut !== undefined) {
      updatePayload.heureDebut = dto.heureDebut
        ? new Date(dto.heureDebut)
        : undefined;
    }

    if (dto.heureFin !== undefined) {
      updatePayload.heureFin = dto.heureFin
        ? new Date(dto.heureFin)
        : undefined;
    }

    if (dto.dureeMinutes !== undefined) {
      updatePayload.dureeMinutes = dto.dureeMinutes;
    } else if (
      (dto.heureDebut !== undefined || dto.heureFin !== undefined) &&
      (updatePayload.heureDebut ?? acte.heureDebut) &&
      (updatePayload.heureFin ?? acte.heureFin)
    ) {
      const debut = (updatePayload.heureDebut ?? acte.heureDebut) as Date;
      const fin = (updatePayload.heureFin ?? acte.heureFin) as Date;
      const delta = Math.floor((fin.getTime() - debut.getTime()) / 60000);
      updatePayload.dureeMinutes =
        Number.isFinite(delta) && delta >= 0 ? delta : acte.dureeMinutes;
    }

    if (dto.diagnosticPostOp !== undefined) {
      updatePayload.diagnosticPostOp =
        dto.diagnosticPostOp === ''
          ? acte.diagnosticPostOp
          : dto.diagnosticPostOp;
    }

    if (dto.remarques !== undefined) {
      updatePayload.remarques =
        dto.remarques === '' ? acte.remarques : dto.remarques;
    }

    // ============ NOUVEAU : CYCLE & CATALOGUE ============
    if (dto.categorie !== undefined) {
      updatePayload.categorie = dto.categorie;
    }
    if (dto.statut !== undefined) {
      updatePayload.statut = dto.statut;
    }
    if (dto.codeActe !== undefined) {
      updatePayload.codeActe = dto.codeActe === '' ? acte.codeActe : dto.codeActe;
    }
    if (dto.nomActe !== undefined) {
      updatePayload.nomActe = dto.nomActe === '' ? acte.nomActe : dto.nomActe;
    }
    if (dto.salleBloc !== undefined) {
      updatePayload.salleBloc = dto.salleBloc === '' ? acte.salleBloc : dto.salleBloc;
    }
    if (dto.preparation !== undefined) {
      updatePayload.preparation =
        dto.preparation === '' ? acte.preparation : dto.preparation;
    }

    // ============ OBSTÉTRIQUE / NÉONATOLOGIE ============
    if (dto.apgar1 !== undefined) updatePayload.apgar1 = dto.apgar1;
    if (dto.apgar5 !== undefined) updatePayload.apgar5 = dto.apgar5;
    if (dto.apgar10 !== undefined) updatePayload.apgar10 = dto.apgar10;
    if (dto.modeAccouchement !== undefined) {
      updatePayload.modeAccouchement =
        dto.modeAccouchement === ''
          ? acte.modeAccouchement
          : dto.modeAccouchement;
    }
    if (dto.delivrance !== undefined) {
      updatePayload.delivrance =
        dto.delivrance === '' ? acte.delivrance : dto.delivrance;
    }
    if (dto.poidsNaissance !== undefined)
      updatePayload.poidsNaissance = dto.poidsNaissance;
    if (dto.tailleNaissance !== undefined)
      updatePayload.tailleNaissance = dto.tailleNaissance;
    if (dto.perimetreCranien !== undefined)
      updatePayload.perimetreCranien = dto.perimetreCranien;
    if (dto.sexeNouveauNe !== undefined) {
      updatePayload.sexeNouveauNe =
        dto.sexeNouveauNe === '' ? acte.sexeNouveauNe : dto.sexeNouveauNe;
    }
    if (dto.lieuNaissance !== undefined) {
      updatePayload.lieuNaissance =
        dto.lieuNaissance === '' ? acte.lieuNaissance : dto.lieuNaissance;
    }
    if (dto.heureNaissance !== undefined) {
      updatePayload.heureNaissance = dto.heureNaissance
        ? new Date(dto.heureNaissance)
        : undefined;
    }
    if (dto.accoucheur !== undefined) {
      updatePayload.accoucheur =
        dto.accoucheur === '' ? acte.accoucheur : dto.accoucheur;
    }
    if (dto.actesPosesSalle !== undefined) {
      updatePayload.actesPosesSalle =
        dto.actesPosesSalle === '' ? acte.actesPosesSalle : dto.actesPosesSalle;
    }
    if (dto.suitesPostOp !== undefined) {
      updatePayload.suitesPostOp =
        dto.suitesPostOp === '' ? acte.suitesPostOp : dto.suitesPostOp;
    }

    const previous = JSON.parse(JSON.stringify(acte));

    Object.assign(acte, updatePayload);
    const saved = await this.acteRepo.save(acte);

    // ✅ Invalider cache après modification (version bump)
    await this.bumpUserCacheVersion(userId);

    await this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.ACTE_CHIRURGICAL,
      resourceId: saved.id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      httpMethod: 'PATCH',
      endpoint: `/api/acte-chirurgical/${id}`,
      oldValues: previous,
      newValues: saved,
      metadata: {
        message: 'Protocole opératoire modifié',
      },
    });

    return saved;
  }

  async remove(id: number, membership: StaffMembership, userId: number) {
    // ✅ Utiliser les nouveaux rôles
    if (!membership.hasAdminRoles()) {
      throw new ForbiddenException(
        'Seul un administrateur peut supprimer un protocole opératoire.',
      );
    }

    const acte = await this.findOne(id, { user: { id: userId } });
    const snapshot = JSON.parse(JSON.stringify(acte));

    await this.acteRepo.remove(acte);

    // ✅ Invalider cache après suppression (version bump)
    await this.bumpUserCacheVersion(userId);

    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.ACTE_CHIRURGICAL,
      resourceId: id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      httpMethod: 'DELETE',
      endpoint: `/api/acte-chirurgical/${id}`,
      oldValues: snapshot,
      metadata: {
        message: 'Protocole opératoire supprimé',
      },
    });

    return { message: 'Protocole opératoire supprimé.' };
  }

  async validate(id: number, userContext: { user: { id: number } }) {
    const acte = await this.findOne(id, userContext);
    const structureId = userContext?.user?.id || acte.user?.id;

    // ✅ CRITIQUE: Vérifier que le dossier appartient au même tenant via le patient
    let dossier = await this.dossierRepo.findOne({
      where: {
        patient: {
          id: acte.patient.id,
          user: { id: structureId }, // ✅ Isolation tenant stricte
        },
      },
      relations: ['user', 'patient'],
    });

    const resumeValue =
      `${acte.indication ?? ''} - ${acte.typeIntervention ?? ''}`.trim() || '-';

    if (!dossier) {
      dossier = this.dossierRepo.create({
        patient: { id: acte.patient.id } as any,
        user: { id: acte.user?.id } as any,
        source: 'chirurgie',
        resume: resumeValue,
        priseEnCharge: acte.surveillancePostOp,
        ordonnance: [],
        diagnosticsConfirmes: acte.constats ? [acte.constats] : [],
        examensSignificatifs: acte.actesPoses ? [acte.actesPoses] : [],
      });
    } else {
      dossier.source = 'chirurgie';
      dossier.resume = resumeValue;
      dossier.priseEnCharge = acte.surveillancePostOp;
      dossier.ordonnance = [];

      if (!dossier.diagnosticsConfirmes) {
        dossier.diagnosticsConfirmes = [];
      }
      if (acte.constats) {
        dossier.diagnosticsConfirmes.push(acte.constats);
      }

      if (!dossier.examensSignificatifs) {
        dossier.examensSignificatifs = [];
      }
      if (acte.actesPoses) {
        dossier.examensSignificatifs.push(acte.actesPoses);
      }
    }

    await this.dossierRepo.save(dossier);

    return { message: 'Acte validé et injecté dans le dossier médical.' };
  }

  async validerActe(id: number, membership: StaffMembership, userId: number) {
    const acte = await this.acteRepo.findOne({
      where: { id, user: { id: userId } },
      relations: ['patient', 'medecinMembership'],
    });

    if (!acte) throw new NotFoundException('Acte non trouvé');

    // ✅ VÉRIFICATION PAIEMENT : la validation finale de l'acte (injection dans
    // le dossier médical) n'est possible que si la facturation est réglée.
    await this.verifierPaiementPourRealisation(acte, userId, StatutActe.TERMINE);

    acte.valide = true;
    acte.injecteDansDossier = true;
    acte.validatedByMembership = membership;
    acte.validatedByMembershipId = membership.id;
    acte.validatedAt = new Date();

    const dateStr = acte.dateOperation
      ? acte.dateOperation.toLocaleDateString()
      : 'date inconnue';
    const chirurgien =
      acte.chirurgienPrincipal ??
      (acte.medecinMembership
        ? this.formatStaffName(acte.medecinMembership)
        : 'Chirurgien inconnu');

    const dossier = this.dossierRepo.create({
      patient: { id: acte.patient.id } as Patient,
      typeSource: 'ActeChirurgical',
      source: `Acte du ${dateStr} - ${chirurgien}`,
      resume: acte.constats ?? '',
      priseEnCharge: acte.surveillancePostOp,
      ordonnance: [],
    });

    await this.dossierRepo.save(dossier);
    const savedActe = await this.acteRepo.save(acte);
    await this.bumpUserCacheVersion(userId);
    return savedActe;
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const versionKey = `actes:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const versionKey = `actes:cache-version:${userId}`;
    const current = await this.getUserCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
