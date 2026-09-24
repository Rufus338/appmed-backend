import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Inject,
  Logger,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  Examen,
  ExamenStatus,
  ExamenPriorite,
  ExamenType,
  ResultatStructure,
  InterpretationIA,
  FichierResultat,
} from './examens.entity';
import { Consultation } from '../consultation/consultation.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ExamensIntegrationService } from './examens-integration.service';
import { CreateExamenDto } from './dto/create-examen.dto';
import { UpdateExamenDto } from './dto/update-examen.dto';
import { ValiderExamenDto } from './dto/valider-examen.dto';
import { GetExamensDto } from './dto/get-examens.dto';
import { ExamensResponseDto } from './dto/examen-response.dto';
import { plainToInstance } from 'class-transformer';
import { Response } from 'express';
import PDFDocument from 'pdfkit';
import { parse as json2csv } from 'json2csv';
import * as ExcelJS from 'exceljs';
import * as fs from 'fs';
import * as path from 'path';
import { UpdateExamenResultatsDto } from './dto/update-examen-resultats.dto';
import { normalizeExamResultats } from './utils/normalize-resultats';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OnEvent } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { CursorPaginationResult } from '../common/pagination/cursor-pagination.dto';
import { NotificationService } from '../notification/notification.service';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';
import {
  applyDepartmentScopeToQuery,
  assertDepartmentAccess,
  getDepartmentScopeCacheKey,
} from '../staff/utils/department-access.util';
import { CloudflareR2Service } from '../cloudflare-r2/cloudflare-r2.service';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement, StatutPaiement } from '../facturation/paiement.entity';
import { PAIEMENT_ENREGISTRE } from '../facturation/events/finances.events';
import { CatalogueExamen } from './catalogue-examen.entity';
import { Patient } from '../patient/patient.entity';
import {
  getExamenReferential as buildExamenReferential,
  isExamenNatureAllowedForType,
} from './constants/examen-constants';

@Injectable()
export class ExamenService {
  private readonly uploadDir = 'uploads/examens';
  private readonly logger = new Logger(ExamenService.name);

  constructor(
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(HospitalizationFollowUp)
    private readonly followUpRepo: Repository<HospitalizationFollowUp>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(LigneFacture)
    private readonly ligneFactureRepo: Repository<LigneFacture>,
    @InjectRepository(Paiement)
    private readonly paiementRepo: Repository<Paiement>,
    @InjectRepository(CatalogueExamen)
    private readonly catalogueExamenRepo: Repository<CatalogueExamen>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    private readonly examensIntegrationService: ExamensIntegrationService,
    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly dashboardCacheService: DashboardCacheService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
    private readonly r2Service?: CloudflareR2Service,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {
    // Créer le dossier d'upload s'il n'existe pas
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  getExamenReferential() {
    return buildExamenReferential();
  }

  private assertTypeNatureCompatibility(
    type: ExamenType,
    nature: Examen['nature'],
  ) {
    if (!isExamenNatureAllowedForType(type, nature as any)) {
      throw new BadRequestException(
        `La nature d'examen ${String(nature)} n'est pas compatible avec le type ${type}.`,
      );
    }
  }

  /**
   * Résoudre le code et le prix d'un examen depuis le catalogue.
   * Cherche d'abord par code exact, puis par type+nature, puis par nature seule.
   * Retourne null si aucun catalogue ne correspond.
   */
  private async resolveCatalogueInfo(
    userId: number,
    type: string,
    nature: string,
    code?: string,
  ): Promise<{ code: string; prix: number; nom: string; disponible: boolean } | null> {
    // 1. Recherche par code exact si fourni
    if (code) {
      const byCode = await this.catalogueExamenRepo.findOne({
        where: [{ code, userId }, { code, userId: undefined as any }],
      });
      if (byCode) {
        return { code: byCode.code, prix: Number(byCode.prix), nom: byCode.nom, disponible: byCode.disponible };
      }
    }

    // 2. Recherche par type + nature
    const byTypeNature = await this.catalogueExamenRepo.findOne({
      where: [
        { type, nature, userId },
        { type, nature, userId: undefined as any },
      ],
    });
    if (byTypeNature) {
      return { code: byTypeNature.code, prix: Number(byTypeNature.prix), nom: byTypeNature.nom, disponible: byTypeNature.disponible };
    }

    // 3. Fallback : recherche par nature seule
    const byNature = await this.catalogueExamenRepo.findOne({
      where: [{ nature, userId }, { nature, userId: undefined as any }],
    });
    if (byNature) {
      return { code: byNature.code, prix: Number(byNature.prix), nom: byNature.nom, disponible: byNature.disponible };
    }

    this.logger.warn(`Aucun catalogue trouvé pour type=${type} nature=${nature}`);
    return null;
  }

  /**
   * Créer un examen lié à un suivi d'hospitalisation
   */
  async createForFollowUp(
    dto: CreateExamenDto,
    followUpId: number,
    membership: StaffMembership,
    userId: number,
  ) {
    if (!followUpId) {
      throw new BadRequestException('followUpId est requis');
    }

    this.assertTypeNatureCompatibility(dto.type, dto.nature);

    // ✅ SÉCURITÉ: Vérifier que le suivi appartient au tenant
    const followUp = await this.followUpRepo.findOne({
      where: {
        id: followUpId,
        hospitalization: {
          patient: {
            user: { id: userId }, // ✅ Isolation tenant stricte
          },
        },
      },
      relations: [
        'hospitalization',
        'hospitalization.patient',
        'hospitalization.patient.user', // ✅ Pour vérification tenant
        'hospitalization.department',
        'staffMembership',
        'staffMembership.structure',
      ],
    });

    if (!followUp) {
      throw new NotFoundException(
        "Suivi d'hospitalisation non trouvé ou accès refusé",
      );
    }

    // ✅ Règle métier: on ne peut plus ajouter d'examen si l'hospitalisation est terminée
    if (
      followUp.hospitalization?.status === 'DISCHARGED' ||
      followUp.hospitalization?.status === 'TRANSFERRED'
    ) {
      throw new ForbiddenException(
        "Impossible d'ajouter un examen : l'hospitalisation est terminée (sortie/transfert).",
      );
    }

    assertDepartmentAccess(
      membership,
      followUp.hospitalization?.department?.id,
      `le suivi d'hospitalisation ${followUpId}`,
    );

    const followUpPatientId = followUp.hospitalization?.patient?.id;
    if (!followUpPatientId) {
      throw new BadRequestException(
        "Le suivi d'hospitalisation sélectionné n'est associé à aucun patient.",
      );
    }

    if (dto.patientId && dto.patientId !== followUpPatientId) {
      throw new BadRequestException(
        "Le patient sélectionné ne correspond pas au suivi d'hospitalisation choisi.",
      );
    }

    // ✅ SÉCURITÉ: Vérification supplémentaire (le membership doit appartenir au même tenant)
    if (
      followUp.staffMembershipId &&
      followUp.staffMembership?.structureId !== membership.structureId
    ) {
      throw new ForbiddenException(
        "Accès refusé : le membership du suivi n'appartient pas à votre structure",
      );
    }

    // ✅ Vérifier le prescripteur si fourni
    let prescripteurMembership: StaffMembership | null = null;
    if (dto.prescripteurMembershipId) {
      prescripteurMembership = await this.membershipRepo.findOne({
        where: {
          id: dto.prescripteurMembershipId,
          structureId: membership.structureId,
        },
        relations: ['roles'],
      });
      if (!prescripteurMembership) {
        throw new NotFoundException(
          `Prescripteur membership avec l'ID ${dto.prescripteurMembershipId} non trouvé`,
        );
      }
    } else {
      // Utiliser le membership connecté par défaut
      prescripteurMembership = membership;
    }

    const examenData: any = {
      hospitalizationFollowUp: followUp,
      hospitalizationFollowUpId: followUpId,
      hospitalization: followUp.hospitalization,
      hospitalisationId: followUp.hospitalization?.id,
      patientId: followUp.hospitalization?.patient?.id,
      userId: userId, // ✅ SÉCURITÉ: Isolation tenant
      prescripteurMembership: { id: prescripteurMembership.id },
      prescripteurMembershipId: prescripteurMembership.id,
      createdByMembershipId: membership.id, // ✅ SÉCURITÉ: Ownership
      type: dto.type,
      nature: dto.nature,
      description: dto.description,
      status: dto.status || ExamenStatus.DEMANDE,
      priorite: dto.priorite || ExamenPriorite.NORMALE,
      datePrescription: new Date(),
      datePrevue: dto.datePrevue,
      instructions: dto.instructions,
      prix: dto.prix,
      code: dto.code,
    };

    // Ajouter les données de résultats si disponibles
    if (dto.resultats) {
      examenData.resultats = dto.resultats;
    }
    if (dto.resultatsStructures) {
      examenData.resultatsStructures = dto.resultatsStructures;
    }
    if (dto.fichiersResultats) {
      examenData.fichiersResultats = dto.fichiersResultats;
    }
    if (dto.interpretationIA) {
      examenData.interpretationIA = dto.interpretationIA;
    }
    if (dto.notesInfirmieres) {
      examenData.notesInfirmieres = dto.notesInfirmieres;
    }

    const examen = this.examenRepo.create(examenData);
    const saved = await this.examenRepo.save(examen);
    const savedExamen = Array.isArray(saved) ? saved[0] : saved;

    if (!savedExamen) {
      throw new Error("Erreur lors de la sauvegarde de l'examen");
    }

    // Recharger avec les relations pour enrichir avec les infos patient
    const reloaded = await this.examenRepo.findOne({
      where: { id: savedExamen.id },
      relations: [
        'hospitalizationFollowUp',
        'hospitalizationFollowUp.hospitalization',
        'hospitalizationFollowUp.hospitalization.patient',
        'hospitalization',
        'hospitalization.patient',
      ],
    });

    const result = reloaded ? this.attachPatientInfo(reloaded) : savedExamen;

    // Audit log pour la création via follow-up
    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.EXAMEN,
      resourceId: savedExamen.id,
      membershipId: membership.id,
      userId: userId,
      endpoint: `/api/examens/follow-up/${followUpId}`,
      httpMethod: 'POST',
      newValues: {
        id: savedExamen.id,
        type: dto.type,
        nature: dto.nature,
        hospitalizationFollowUpId: followUpId,
        patientId: followUp.hospitalization?.patient?.id,
      },
      metadata: {
        message: "Examen créé pour suivi d'hospitalisation",
      },
    });

    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    // ✅ Émettre l'événement de facturation (comme pour le flux consultation)
    try {
      // Résoudre le prix depuis le catalogue + disponibilité
      let prix = dto.prix;
      let code = dto.code;
      const catalogue = await this.resolveCatalogueInfo(userId, dto.type, dto.nature, dto.code);
      if (catalogue) { code = code || catalogue.code; prix = prix || catalogue.prix; }

      // ✅ Un examen hors catalogue ou indisponible ne génère aucune facturation
      if (!catalogue) {
        this.logger.warn(`Examen hors catalogue (type=${dto.type}, nature=${dto.nature}) — facturation non générée`);
      } else if (catalogue.disponible === false) {
        this.logger.warn(`Examen ${catalogue.code} indisponible au catalogue — facturation non générée`);
      } else {
        this.eventEmitter?.emit('examen.facturable', {
          examenId: savedExamen.id,
          patientId: followUp.hospitalization?.patient?.id,
          codeExamen: code || dto.nature,
          typeExamen: dto.type === 'IMAGERIE' ? 'IMAGERIE' : 'LABO',
          userId,
          membershipId: membership.id,
          consultationId: undefined,
          hospitalizationId: followUp.hospitalization?.id,
          prixUnitaire: prix,
          quantite: 1,
        });
      }
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation examen follow-up: ${eventErr.message}`);
    }

    return result;
  }

  /**
   * Créer un examen
   */
  async create(
    dto: CreateExamenDto,
    membership: StaffMembership,
    userId: number,
  ) {
    // ✅ Support hospitalizationFollowUpId → résoudre depuis le suivi
    if (dto.hospitalizationFollowUpId && !dto.consultationId && !dto.patientId && !dto.nomClient) {
      const followUp = await this.followUpRepo.findOne({
        where: { id: dto.hospitalizationFollowUpId, hospitalization: { patient: { user: { id: userId } } } },
        relations: ['hospitalization', 'hospitalization.patient', 'hospitalization.department', 'staffMembership'],
      });
      if (!followUp) throw new NotFoundException('Suivi d\'hospitalisation non trouvé ou accès refusé');
      assertDepartmentAccess(membership, followUp.hospitalization?.department?.id, `le suivi d'hospitalisation ${dto.hospitalizationFollowUpId}`);
      if (!followUp.hospitalization?.patient?.id) throw new BadRequestException('Le suivi sélectionné n\'est associé à aucun patient.');
    }

    // ✅ Accepter patientId OU nomClient (client externe)
    if (!dto.consultationId && !dto.patientId && !dto.nomClient) {
      throw new BadRequestException(
        'consultationId, patientId ou nomClient est requis',
      );
    }

    // ✅ Client externe : ne pas exiger de consultation
    if (dto.nomClient && dto.consultationId) {
      throw new BadRequestException(
        "Un client externe ne peut pas être lié à une consultation interne.",
      );
    }

    this.assertTypeNatureCompatibility(dto.type, dto.nature);

    // ✅ SÉCURITÉ: Vérifier que la consultation appartient au tenant
    let consultation: Consultation | null = null;
    let patientId: number;

    if (dto.consultationId) {
    consultation = await this.consultationRepo.findOne({
      where: {
        id: dto.consultationId,
        user: { id: userId }, // ✅ Isolation tenant stricte
      },
      relations: ['patient', 'patient.user', 'medecin', 'user', 'department'],
    });
    if (!consultation)
      throw new NotFoundException('Consultation non trouvée ou accès refusé');

    assertDepartmentAccess(
      membership,
      consultation.departmentId,
      `la consultation ${dto.consultationId}`,
    );

    const consultationPatientId = consultation?.patient?.id;
    if (!consultationPatientId) {
      throw new BadRequestException(
        'La consultation sélectionnée n’est associée à aucun patient.',
      );
    }
    patientId = consultationPatientId;

    if (dto.patientId && dto.patientId !== consultationPatientId) {
      throw new BadRequestException(
        'Le patient sélectionné ne correspond pas à la consultation choisie.',
      );
    }

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier que seul le créateur de la consultation peut ajouter des examens
    if (
      consultation!.createdByMembershipId &&
      consultation!.createdByMembershipId !== membership.id
    ) {
      // Permettre aussi au medecin prescripteur de la consultation
      const isMedecinPrescripteur = consultation!.medecin?.id === membership.id;
      if (!isMedecinPrescripteur) {
        throw new ForbiddenException(
          'Seul le membership ayant cree cette consultation peut y ajouter des examens.',
        );
      }
    }
    } else if (dto.nomClient) {
      // Client externe : auto-créer un patient minimal pour la facturation
      const existant = await this.patientRepo.findOne({
        where: { firstName: dto.nomClient, lastName: 'Externe', user: { id: userId } },
      });
      if (existant) {
        patientId = existant.id;
      } else {
        const nouveau = this.patientRepo.create({
          firstName: dto.nomClient,
          lastName: 'Externe',
          phone: dto.telephoneClient || undefined,
          dateOfBirth: new Date('1970-01-01'),
          user: { id: userId },
        });
        const saved = await this.patientRepo.save(nouveau);
        patientId = saved.id;
        this.logger.log(`Patient externe auto-créé #${patientId} : ${dto.nomClient}`);
      }
    } else {
      // Flux libre : prescription directe pour un patient
      patientId = dto.patientId!;
    }

    // ✅ Vérifier le prescripteur si fourni
    let prescripteurMembership: StaffMembership | null = null;
    if (dto.prescripteurMembershipId) {
      prescripteurMembership = await this.membershipRepo.findOne({
        where: {
          id: dto.prescripteurMembershipId,
          structureId: membership.structureId,
        },
        relations: ['roles'],
      });
      if (!prescripteurMembership) {
        throw new NotFoundException(
          `Prescripteur membership avec l'ID ${dto.prescripteurMembershipId} non trouvé`,
        );
      }
    } else {
      // Utiliser le membership connecté par défaut
      prescripteurMembership = membership;
    }

    const examenData: any = {
      consultation: consultation ?? undefined,
      consultationId: consultation?.id ?? null,
      hospitalizationFollowUp: dto.hospitalizationFollowUpId ? ({ id: dto.hospitalizationFollowUpId } as any) : undefined,
      hospitalizationFollowUpId: dto.hospitalizationFollowUpId ?? null,
      hospitalization: dto.hospitalisationId ? ({ id: dto.hospitalisationId } as any) : undefined,
      hospitalisationId: dto.hospitalisationId ?? null,
      patientId: patientId,
      userId: userId, // ✅ SÉCURITÉ: Isolation tenant
      prescripteurMembership: { id: prescripteurMembership.id },
      prescripteurMembershipId: prescripteurMembership.id,
      createdByMembershipId: membership.id, // ✅ SÉCURITÉ: Ownership
      type: dto.type,
      nature: dto.nature,
      description: dto.description,
      status: dto.status || ExamenStatus.DEMANDE,
      priorite: dto.priorite || ExamenPriorite.NORMALE,
      datePrescription: new Date(),
      datePrevue: dto.datePrevue,
      instructions: dto.instructions,
      prix: dto.prix,
      code: dto.code,
      nomClient: dto.nomClient,
      telephoneClient: dto.telephoneClient,
      estPrescriptionExterne: dto.estPrescriptionExterne ?? false,
      sourceExterne: dto.sourceExterne,
    };

    // Ajouter les données de résultats si disponibles
    if (dto.resultats) {
      examenData.resultats = dto.resultats;
    }
    if (dto.resultatsStructures) {
      examenData.resultatsStructures = dto.resultatsStructures;
    }
    if (dto.fichiersResultats) {
      examenData.fichiersResultats = dto.fichiersResultats;
    }
    if (dto.interpretationIA) {
      examenData.interpretationIA = dto.interpretationIA;
    }
    if (dto.notesInfirmieres) {
      examenData.notesInfirmieres = dto.notesInfirmieres;
    }

    const examen = this.examenRepo.create(examenData);
    const saved = await this.examenRepo.save(examen);
    const savedExamen = Array.isArray(saved) ? saved[0] : saved;

    if (!savedExamen) {
      throw new Error("Erreur lors de la sauvegarde de l'examen");
    }

    // Résoudre le prix depuis le catalogue des examens (+ disponibilité)
    let resolvedPrix: number | undefined = dto.prix;
    let resolvedCode: string | undefined = dto.code;
    const catalogue = await this.resolveCatalogueInfo(
      userId,
      dto.type,
      dto.nature,
      dto.code,
    );
    if (catalogue) {
      resolvedCode = resolvedCode || catalogue.code;
      resolvedPrix = resolvedPrix || catalogue.prix;
      // Mettre à jour l'entité avec les infos résolues
      if (!savedExamen.code || !savedExamen.prix) {
        savedExamen.code = resolvedCode;
        savedExamen.prix = resolvedPrix;
        await this.examenRepo.save(savedExamen);
      }
    }

    // Emission evenement de facturation (patient interne ou externe)
    // ✅ Un examen hors catalogue ou indisponible ne génère aucune facturation
    try {
      if (!catalogue) {
        this.logger.warn(`Examen hors catalogue (type=${dto.type}, nature=${dto.nature}) — facturation non générée`);
      } else if (catalogue.disponible === false) {
        this.logger.warn(`Examen ${catalogue.code} indisponible au catalogue — facturation non générée`);
      } else {
        this.eventEmitter?.emit('examen.facturable', {
          examenId: savedExamen.id,
          patientId: patientId, // ✅ auto-créé pour client externe
          codeExamen: resolvedCode || savedExamen.code || dto.nature,
          typeExamen: dto.type === 'IMAGERIE' ? 'IMAGERIE' : 'LABO',
          userId,
          membershipId: membership.id,
          consultationId: dto.consultationId,
          hospitalizationId: (dto as any).hospitalisationId,
          hospitalizationFollowUpId: dto.hospitalizationFollowUpId,
          prixUnitaire: resolvedPrix,
          quantite: 1,
        });
      }
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation examen: ${eventErr.message}`);
    }

    if (dto.interpretationIA) {
      await this.examensIntegrationService.createDossierFromExamen(
        savedExamen,
        userId,
      );
    }

    // Recharger avec les relations pour enrichir avec les infos patient
    const reloaded = await this.examenRepo.findOne({
      where: { id: savedExamen.id },
      relations: [
        'consultation',
        'consultation.patient',
        'hospitalization',
        'hospitalization.patient',
        'hospitalizationFollowUp',
        'hospitalizationFollowUp.hospitalization',
        'hospitalizationFollowUp.hospitalization.patient',
      ],
    });

    const enriched = reloaded ? this.attachPatientInfo(reloaded) : savedExamen;

    // Audit log pour la création
    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.EXAMEN,
      resourceId: savedExamen.id,
      membershipId: membership.id,
      userId: userId,
      endpoint: '/api/examens',
      httpMethod: 'POST',
      newValues: {
        id: savedExamen.id,
        type: dto.type,
        nature: dto.nature,
        consultationId: dto.consultationId,
        patientId: patientId,
      },
      metadata: {
        message: 'Examen créé',
      },
    });

    // ✅ Notification: Examen demandé
    const notificationService = this.notificationService;
    if (notificationService) {
      try {
        const patientName = consultation?.patient
          ? `${consultation.patient.firstName} ${consultation.patient.lastName}`
          : `Patient #${patientId}`;

        const priority =
          dto.priorite === ExamenPriorite.URGENTE
            ? NotificationPriority.URGENT
            : NotificationPriority.MEDIUM;

        const notificationType =
          dto.priorite === ExamenPriorite.URGENTE
            ? NotificationType.EXAMEN_URGENT
            : NotificationType.EXAMEN_REQUESTED;

        // Notifier le labo (tous les memberships LABO du tenant)
        const laboMemberships = await this.membershipRepo.find({
          where: {
            structureId: membership.structureId,
            status: 'ACTIVE' as any,
          },
          relations: ['roles'],
        });

        const labos = laboMemberships.filter((m: StaffMembership) => {
          return m.roles.some((r: { role: StaffRole }) => r.role === StaffRole.LABORANTIN);
        });

        // ✅ PHASE 6 N+1 FIX: notifications envoyées en parallèle (Promise.all) au lieu de séquentiellement
        await Promise.all(
          labos.map((laboMembership: StaffMembership) =>
            notificationService.createNotification({
              membershipId: laboMembership.id,
              type: notificationType,
              priority,
              title:
                dto.priorite === ExamenPriorite.URGENTE
                  ? '🚨 Examen URGENT demandé'
                  : 'Nouvel examen demandé',
              message: `${dto.type} - ${dto.nature} pour ${patientName}`,
              data: {
                examenId: savedExamen.id,
                patientId: patientId,
                type: dto.type,
                nature: dto.nature,
                priorite: dto.priorite,
              },
              link: `/examens/${savedExamen.id}`,
            }),
          ),
        );
      } catch (notifError) {
        this.logger.error(
          `Erreur notification examen créé: ${notifError instanceof Error ? notifError.message : String(notifError)}`,
        );
      }
    }

    // ✅ Invalider le cache du dashboard après création
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    return plainToInstance(ExamensResponseDto, enriched, {
      excludeExtraneousValues: true,
    });
  }

  /**
   * Uploader un fichier de résultat vers R2
   */
  async uploadFichierResultat(
    examenId: number,
    userId: number,
    file: Express.Multer.File,
    description?: string,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(examenId, userId, membership);

    // Vérifier le type de fichier
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/gif',
    ];
    if (!allowedTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Type de fichier non autorisé. Utilisez PDF ou images.',
      );
    }

    // Vérifier la taille (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      throw new BadRequestException('Fichier trop volumineux. Maximum 10MB.');
    }

    // Uploader vers R2
    if (!this.r2Service) {
      throw new BadRequestException('Service de stockage non disponible');
    }
    const fileUrl = await this.r2Service.uploadFile(file, 'examens');

    // Créer l'objet fichier avec l'URL R2
    const fichierResultat: FichierResultat = {
      nom: file.originalname,
      chemin: fileUrl, // Maintenant c'est une URL complète R2
      type: file.mimetype === 'application/pdf' ? 'PDF' : 'IMAGE',
      taille: file.size,
      dateUpload: new Date(),
      ...(description && { description }),
    };

    // Ajouter le fichier à l'examen
    if (!examen.fichiersResultats) {
      examen.fichiersResultats = [];
    }
    examen.fichiersResultats.push(fichierResultat);

    await this.examenRepo.save(examen);
    await this.bumpUserCacheVersion(userId);

    return {
      message: 'Fichier uploadé avec succès',
      fichier: {
        nom: fichierResultat.nom,
        type: fichierResultat.type,
        taille: fichierResultat.taille,
        dateUpload: fichierResultat.dateUpload,
      },
    };
  }

  /**
   * Télécharger un fichier de résultat
   */
  async downloadFichierResultat(
    examenId: number,
    userId: number,
    fileName: string,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(examenId, userId, membership);

    if (!examen.fichiersResultats) {
      throw new NotFoundException('Aucun fichier associé à cet examen.');
    }

    const fichier = examen.fichiersResultats.find(
      (f: FichierResultat) => f.nom === fileName,
    );
    if (!fichier) {
      throw new NotFoundException('Fichier non trouvé.');
    }

    if (!fs.existsSync(fichier.chemin)) {
      throw new NotFoundException('Fichier introuvable sur le serveur.');
    }

    const fileBuffer = fs.readFileSync(fichier.chemin);
    const stats = fs.statSync(fichier.chemin);

    return {
      buffer: fileBuffer,
      filename: fichier.nom,
      size: stats.size,
      type: fichier.type,
    };
  }

  /**
   * Supprimer un fichier de résultat
   */
  async supprimerFichierResultat(
    examenId: number,
    userId: number,
    fileName: string,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(examenId, userId, membership);

    if (!examen.fichiersResultats) {
      throw new NotFoundException('Aucun fichier associé à cet examen.');
    }

    const fichierIndex = examen.fichiersResultats.findIndex(
      (f: FichierResultat) => f.nom === fileName,
    );
    if (fichierIndex === -1) {
      throw new NotFoundException('Fichier non trouvé.');
    }

    const fichier = examen.fichiersResultats[fichierIndex];
    if (!fichier) {
      throw new NotFoundException('Fichier non trouvé.');
    }

    // Supprimer le fichier de R2
    if (
      fichier.chemin &&
      fichier.chemin.includes('r2.cloudflarestorage.com') &&
      this.r2Service
    ) {
      await this.r2Service.deleteFile(fichier.chemin);
    }

    // Supprimer de la liste
    examen.fichiersResultats.splice(fichierIndex, 1);
    await this.examenRepo.save(examen);
    await this.bumpUserCacheVersion(userId);

    return {
      message: 'Fichier supprimé avec succès',
      fichierSupprime: fichier.nom,
    };
  }

  /**
   * Lister les fichiers d'un examen
   */
  async listerFichiersResultat(
    examenId: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(examenId, userId, membership);

    if (!examen.fichiersResultats) {
      return { fichiers: [] };
    }

    return {
      fichiers: examen.fichiersResultats.map((f: FichierResultat) => ({
        nom: f.nom,
        type: f.type,
        taille: f.taille,
        dateUpload: f.dateUpload,
        description: f.description,
      })),
    };
  }

  /**
   * ✅ OPTIMISÉ: Récupérer un examen par ID
   * - QueryBuilder optimisé avec leftJoinAndSelect
   * - Cache Redis (TTL: 300s)
   * - Isolation tenant stricte
   */
  async getExamenById(
    id: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    // ✅ Cache key versionnée (invalidation fiable)
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `examen:v${cacheVersion}:${id}:${userId}:${getDepartmentScopeCacheKey(membership)}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for examen: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: QueryBuilder optimisé pour éviter N+1
    const queryBuilder = this.examenRepo
      .createQueryBuilder('examen')
      // ✅ Relations réellement consommées uniquement. `consultation.department`,
      // `hospitalization.department`, `hfuHospitalization.department` et
      // `hospitalization.responsibleDoctorMembership` n'étaient jamais lues
      // (le scoping tenant utilise les colonnes `.departmentId`).
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.patient', 'consultationPatient')
      .leftJoinAndSelect('consultationPatient.user', 'consultationPatientUser')
      .leftJoinAndSelect('consultation.medecin', 'medecinMembership')
      .leftJoinAndSelect('consultation.user', 'consultationUser')
      .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'hospPatient')
      .leftJoinAndSelect('hospPatient.user', 'hospPatientUser')
      .leftJoinAndSelect(
        'examen.hospitalizationFollowUp',
        'hospitalizationFollowUp',
      )
      .leftJoinAndSelect(
        'hospitalizationFollowUp.hospitalization',
        'hfuHospitalization',
      )
      .leftJoinAndSelect('hfuHospitalization.patient', 'hfuPatient')
      .leftJoinAndSelect(
        'examen.prescripteurMembership',
        'prescripteurMembership',
      )
      .leftJoinAndSelect(
        'prescripteurMembership.identity',
        'prescripteurIdentity',
      )
      .leftJoinAndSelect(
        'examen.technicienMembership',
        'technicienMembership',
      )
      .leftJoinAndSelect(
        'technicienMembership.identity',
        'technicienIdentity',
      )
      .leftJoinAndSelect('examen.patient', 'patient')
      .leftJoinAndSelect('patient.user', 'patientUser')
      .where('examen.id = :id', { id })
      .andWhere(
        `(
        examen.userId = :userId
        OR consultationPatientUser.id = :userId
        OR consultationUser.id = :userId
        OR hospPatientUser.id = :userId
        OR patientUser.id = :userId
      )`,
        { userId },
      );
    applyDepartmentScopeToQuery(queryBuilder, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
      'hfuHospitalization.departmentId',
    ]);

    const examen = await queryBuilder.getOne();

    if (!examen) {
      throw new NotFoundException('Examen introuvable ou accès refusé');
    }

    const result = this.attachPatientInfo(examen);

    // ✅ Mettre en cache (TTL: 300s = 5 minutes)
    await this.cacheManager.set(cacheKey, result, 300 * 1000);

    return result;
  }

  /**
   * Valider un examen
   */
  async validerExamen(
    id: number,
    membership: StaffMembership,
    userId: number,
    dto: ValiderExamenDto,
  ) {
    const examen = await this.getExamenById(id, userId, membership);
    if (examen.isValidated) {
      return { message: 'Examen déjà validé.' };
    }

    // Sauvegarder les anciennes valeurs pour l'audit
    const oldValues = {
      isValidated: examen.isValidated,
      validatedAt: examen.validatedAt,
      validatedByMembershipId: examen.validatedByMembershipId,
      diagnosticsConfirmes: examen.diagnosticsConfirmes,
      priseEnCharge: examen.priseEnCharge,
    };

    // Mise à jour de l'examen avec les données de validation
    examen.diagnosticsConfirmes = dto.diagnosticsConfirmes ?? [];
    examen.priseEnCharge = dto.priseEnCharge ?? '';
    examen.isValidated = true;
    examen.validatedAt = new Date();
    examen.validatedByMembership = { id: membership.id } as StaffMembership;
    examen.validatedByMembershipId = membership.id;

    await this.examenRepo.save(examen);
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    // Création automatique du dossier médical
    await this.examensIntegrationService.createDossierFromExamen(
      examen,
      userId,
    );

    // Audit log pour la validation
    await this.auditService.logAsync({
      action: AuditAction.VALIDATE,
      resourceType: AuditResourceType.EXAMEN,
      resourceId: examen.id,
      membershipId: undefined,
      userId: userId,
      endpoint: `/api/examens/${id}/valider`,
      httpMethod: 'PUT',
      oldValues,
      newValues: {
        isValidated: examen.isValidated,
        validatedAt: examen.validatedAt,
        validatedByMembershipId: examen.validatedByMembershipId,
        diagnosticsConfirmes: examen.diagnosticsConfirmes,
        priseEnCharge: examen.priseEnCharge,
      },
      metadata: {
        message: 'Examen validé',
      },
    });

    return {
      message: 'Examen validé avec succès et intégré au dossier médical.',
      data: {
        examenId: examen.id,
        dossierCreated: true,
        diagnosticsConfirmes: examen.diagnosticsConfirmes,
      },
    };
  }

  /**
   * Mettre à jour l'interprétation IA
   */
  async updateInterpretation(
    id: number,
    userId: number,
    interpretation: any,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(id, userId, membership);
    examen.interpretationIA = interpretation;
    await this.examenRepo.save(examen);
    await this.bumpUserCacheVersion(userId);
    return { message: 'Interprétation IA mise à jour.' };
  }

  /**
   * Supprimer un examen
   */
  async remove(id: number, membership: StaffMembership, userId: number) {
    // ✅ Utiliser QueryBuilder pour charger l'examen avec createdByStaffId
    const queryBuilder = this.examenRepo
      .createQueryBuilder('examen')
      // ✅ Jointures objet `department` et `examen.user` retirées : alias jamais
      // lus (le scoping utilise les colonnes `.departmentId` / `examen.userId`).
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.user', 'consultationUser')
      .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'hospPatient')
      .leftJoinAndSelect('hospPatient.user', 'hospPatientUser')
      .where('examen.id = :id', { id })
      .andWhere(
        `(
        examen.userId = :userId
        OR consultationUser.id = :userId
        OR hospPatientUser.id = :userId
      )`,
        { userId },
      );
    applyDepartmentScopeToQuery(queryBuilder, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
    ]);

    const examenEntity = await queryBuilder.getOne();

    if (!examenEntity) {
      throw new NotFoundException('Examen introuvable ou accès refusé');
    }

    // ✅ SÉCURITÉ: Seul ADMIN peut supprimer un examen
    if (!membership.hasAdminRoles()) {
      throw new ForbiddenException(
        'Seul un administrateur peut supprimer un examen.',
      );
    }

    const examen = await this.getExamenById(id, userId, membership);

    // Audit log avant suppression
    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.EXAMEN,
      resourceId: id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      endpoint: `/api/examens/${id}`,
      httpMethod: 'DELETE',
      oldValues: {
        id: examen.id,
        type: examen.type,
        nature: examen.nature,
        patientId: examen.patientId,
      },
      metadata: {
        message: 'Examen supprimé',
      },
    });

    // ✅ SYNC FACTURATION : supprimer les LigneFacture non payées liées à cet examen
    try {
      const lignesFacture = await this.ligneFactureRepo.find({
        where: { examenId: id } as any,
        relations: ['facture'],
      });

      // ✅ Batch : un seul SELECT de paiements liés (au lieu d'un findOne/ligne).
      const ligneIds = lignesFacture.map((l) => l.id);
      const paiementsLies = ligneIds.length
        ? await this.paiementRepo.find({
            where: { ligneFactureId: In(ligneIds) } as any,
          })
        : [];
      const paidLigneIds = new Set(
        paiementsLies.map((p) => p.ligneFactureId),
      );

      const lignesPayees = lignesFacture.filter((l) =>
        paidLigneIds.has(l.id),
      );
      const lignesNonPayees = lignesFacture.filter(
        (l) => !paidLigneIds.has(l.id),
      );

      for (const ligne of lignesPayees) {
        this.logger.warn(
          `LigneFacture #${ligne.id} conservée (examen #${id} supprimé mais déjà payé — trace comptable)`,
        );
      }

      if (lignesNonPayees.length > 0) {
        const factureIds = [
          ...new Set(lignesNonPayees.map((l) => l.factureId)),
        ];

        await this.ligneFactureRepo.remove(lignesNonPayees);
        for (const ligne of lignesNonPayees) {
          this.logger.log(
            `LigneFacture #${ligne.id} supprimée (examen #${id} supprimé, non payé)`,
          );
        }

        // ✅ Batch : comptage des lignes restantes par facture en UNE requête
        // (au lieu d'un count par ligne supprimée).
        const restantes = await this.ligneFactureRepo
          .createQueryBuilder('l')
          .select('l.factureId', 'factureId')
          .addSelect('COUNT(*)', 'cnt')
          .where('l.factureId IN (:...factureIds)', { factureIds })
          .groupBy('l.factureId')
          .getRawMany<{ factureId: number | string; cnt: string | number }>();
        const restantesParFacture = new Map<number, number>(
          restantes.map((r) => [Number(r.factureId), Number(r.cnt)]),
        );

        const facturesVides = new Map<number, any>();
        for (const ligne of lignesNonPayees) {
          const facture = ligne.facture as any;
          if (
            facture &&
            (restantesParFacture.get(ligne.factureId) ?? 0) === 0
          ) {
            facturesVides.set(facture.id, facture);
          }
        }
        for (const facture of facturesVides.values()) {
          await this.ligneFactureRepo.manager.remove(facture);
          this.logger.log(
            `Facture #${facture.id} supprimée (plus aucune ligne après suppression examen)`,
          );
        }
      }
    } catch (syncErr: any) {
      this.logger.error(`Erreur sync facturation lors de la suppression examen #${id}: ${syncErr.message}`);
      // Ne pas bloquer la suppression de l'examen pour une erreur de sync
    }

    await this.examenRepo.delete(id);

    // ✅ Invalider cache après suppression
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    return { message: 'Examen supprimé avec succès.' };
  }

  /**
   * Mettre à jour un examen
   */
  async update(
    id: number,
    membership: StaffMembership,
    userId: number,
    dto: UpdateExamenDto,
  ) {
    // ✅ Utiliser QueryBuilder pour charger l'examen avec createdByStaffId
    const queryBuilder = this.examenRepo
      .createQueryBuilder('examen')
      // ✅ Jointures objet `department` et `examen.user` retirées : alias jamais
      // lus (le scoping utilise les colonnes `.departmentId` / `examen.userId`).
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.user', 'consultationUser')
      .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'hospPatient')
      .leftJoinAndSelect('hospPatient.user', 'hospPatientUser')
      .where('examen.id = :id', { id })
      .andWhere(
        `(
        examen.userId = :userId
        OR consultationUser.id = :userId
        OR hospPatientUser.id = :userId
      )`,
        { userId },
      );

    applyDepartmentScopeToQuery(queryBuilder, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
    ]);

    const examenEntity = await queryBuilder.getOne();

    if (!examenEntity) {
      throw new NotFoundException('Examen introuvable ou accès refusé');
    }

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier ownership
    if (
      examenEntity.createdByMembershipId &&
      examenEntity.createdByMembershipId !== membership.id
    ) {
      throw new ForbiddenException(
        'Seul le membership ayant créé cet examen peut le modifier.',
      );
    }

    const examen = await this.getExamenById(id, userId, membership);

    const effectiveType = dto.type ?? examen.type;
    const effectiveNature = dto.nature ?? examen.nature;
    if (dto.type || dto.nature) {
      this.assertTypeNatureCompatibility(effectiveType, effectiveNature);
    }

    if (
      dto.status &&
      [
        ExamenStatus.EN_COURS,
        ExamenStatus.REALISE,
        ExamenStatus.RESULTATS_DISPONIBLES,
        ExamenStatus.TERMINE,
        ExamenStatus.VALIDE,
      ].includes(dto.status)
    ) {
      await this.assertExamPaidForRealization(examen.id, userId);
    }

    // Sauvegarder les anciennes valeurs pour l'audit
    const oldValues = {
      type: examen.type,
      nature: examen.nature,
      description: examen.description,
      resultats: examen.resultats,
      status: examen.status,
      diagnosticsConfirmes: examen.diagnosticsConfirmes,
      priseEnCharge: examen.priseEnCharge,
    };

    // Mise à jour des champs autorisés
    if (dto.type) examen.type = dto.type;
    if (dto.nature) examen.nature = dto.nature;
    if (dto.description) examen.description = dto.description;
    if (dto.resultats) examen.resultats = dto.resultats;
    if (dto.status !== undefined) examen.status = dto.status;
    if (dto.diagnosticsConfirmes) {
      examen.diagnosticsConfirmes = Array.isArray(dto.diagnosticsConfirmes)
        ? dto.diagnosticsConfirmes
        : [dto.diagnosticsConfirmes];
    }
    if (dto.priseEnCharge) examen.priseEnCharge = dto.priseEnCharge;

    await this.examenRepo.save(examen);

    // Recharger avec les relations pour enrichir avec les infos patient
    const reloaded = await this.examenRepo.findOne({
      where: { id },
      relations: [
        'consultation',
        'consultation.patient',
        'hospitalization',
        'hospitalization.patient',
        'hospitalizationFollowUp',
        'hospitalizationFollowUp.hospitalization',
        'hospitalizationFollowUp.hospitalization.patient',
      ],
    });

    // ✅ Invalider cache après modification
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    // Audit log pour la mise à jour
    await this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.EXAMEN,
      resourceId: id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      endpoint: `/api/examens/${id}`,
      httpMethod: 'PATCH',
      oldValues,
      newValues: {
        type: examen.type,
        nature: examen.nature,
        description: examen.description,
        resultats: examen.resultats,
        status: examen.status,
        diagnosticsConfirmes: examen.diagnosticsConfirmes,
        priseEnCharge: examen.priseEnCharge,
      },
      metadata: {
        message: 'Examen mis à jour',
      },
    });

    // Retourner l'examen mis à jour pour que le contrôleur puisse le mapper en DTO
    return reloaded ? this.attachPatientInfo(reloaded) : examen;
  }

  /**
   * ✅ OPTIMISÉ: Rechercher les examens d'un utilisateur
   * Délègue à findAllPaginated pour réutiliser la logique optimisée (cursor-based + cache)
   */
  async findByUser(
    userId: number,
    dto: GetExamensDto,
    membership?: StaffMembership,
  ) {
    // ✅ Réutiliser findAllPaginated qui est déjà optimisé avec cursor-based pagination et cache
    return this.findAllPaginated(userId, dto, membership);
  }

  /**
   * Rechercher les examens d'un patient
   */
  async findByPatient(
    patientId: number,
    userId: number,
    dto: GetExamensDto,
    membership?: StaffMembership,
  ) {
    const {
      page = 1,
      limit = 10,
      search,
      type,
      nature,
      status,
      sort = 'DESC',
    } = dto;
    const qb = this.examenRepo
      .createQueryBuilder('examen')
      // ✅ Jointures `department` retirées (alias non lus ; scoping par colonnes).
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .leftJoinAndSelect('patient.user', 'user')
      .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'hpatient')
      .leftJoinAndSelect('hpatient.user', 'huser')
      // Filtrer STRICTEMENT par patientId (consultation OU hospitalisation)
      .where(
        '((patient.id = :patientId AND user.id = :userId) OR (hpatient.id = :patientId AND huser.id = :userId))',
        { patientId, userId },
      );

    applyDepartmentScopeToQuery(qb, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
    ]);

    if (search) {
      qb.andWhere(
        '(examen.description ILIKE :search OR examen.resultats ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (type) qb.andWhere('examen.type = :type', { type });
    if (nature) qb.andWhere('examen.nature = :nature', { nature });
    if (status) qb.andWhere('examen.status = :status', { status });

    qb.orderBy('examen.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const mapped = items.map((e: any) =>
      normalizeExamResultats(
        this.attachPatientInfo({
          ...e,
          origin: e.consultationId ? 'consultation' : 'hospitalisation',
        }),
      ),
    );
    return {
      items: plainToInstance(ExamensResponseDto, mapped, {
        excludeExtraneousValues: true,
      }),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Récupérer le fichier d'un examen (pour compatibilité)
   */
  async getExamenFile(
    id: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(id, userId, membership);
    if (!examen.fichiersResultats || examen.fichiersResultats.length === 0) {
      throw new NotFoundException('Aucun fichier associé à cet examen.');
    }

    // Retourner le premier fichier pour compatibilité
    const fichier = examen.fichiersResultats[0];
    if (!fichier) {
      throw new NotFoundException('Fichier introuvable.');
    }

    if (!fs.existsSync(fichier.chemin)) {
      throw new NotFoundException('Fichier introuvable sur le serveur.');
    }

    return fs.readFileSync(fichier.chemin);
  }

  /**
   * Exporter les examens
   */
  async exportExamens(
    userId: number,
    dto: GetExamensDto,
    format: 'csv' | 'pdf' | 'xlsx',
    membership?: StaffMembership,
  ) {
    const { page = 1, limit = 1000, search, type, nature, sort = 'DESC' } = dto;
    const qb = this.examenRepo
      .createQueryBuilder('examen')
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .leftJoinAndSelect('patient.user', 'user')
      .leftJoinAndSelect('consultation.medecin', 'medecinMembership')
      .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'hpatient')
      .leftJoinAndSelect('hpatient.user', 'huser')
      .leftJoinAndSelect(
        'examen.prescripteurMembership',
        'prescripteurMembership',
      )
      .leftJoinAndSelect(
        'prescripteurMembership.identity',
        'prescripteurIdentity',
      )
      .leftJoinAndSelect(
        'examen.technicienMembership',
        'technicienMembership',
      )
      .leftJoinAndSelect(
        'technicienMembership.identity',
        'technicienIdentity',
      )
      .where(
        `(
        user.id = :userId
        OR huser.id = :userId
      )`,
        { userId },
      );

    applyDepartmentScopeToQuery(qb, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
    ]);

    if (search) {
      qb.andWhere(
        '(examen.description ILIKE :search OR examen.resultats ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (type) qb.andWhere('examen.type = :type', { type });
    if (nature) qb.andWhere('examen.nature = :nature', { nature });

    qb.orderBy('examen.createdAt', sort)
      .skip((page - 1) * limit)
      .take(limit);

    const examens = await qb.getMany();
    return this.generateExportFile(examens, format);
  }

  /**
   * ✅ Résout le NOM du professionnel ayant réalisé l'examen.
   *
   * Priorité :
   * 1. `technicienMembership` — le médecin/technicien qui a réellement
   *    réalisé l'acte/examen (ex: le biologiste qui a fait le prélèvement).
   * 2. `prescripteurMembership` — le médecin qui a prescrit l'examen.
   *
   * Retourne un nom humain (prenom + postnom + nom), JAMAIS un UUID.
   * Retourne `null` si aucune identité exploitable.
   */
  private getMedecinRealisationNom(examen: Examen): string | null {
    const membership =
      (examen as any).technicienMembership ||
      (examen as any).prescripteurMembership;
    const identity = (membership as any)?.identity;
    if (identity) {
      const nomComplet =
        [identity.prenom, identity.postnom, identity.nom]
          .filter(Boolean)
          .join(' ') || identity.fullName;
      if (nomComplet) return nomComplet;
    }
    return null;
  }

  private async generateExportFile(
    examens: Examen[],
    format: 'csv' | 'pdf' | 'xlsx',
  ): Promise<Buffer> {
    if (format === 'csv') {
      try {
        // Implémentation manuelle du CSV pour plus de stabilité
        const headers = [
          'ID',
          'Patient',
          'Type',
          'Nature',
          'Description',
          'Resultats',
          'Statut',
          'Prescripteur',
          'Origine',
          'Date',
        ];

        const rows = examens.map((e) => {
          const patient = e.consultation?.patient
            ? `${e.consultation.patient.firstName || ''} ${e.consultation.patient.lastName || ''}`.trim()
            : e.hospitalization?.patient
              ? `${e.hospitalization.patient.firstName || ''} ${e.hospitalization.patient.lastName || ''}`.trim()
              : 'N/A';

          return [
            e.id || '',
            this.escapeCsvField(patient),
            this.escapeCsvField(e.type || ''),
            this.escapeCsvField(e.nature || ''),
            this.escapeCsvField((e.description || '').substring(0, 200)),
            this.escapeCsvField((e.resultats || '').substring(0, 200)),
            this.escapeCsvField(e.status || ''),
            this.escapeCsvField(
              this.getMedecinRealisationNom(e) ?? 'N/A',
            ),
            e.consultationId ? 'Consultation' : 'Suivi hosp.',
            e.createdAt ? e.createdAt.toISOString().slice(0, 10) : '',
          ];
        });

        const csvLines = [
          headers.join(','),
          ...rows.map((row) => row.join(',')),
        ];

        const csv = csvLines.join('\n');
        return Buffer.from('\uFEFF' + csv, 'utf-8'); // BOM UTF-8 pour Excel
      } catch (csvError) {
        this.logger.error(
          'CSV generation error:',
          csvError instanceof Error ? csvError.stack : csvError,
        );
        const errorMessage =
          csvError instanceof Error ? csvError.message : 'Erreur inconnue';
        throw new Error(`Erreur lors de la génération du CSV: ${errorMessage}`);
      }
    }

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'MediQora';
      wb.created = new Date();
      const ws = wb.addWorksheet('Examens');

      ws.columns = [
        { header: 'ID', key: 'id', width: 10 },
        { header: 'Patient', key: 'patient', width: 28 },
        { header: 'Type', key: 'type', width: 16 },
        { header: 'Nature', key: 'nature', width: 22 },
        { header: 'Description', key: 'description', width: 32 },
        { header: 'Résultats', key: 'resultats', width: 32 },
        { header: 'Statut', key: 'statut', width: 14 },
        { header: 'Prescripteur', key: 'prescripteur', width: 26 },
        { header: 'Origine', key: 'origine', width: 16 },
        { header: 'Créé le', key: 'createdAt', width: 16 },
      ];
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
      ws.getRow(1).height = 22;
      ws.getRow(1).eachCell((cell: ExcelJS.Cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF0D47A1' },
        };
        cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });

      examens.forEach((e) => {
        const patient = e.consultation?.patient
          ? `${e.consultation.patient.firstName} ${e.consultation.patient.lastName}`
          : e.hospitalization?.patient
            ? `${e.hospitalization.patient.firstName} ${e.hospitalization.patient.lastName}`
            : '';
        const prescripteur = this.getMedecinRealisationNom(e) ?? '';
        ws.addRow({
          id: e.id,
          patient,
          type: e.type,
          nature: e.nature,
          description: e.description || '',
          resultats: e.resultats || '',
          statut: e.status,
          prescripteur,
          origine: e.consultationId ? 'Consultation' : "Suivi d'hosp.",
          createdAt: e.createdAt.toISOString().slice(0, 10),
        });
      });

      ws.eachRow((row: ExcelJS.Row, rowNumber: number) => {
        if (rowNumber > 1 && rowNumber % 2 === 0) {
          row.eachCell((cell: ExcelJS.Cell) => {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF5F5F5' },
            };
          });
        }
      });

      const buf = await wb.xlsx.writeBuffer();
      return Buffer.from(buf);
    }

    const doc = new PDFDocument();
    const chunks: Uint8Array[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.fontSize(18).text('Export Examens', { align: 'center' }).moveDown();

    examens.forEach((e, i) => {
      doc.fontSize(11);
      doc.text(`Examen #${e.id}`);
      doc.text(
        `Patient : ${e.consultation?.patient ? `${e.consultation.patient.firstName} ${e.consultation.patient.lastName}` : e.hospitalization?.patient ? `${e.hospitalization.patient.firstName} ${e.hospitalization.patient.lastName}` : 'N/A'}`,
      );
      doc.text(`Type: ${e.type}`);
      doc.text(`Nature: ${e.nature}`);
      doc.text(`Description: ${e.description || 'N/A'}`);
      doc.text(`Statut: ${e.status}`);
      doc.text(
        `Origine: ${e.consultationId ? 'Consultation' : "Suivi d'hosp."}`,
      );
      doc.text(
        `Prescripteur: ${this.getMedecinRealisationNom(e) ?? 'N/A'}`,
      );
      doc.text(`Résultats: ${e.resultats || 'N/A'}`);
      doc.text(
        `Diagnostics confirmés: ${e.diagnosticsConfirmes?.join(', ') || 'Aucun'}`,
      );
      doc.text(`Validé: ${e.isValidated ? 'Oui' : 'Non'}`);
      doc.text(`Date création: ${e.createdAt.toISOString().slice(0, 10)}`);
      doc.moveDown();
      if (i < examens.length - 1) doc.moveDown();
    });

    doc.end();
    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });
  }

  async exportExamenUnitaire(
    userId: number,
    id: number,
    format: 'csv' | 'pdf' | 'xlsx',
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(id, userId, membership);
    return this.generateExportFile([examen], format);
  }

  async exportExamensParPatient(
    userId: number,
    patientId: number,
    format: 'csv' | 'pdf' | 'xlsx',
    membership?: StaffMembership,
  ) {
    const qb = this.examenRepo
      .createQueryBuilder('examen')
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .leftJoinAndSelect('patient.user', 'user')
      .leftJoinAndSelect('consultation.medecin', 'medecinMembership')
      .leftJoinAndSelect('examen.hospitalization', 'hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'hpatient')
      .leftJoinAndSelect('hpatient.user', 'huser')
      .leftJoinAndSelect(
        'examen.prescripteurMembership',
        'prescripteurMembership',
      )
      .leftJoinAndSelect(
        'prescripteurMembership.identity',
        'prescripteurIdentity',
      )
      .leftJoinAndSelect(
        'examen.technicienMembership',
        'technicienMembership',
      )
      .leftJoinAndSelect(
        'technicienMembership.identity',
        'technicienIdentity',
      )
      .where('(patient.id = :patientId) OR (hpatient.id = :patientId)', {
        patientId,
      })
      .andWhere(
        `(
        user.id = :userId OR huser.id = :userId
      )`,
        { userId },
      )
      .orderBy('examen.createdAt', 'DESC');

    applyDepartmentScopeToQuery(qb, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
    ]);

    const examens = await qb.getMany();
    return this.generateExportFile(examens, format);
  }

  async exportExamensParConsultation(
    userId: number,
    consultationId: number,
    format: 'csv' | 'pdf' | 'xlsx',
    membership?: StaffMembership,
  ) {
    const consultation = await this.consultationRepo.findOne({
      where: { id: consultationId, user: { id: userId } },
      relations: ['department'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation non trouvée ou accès refusé');
    }

    if (membership) {
      assertDepartmentAccess(
        membership,
        consultation.departmentId,
        `la consultation ${consultationId}`,
      );
    }

    const examens = await this.examenRepo.find({
      where: { consultation: { id: consultationId } },
      relations: [
        'consultation',
        'consultation.patient',
        'prescripteurMembership',
        'prescripteurMembership.identity',
        'technicienMembership',
        'technicienMembership.identity',
      ],
      order: { createdAt: 'DESC' },
    });

    return this.generateExportFile(examens, format);
  }

  /**
   * ✅ Lister les examens d'un suivi d'hospitalisation (par followUpId)
   */
  async findByFollowUpId(
    followUpId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<Examen[]> {
    const followUp = await this.followUpRepo.findOne({
      where: {
        id: followUpId,
        hospitalization: { patient: { user: { id: userId } } },
      },
      relations: ['hospitalization', 'hospitalization.department'],
    });

    if (!followUp) {
      throw new NotFoundException(
        "Suivi d'hospitalisation non trouvé ou accès refusé",
      );
    }

    if (membership) {
      assertDepartmentAccess(
        membership,
        followUp.hospitalization?.department?.id,
        `le suivi d'hospitalisation ${followUpId}`,
      );
    }

    const examens = await this.examenRepo.find({
      where: { hospitalizationFollowUpId: followUpId },
      relations: [
        'hospitalization',
        'hospitalization.patient',
        'hospitalizationFollowUp',
        'prescripteurMembership',
      ],
      order: { createdAt: 'DESC' },
    });

    return examens.map((e) => normalizeExamResultats(this.attachPatientInfo(e)));
  }

  async exportExamensParSuivi(
    userId: number,
    followUpId: number,
    format: 'csv' | 'pdf' | 'xlsx',
    membership?: StaffMembership,
  ) {    const followUp = await this.followUpRepo.findOne({
      where: {
        id: followUpId,
        hospitalization: { patient: { user: { id: userId } } },
      },
      relations: ['hospitalization', 'hospitalization.department'],
    });

    if (!followUp) {
      throw new NotFoundException(
        "Suivi d'hospitalisation non trouvé ou accès refusé",
      );
    }

    if (membership) {
      assertDepartmentAccess(
        membership,
        followUp.hospitalization?.department?.id,
        `le suivi d'hospitalisation ${followUpId}`,
      );
    }

    const examens = await this.examenRepo.find({
      where: { hospitalizationFollowUpId: followUpId },
      relations: [
        'hospitalization',
        'hospitalization.patient',
        'prescripteurMembership',
      ],
      order: { createdAt: 'DESC' },
    });

    return this.generateExportFile(examens, format);
  }

  /**
   * ✅ OPTIMISÉ: Récupérer tous les examens avec pagination cursor-based
   * - Pagination cursor-based (plus efficace que skip/take)
   * - Cache Redis (TTL: 60s)
   * - QueryBuilder optimisé avec leftJoinAndSelect
   * - Isolation tenant stricte
   */
  async findAllPaginated(
    userId: number,
    dto: GetExamensDto & { cursor?: string; limit?: number },
    membership?: StaffMembership,
  ) {
    const limit = Math.min(dto.limit || 50, 100);

    // ✅ OPTIMISATION SQL: QueryBuilder avec JOINs minimaux
    // On ne garde que les JOINs strictement nécessaires :
    // - patient (pour le nom affiché dans la liste)
    // - consultation (pour le filtre departmentScope uniquement)
    // - hospitalization (pour le filtre departmentScope uniquement)
    const queryBuilder = this.examenRepo
      .createQueryBuilder('examen')
      .leftJoinAndSelect('examen.patient', 'patient')
      .leftJoin('examen.consultation', 'consultation')
      .leftJoin('examen.hospitalization', 'hospitalization')
      .where('examen.userId = :userId', { userId });

    applyDepartmentScopeToQuery(queryBuilder, membership, [
      'consultation.departmentId',
      'hospitalization.departmentId',
    ]);

    // Filtres
    if (dto.patientId) {
      queryBuilder.andWhere('patient.id = :patientId', { patientId: dto.patientId });
    }

    if (dto.consultationId) {
      queryBuilder.andWhere('consultation.id = :consultationId', {
        consultationId: dto.consultationId,
      });
    }

    if (dto.type) {
      queryBuilder.andWhere('examen.type = :type', { type: dto.type });
    }

    if (dto.status) {
      queryBuilder.andWhere('examen.status = :status', { status: dto.status });
    }

    if (dto.dateDebut) {
      queryBuilder.andWhere('examen.datePrescription >= :dateDebut', {
        dateDebut: dto.dateDebut,
      });
    }

    if (dto.dateFin) {
      queryBuilder.andWhere('examen.datePrescription <= :dateFin', {
        dateFin: dto.dateFin,
      });
    }

    if (dto.search) {
      queryBuilder.andWhere(
        '(examen.description ILIKE :search OR examen.nature ILIKE :search)',
        { search: `%${dto.search}%` },
      );
    }

    // ✅ PAGINATION CURSOR-BASED
    const sort = dto.sort || 'DESC';
    const result = await this.cursorPaginationService.paginate(
      queryBuilder,
      dto.cursor,
      limit,
      'id',
      sort,
    );

    const paymentStatuses = await this.getExamPaymentStatuses(
      userId,
      result.data.map((examen) => examen.id),
    );
    const mappedData = result.data.map((examen: any) => {
      const ps = paymentStatuses.get(examen.id);
      return normalizeExamResultats({
        ...this.attachPatientInfo(examen),
        isPayee: ps?.isPayee ?? false,
        statutPaiement: ps?.statutPaiement ?? 'NON_PAYE',
      });
    });

    const response = {
      ...result,
      data: plainToInstance(ExamensResponseDto, mappedData, {
        excludeExtraneousValues: true,
      }),
    };

    // ✅ Cache désactivé pour garantir isPayee frais après paiement
    return response;
  }

  /**
   * Récupérer tous les examens (pour compatibilité - déprécié, utiliser findAllPaginated)
   */
  async findAll() {
    return this.examenRepo.find({
      relations: ['consultation', 'consultation.patient'],
    });
  }

  /**
   * Statistiques du module Examens : CA, top examens, compteurs par période.
   * Inspiré de FinancesDashboard mais sans marge bénéficiaire.
   */
  async getStats(
    userId: number,
    startDate?: string,
    endDate?: string,
    membership?: StaffMembership,
  ) {
    const debut = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const fin = endDate ? new Date(endDate) : new Date();
    fin.setHours(23, 59, 59, 999);

    // ═══════════════════════════════════════
    // Compteurs d'examens par statut
    // ═══════════════════════════════════════
    const baseQuery = this.examenRepo
      .createQueryBuilder('examen')
      .where('examen.userId = :userId', { userId })
      .andWhere('examen.createdAt BETWEEN :debut AND :fin', { debut, fin });

    const totalExamens = await baseQuery.clone().getCount();
    const realises = await baseQuery.clone().andWhere('examen.status = :status', { status: ExamenStatus.REALISE }).getCount();
    const enAttente = await baseQuery.clone().andWhere('examen.status IN (:...statuses)', { statuses: [ExamenStatus.PRESCRIT, ExamenStatus.DEMANDE] }).getCount();
    const enCours = await baseQuery.clone().andWhere('examen.status = :status', { status: ExamenStatus.EN_COURS }).getCount();
    const resultats = await baseQuery.clone().andWhere('examen.status IN (:...statuses)', { statuses: [ExamenStatus.RESULTATS_DISPONIBLES, ExamenStatus.VALIDE, ExamenStatus.TERMINE] }).getCount();

    // ═══════════════════════════════════════
    // Chiffre d'affaires (via LigneFacture)
    // ═══════════════════════════════════════
    const caResult = await this.ligneFactureRepo
      .createQueryBuilder('ligne')
      .innerJoin('ligne.facture', 'facture')
      .where('facture.userId = :userId', { userId })
      .andWhere('ligne.examenId IS NOT NULL')
      .andWhere('facture.dateFacture BETWEEN :debut AND :fin', { debut, fin })
      .select('SUM(ligne.montantTTC)', 'total')
      .addSelect('SUM(facture.montantPaye)', 'encaisse')
      .getRawOne();

    const chiffreAffaires = Number(caResult?.total || 0);
    const encaisse = Number(caResult?.encaisse || 0);
    const impaye = Math.max(0, chiffreAffaires - encaisse);

    // ═══════════════════════════════════════
    // Top 10 examens les plus demandés
    // ═══════════════════════════════════════
    const topExamens = await this.examenRepo
      .createQueryBuilder('examen')
      .select('examen.nature', 'nature')
      .addSelect('examen.type', 'type')
      .addSelect('COUNT(examen.id)', 'count')
      .where('examen.userId = :userId', { userId })
      .andWhere('examen.createdAt BETWEEN :debut AND :fin', { debut, fin })
      .groupBy('examen.nature')
      .addGroupBy('examen.type')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    // ═══════════════════════════════════════
    // Répartition labo vs imagerie
    // ═══════════════════════════════════════
    const repartition = await this.examenRepo
      .createQueryBuilder('examen')
      .select('examen.type', 'type')
      .addSelect('COUNT(examen.id)', 'count')
      .where('examen.userId = :userId', { userId })
      .andWhere('examen.createdAt BETWEEN :debut AND :fin', { debut, fin })
      .groupBy('examen.type')
      .getRawMany();

    const nbLabo = repartition
      .filter((r: any) => [ExamenType.BIOLOGIE, ExamenType.MICROBIOLOGIE].includes(r.type))
      .reduce((sum: number, r: any) => sum + Number(r.count), 0);
    const nbImagerie = repartition
      .filter((r: any) => r.type === ExamenType.IMAGERIE)
      .reduce((sum: number, r: any) => sum + Number(r.count), 0);

    return {
      periode: { debut: debut.toISOString(), fin: fin.toISOString() },
      chiffreAffaires: Math.round(chiffreAffaires * 100) / 100,
      encaisse: Math.round(encaisse * 100) / 100,
      impaye: Math.round(impaye * 100) / 100,
      compteurs: { total: totalExamens, realises, enAttente, enCours, resultats },
      repartition: { labo: nbLabo, imagerie: nbImagerie },
      topExamens: topExamens.map((e: any) => ({
        nature: e.nature,
        type: e.type,
        count: Number(e.count),
      })),
    };
  }

  /**
   * Générer un template de résultat selon le type d'examen
   */
  async getResultatTemplate(
    type: ExamenType,
  ): Promise<Partial<ResultatStructure>> {
    switch (type) {
      case ExamenType.BIOLOGIE:
        return {
          parametres: [
            {
              nom: '',
              valeur: '',
              unite: '',
              valeurNormale: '',
              statut: 'NORMAL',
            },
          ],
          resume: '',
          methodeAnalyse: '',
          laboratoire: '',
          datePrelevement: new Date(),
        } as ResultatStructure;

      case ExamenType.IMAGERIE:
        return {
          resume: "Examen d'imagerie normal",
          laboratoire: '',
          datePrelevement: new Date(),
        } as ResultatStructure;

      case ExamenType.MICROBIOLOGIE:
        return {
          resume: 'Culture négative',
          laboratoire: '',
          datePrelevement: new Date(),
        } as ResultatStructure;

      default:
        return {};
    }
  }

  /**
   * Interprétation IA contextuelle des résultats d'examen
   */
  async interpreterResultatsIA(
    examenId: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(examenId, userId, membership);

    // Pour l'instant, retourner une interprétation simulée
    // TODO: Intégrer avec ExamensIAService
    const interpretationIA = {
      resume: 'Interprétation IA des résultats en cours de développement',
      evaluation: {
        normalite: 'NORMAL' as const,
        urgence: 'BASSE' as const,
      },
      diagnosticsSuggeres: [],
    };

    // Sauvegarder l'interprétation
    examen.interpretationIA = interpretationIA;
    await this.examenRepo.save(examen);
    await this.bumpUserCacheVersion(userId);

    return {
      message: 'Interprétation IA contextuelle générée avec succès',
      interpretation: interpretationIA,
    };
  }

  /**
   * Mettre à jour les résultats avec upload de fichiers
   */
  async updateResultatsAvecFichiers(
    id: number,
    userId: number,
    updateDto: UpdateExamenResultatsDto,
    files: { fichiers?: Express.Multer.File[] },
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(id, userId, membership);
    await this.assertExamPaidForRealization(id, userId);

    // Traiter les fichiers uploadés
    const fichiersResultats: FichierResultat[] = [];

    if (files?.fichiers && files.fichiers.length > 0) {
      for (const file of files.fichiers) {
        // Uploader le fichier et récupérer les métadonnées
        await this.uploadFichierResultat(
          id,
          userId,
          file,
          file.originalname,
          membership,
        );
      }
    }

    // ═══════════════════════════════════════════════════════════
    // Construction additive des données de mise à jour
    // ═══════════════════════════════════════════════════════════
    const updateData: any = {
      dateReceptionResultats: new Date(),
      status: updateDto.status || ExamenStatus.TERMINE,
    };

    // Champs legacy
    if (updateDto.resultats !== undefined) updateData.resultats = updateDto.resultats;
    if (updateDto.notesInfirmieres !== undefined) updateData.notesInfirmieres = updateDto.notesInfirmieres;

    // Ajouter les nouveaux fichiers aux fichiers existants
    if (fichiersResultats.length > 0) {
      const fichiersExistants = examen.fichiersResultats || [];
      updateData.fichiersResultats = [
        ...fichiersExistants,
        ...fichiersResultats,
      ];
    } else if (updateDto.fichiersResultats !== undefined) {
      updateData.fichiersResultats = updateDto.fichiersResultats;
    }

    // ═══════════════════════════════════════════════════════════
    // Fusion des nouveaux champs structurés dans resultatsStructures
    // ═══════════════════════════════════════════════════════════
    const hasNewStructuredFields =
      updateDto.parametresResultats !== undefined ||
      updateDto.compteRendu !== undefined ||
      updateDto.conclusion !== undefined ||
      updateDto.interpretation !== undefined ||
      updateDto.resultatsStructures !== undefined;

    if (hasNewStructuredFields) {
      const existingStructures: Record<string, any> =
        (examen.resultatsStructures as Record<string, any>) || {};

      const mergedStructures = { ...existingStructures };

      if (updateDto.resultatsStructures !== undefined) {
        // Fusion des champs du legacy resultatsStructures dans le merged
        const legacyStructures = updateDto.resultatsStructures as Record<string, any>;
        Object.keys(legacyStructures).forEach((key) => {
          if (legacyStructures[key] !== undefined) {
            mergedStructures[key] = legacyStructures[key];
          }
        });
      }
      if (updateDto.parametresResultats !== undefined) {
        mergedStructures.parametresResultats = updateDto.parametresResultats;
      }
      if (updateDto.compteRendu !== undefined) {
        mergedStructures.compteRendu = updateDto.compteRendu;
      }
      if (updateDto.conclusion !== undefined) {
        mergedStructures.conclusion = updateDto.conclusion;
      }
      if (updateDto.interpretation !== undefined) {
        mergedStructures.interpretation = updateDto.interpretation;
      }

      updateData.resultatsStructures = mergedStructures;
    }

    await this.examenRepo.update(id, updateData);
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    // Récupérer l'examen mis à jour
    const examenMisAJour = await this.getExamenById(id, userId, membership);

    return {
      message: 'Résultats et fichiers mis à jour avec succès',
      examen: examenMisAJour,
      fichiersAjoutes: fichiersResultats.length,
    };
  }

  /**
   * Mettre à jour les résultats d'un examen
   */
  async updateResultats(
    id: number,
    userId: number,
    updateDto: UpdateExamenResultatsDto,
    membership?: StaffMembership,
  ) {
    const examen = await this.getExamenById(id, userId, membership);
    await this.assertExamPaidForRealization(id, userId);

    // ═══════════════════════════════════════════════════════════
    // Construction additive des données de mise à jour
    // Les champs legacy sont étalés directement
    // Les nouveaux champs structurés sont fusionnés dans resultatsStructures
    // ═══════════════════════════════════════════════════════════
    const updateData: any = {
      dateReceptionResultats: new Date(),
      status: updateDto.status || ExamenStatus.TERMINE,
    };

    // Champs legacy (conservés tels quels)
    if (updateDto.resultats !== undefined) updateData.resultats = updateDto.resultats;
    if (updateDto.resultatsStructures !== undefined) updateData.resultatsStructures = updateDto.resultatsStructures;
    if (updateDto.fichiersResultats !== undefined) updateData.fichiersResultats = updateDto.fichiersResultats;
    if (updateDto.notesInfirmieres !== undefined) updateData.notesInfirmieres = updateDto.notesInfirmieres;

    // ═══════════════════════════════════════════════════════════
    // Fusion des nouveaux champs structurés dans resultatsStructures
    // pour éviter de créer des colonnes non prévues dans l'entité
    // ═══════════════════════════════════════════════════════════
    const hasNewStructuredFields =
      updateDto.parametresResultats !== undefined ||
      updateDto.compteRendu !== undefined ||
      updateDto.conclusion !== undefined ||
      updateDto.interpretation !== undefined;

    if (hasNewStructuredFields) {
      // Récupérer les resultatsStructures existants ou créer un nouvel objet
      const existingStructures: Record<string, any> =
        (examen.resultatsStructures as Record<string, any>) || {};

      const mergedStructures = {
        ...existingStructures,
      };

      // Fusionner les nouveaux champs dans resultatsStructures
      if (updateDto.parametresResultats !== undefined) {
        mergedStructures.parametresResultats = updateDto.parametresResultats;
      }
      if (updateDto.compteRendu !== undefined) {
        mergedStructures.compteRendu = updateDto.compteRendu;
      }
      if (updateDto.conclusion !== undefined) {
        mergedStructures.conclusion = updateDto.conclusion;
      }
      if (updateDto.interpretation !== undefined) {
        mergedStructures.interpretation = updateDto.interpretation;
      }

      updateData.resultatsStructures = mergedStructures;
    }

    await this.examenRepo.update(id, updateData);
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    // Récupérer l'examen mis à jour
    const examenMisAJour = await this.getExamenById(id, userId, membership);

    // ✅ Notification: Résultats d'examen prêts
    const updateNotificationService = this.notificationService;
    if (updateNotificationService && updateDto.status === ExamenStatus.TERMINE) {
      try {
        // Récupérer l'examen avec ses relations pour les notifications
        const examenComplet = await this.examenRepo.findOne({
          where: { id },
          relations: [
            'consultation',
            'consultation.medecin',
            'consultation.patient',
            'prescripteurMembership',
          ],
        });

        if (examenComplet) {
          const patientName = examenComplet.consultation?.patient
            ? `${examenComplet.consultation.patient.firstName} ${examenComplet.consultation.patient.lastName}`
            : 'Patient';

          // Notifier le médecin prescripteur
          const medecinMembershipId =
            examenComplet.prescripteurMembership?.id ||
            examenComplet.consultation?.medecin?.id;
          if (medecinMembershipId) {
            await updateNotificationService.createNotification({
              membershipId: medecinMembershipId, // ✅ Utiliser membership ID
              type: NotificationType.EXAMEN_RESULTS_READY,
              priority: NotificationPriority.HIGH,
              title: "📋 Résultats d'examen disponibles",
              message: `${examenComplet.type} - ${examenComplet.nature} pour ${patientName}`,
              data: {
                examenId: id,
                patientId: examenComplet.consultation?.patient?.id,
                type: examenComplet.type,
                nature: examenComplet.nature,
              },
              link: `/examens/${id}`,
            });
          }
        }
      } catch (notifError) {
        this.logger.error(
          `Erreur notification résultats prêts: ${notifError instanceof Error ? notifError.message : String(notifError)}`,
        );
      }
    }

    return {
      message: 'Résultats mis à jour avec succès',
      examen: examenMisAJour,
    };
  }

  /**
   * Échapper un champ CSV pour gérer les virgules, guillemets et retours à la ligne
   */
  private escapeCsvField(field: string): string {
    if (!field) return '';

    // Nettoyer les retours à la ligne
    const cleaned = field.replace(/[\r\n]+/g, ' ').trim();

    // Si le champ contient des virgules, guillemets ou espaces, l'entourer de guillemets
    if (
      cleaned.includes(',') ||
      cleaned.includes('"') ||
      cleaned.includes('\n')
    ) {
      // Échapper les guillemets doubles en les doublant
      return `"${cleaned.replace(/"/g, '""')}"`;
    }

    return cleaned;
  }

  /**
   * Enrichir un examen avec les informations du patient
   */
  /**
   * Vérifie qu'au moins une ligne de facture liée à l'examen est totalement réglée.
   * Un paiement global ne libère les lignes que lorsque la facture entière est payée.
   */
  private async assertExamPaidForRealization(
    examenId: number,
    userId: number,
  ): Promise<void> {
    const lignes = await this.ligneFactureRepo
      .createQueryBuilder('ligne')
      .leftJoinAndSelect('ligne.facture', 'facture')
      .where('ligne.examenId = :examenId', { examenId })
      .andWhere('facture.userId = :userId', { userId })
      .getMany();

    if (lignes.length === 0) {
      throw new BadRequestException(
        'Cet examen doit être facturé et payé avant sa réalisation',
      );
    }

    // ✅ Filtrage SQL : uniquement les paiements des lignes concernées
    // (au lieu de charger tous les paiements VALIDE de l'utilisateur).
    const paiements = await this.paiementRepo.find({
      where: {
        userId,
        statut: StatutPaiement.VALIDE,
        ligneFactureId: In(lignes.map((l) => l.id)),
      } as any,
    });

    const estPaye = lignes.some((ligne: LigneFacture) => {
      // ✅ CORRECTION: Vérifier qu'il y a un montant réel avant de considérer payé
      const montantLigne = Number(ligne.montantTTC || 0);
      if (montantLigne <= 0) return false; // Pas de montant = pas payé

      // Une facture entièrement réglée libère toutes ses lignes
      if (Number(ligne.facture?.montantRestant || 0) <= 0 && Number(ligne.facture?.montantPaye || 0) > 0) {
        return true;
      }

      const montantPayeSurLigne = paiements
        .filter((paiement: Paiement) => paiement.ligneFactureId === ligne.id)
        .reduce((total: number, paiement: Paiement) => total + Number(paiement.montant || 0), 0);
      return montantPayeSurLigne >= montantLigne;
    });

    if (!estPaye) {
      throw new BadRequestException(
        'Le paiement complet de cet examen est requis avant sa réalisation',
      );
    }
  }

  /**
   * ✅ Écoute l'événement PAIEMENT_ENREGISTRE pour débloquer les examens
   * Quand un paiement est effectué, les examens liés deviennent réalisables
   */
  @OnEvent(PAIEMENT_ENREGISTRE)
  async handlePaiementEnregistre(event: { factureId: number; userId: number; statutFacture: string; lignesFactureIds: number[] }) {
    try {
      this.logger.log(`Evenement recu: paiement.enregistre facture #${event.factureId}, statut=${event.statutFacture}`);
      // Invalider le cache pour que les statuts de paiement soient recalculés
      await this.bumpUserCacheVersion(event.userId);
      this.logger.log(`Cache des examens invalidé après paiement facture #${event.factureId}`);
    } catch (err: any) {
      this.logger.error(`Erreur auto-deblocage examens apres paiement: ${err.message}`);
    }
  }

  /**
   * Retourne le statut de paiement détaillé par examen.
   * PAYE = la ligne est entièrement réglée ou la facture est PAYEE.
   * PARTIEL = un paiement existe mais ne couvre pas le montant total.
   * NON_PAYE = aucun paiement.
   */
  private async getExamPaymentStatuses(
    userId: number,
    examenIds: number[],
  ): Promise<Map<number, { isPayee: boolean; statutPaiement: 'PAYE' | 'PARTIEL' | 'NON_PAYE' }>> {
    const statuses = new Map<number, { isPayee: boolean; statutPaiement: 'PAYE' | 'PARTIEL' | 'NON_PAYE' }>();
    for (const id of examenIds) statuses.set(id, { isPayee: false, statutPaiement: 'NON_PAYE' });
    if (examenIds.length === 0) return statuses;

    const lignes = await this.ligneFactureRepo
      .createQueryBuilder('ligne')
      .leftJoinAndSelect('ligne.facture', 'facture')
      .leftJoinAndSelect('facture.paiements', 'paiements')
      .where('ligne.examenId IN (:...examenIds)', { examenIds })
      .andWhere('facture.userId = :userId', { userId })
      .getMany();

    for (const ligne of lignes) {
      const aUnPaiementReel = (ligne.facture?.paiements || [])
        .filter((p: Paiement) => p.statut === StatutPaiement.VALIDE)
        .some((p: Paiement) => Number(p.montant || 0) > 0);
      const facturePayee = ligne.facture?.statut === 'PAYEE' && aUnPaiementReel;

      const montantPayeSurLigne = (ligne.facture?.paiements || [])
        .filter(
          (paiement: Paiement) =>
            paiement.statut === StatutPaiement.VALIDE &&
            (paiement.ligneFactureId === ligne.id || !paiement.ligneFactureId),
        )
        .reduce((total: number, paiement: Paiement) => total + Number(paiement.montant || 0), 0);
      const montantTotalLigne = Number(ligne.montantTTC || ligne.montantHT || 0);
      const lignePayee = montantTotalLigne > 0 && montantPayeSurLigne >= montantTotalLigne;
      const lignePartielle = montantTotalLigne > 0 && montantPayeSurLigne > 0 && montantPayeSurLigne < montantTotalLigne;

      if (facturePayee || lignePayee) {
        statuses.set(ligne.examenId!, { isPayee: true, statutPaiement: 'PAYE' });
      } else if (lignePartielle) {
        statuses.set(ligne.examenId!, { isPayee: false, statutPaiement: 'PARTIEL' });
      } else if (montantTotalLigne > 0 && montantPayeSurLigne === 0) {
        statuses.set(ligne.examenId!, { isPayee: false, statutPaiement: 'NON_PAYE' });
      }
    }

    return statuses;
  }

  private attachPatientInfo(examen: any) {
    const patient =
      examen?.consultation?.patient ||
      examen?.hospitalization?.patient ||
      examen?.hospitalisation?.patient ||
      examen?.hospitalizationFollowUp?.hospitalization?.patient ||
      examen?.patient;

    const patientId = patient?.id ?? examen?.patientId ?? null;
    const patientFirstName = patient?.firstName ?? patient?.prenom ?? null;
    const patientLastName = patient?.lastName ?? patient?.nom ?? null;

    let patientFullName: string | null = null;
    const composed =
      `${patientFirstName || ''} ${patientLastName || ''}`.trim();
    if (composed) {
      patientFullName = composed;
    } else if (patient?.fullName) {
      patientFullName = patient.fullName;
    } else if (patient?.name) {
      patientFullName = patient.name;
    } else if (examen?.nomClient) {
      patientFullName = examen.nomClient;
    } else if (patientId) {
      patientFullName = `Patient #${patientId}`;
    }

    return {
      ...examen,
      patientId,
      patientFirstName,
      patientLastName,
      patientFullName,
      nomClient: examen?.nomClient ?? null,
      telephoneClient: examen?.telephoneClient ?? null,
      estPrescriptionExterne: examen?.estPrescriptionExterne ?? false,
      sourceExterne: examen?.sourceExterne ?? null,
    };
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const versionKey = `examens:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const versionKey = `examens:cache-version:${userId}`;
    const current = await this.getUserCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
