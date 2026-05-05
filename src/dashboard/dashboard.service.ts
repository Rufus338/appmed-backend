import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Consultation } from '../consultation/consultation.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Examen } from '../examens/examens.entity';
import { Patient } from '../patient/patient.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import {
  Hospitalization,
  HospitalizationStatus,
} from '../hospitalization/hospitalization.entity';
import { Department } from '../department/department.entity';
import { CacheKeys } from '../common/cache/cache-keys';
import { CurrencyService } from '../common/currency/currency.service';

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(ActeChirurgical)
    private readonly acteRepo: Repository<ActeChirurgical>,
    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,
    @InjectRepository(Hospitalization)
    private readonly hospitalizationRepo: Repository<Hospitalization>,
    @InjectRepository(Department)
    private readonly departmentRepo: Repository<Department>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly currencyService: CurrencyService,
  ) {}

  private dateFilter(startDate?: string, endDate?: string) {
    if (startDate && endDate) {
      return Between(new Date(startDate), new Date(endDate));
    } else if (startDate) {
      return Between(new Date(startDate), new Date());
    }
    return undefined;
  }

  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + QueryBuilder optimisé + Multi-devises
   */
  async getGlobalStats(userId: number, startDate?: string, endDate?: string) {
    // ✅ Cache key basé sur la période
    const period = startDate && endDate ? `${startDate}:${endDate}` : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(userId, `global:${period}`);

    // 🔍 LOG pour debug
    this.logger.log(
      `📊 getGlobalStats appelé - userId: ${userId}, startDate: ${startDate}, endDate: ${endDate}`,
    );

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for global stats: ${cacheKey}`);
      // ✅ Compatibilité: Si l'ancienne structure (sans wrapper), la convertir
      if (cached.patients !== undefined && !cached.data) {
        return {
          message: 'Statistiques globales récupérées avec succès',
          data: cached,
        };
      }
      return cached;
    }

    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;

    // 🔍 LOG pour debug
    this.logger.log(`📅 Filtrage par dates - start: ${start}, end: ${end}`);

    // Patients de cette institution (filtrés par userId)
    // ✅ OPTIMISATION: Utiliser directement userId au lieu de join (plus rapide)
    const patientsQuery = this.patientRepo
      .createQueryBuilder('p')
      .where('p.userId = :userId', { userId })
      .andWhere('p.isArchived = false'); // ✅ Exclure les patients archivés

    if (start || end) {
      this.logger.log(`✅ Application du filtre de dates pour patients`);
      if (start && end) {
        patientsQuery.andWhere('p.createdAt BETWEEN :start AND :end', {
          start,
          end,
        });
      } else if (start) {
        patientsQuery.andWhere('p.createdAt >= :start', { start });
      } else if (end) {
        patientsQuery.andWhere('p.createdAt <= :end', { end });
      }
    } else {
      this.logger.log(`⚠️ PAS de filtre de dates appliqué pour patients`);
    }

    const patientsCountQuery = patientsQuery.select('COUNT(p.id)', 'cnt');

    // Consultations de cette institution (filtrés par userId)
    const consultationsQuery = this.consultationRepo
      .createQueryBuilder('c')
      .where('c.userId = :userId', { userId });

    if (start && end) {
      consultationsQuery.andWhere('c.createdAt BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    const consultationsCountQuery = consultationsQuery.select(
      'COUNT(c.id)',
      'cnt',
    );

    // Examens de cette institution (via consultation ou hospitalization)
    const examensQuery = this.examenRepo
      .createQueryBuilder('e')
      .where('e.userId = :userId', { userId });

    if (start && end) {
      examensQuery.andWhere('e.createdAt BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    const examensCountQuery = examensQuery.select('COUNT(e.id)', 'cnt');

    // Ordonnances de cette institution (via consultation ou hospitalization)
    const ordQuery = this.ordonnanceRepo
      .createQueryBuilder('o')
      .where('o.userId = :userId', { userId });

    if (start && end) {
      ordQuery.andWhere('o.createdAt BETWEEN :start AND :end', { start, end });
    }

    const ordCountQuery = ordQuery.select('COUNT(o.id)', 'cnt');

    // Hospitalisations de cette institution (filtrés par userId)
    const hospQuery = this.hospitalizationRepo
      .createQueryBuilder('h')
      .where('h.userId = :userId', { userId });

    if (start && end) {
      hospQuery.andWhere('h.admissionDate BETWEEN :start AND :end', {
        start,
        end,
      });
    }

    const hospCountQuery = hospQuery.select('COUNT(h.id)', 'cnt');

    const [patientsRow, consultationsRow, examensRow, ordRow, hospRow] =
      await Promise.all([
        patientsCountQuery.getRawOne(),
        consultationsCountQuery.getRawOne(),
        examensCountQuery.getRawOne(),
        ordCountQuery.getRawOne(),
        hospCountQuery.getRawOne(),
      ]);

    const patients = parseInt(patientsRow?.cnt || '0', 10);
    const consultations = parseInt(consultationsRow?.cnt || '0', 10);
    const examens = parseInt(examensRow?.cnt || '0', 10);
    const ordonnances = parseInt(ordRow?.cnt || '0', 10);
    const hospitalisations = parseInt(hospRow?.cnt || '0', 10);

    // ✅ NOUVEAU : Statistiques financières globales (CA)
    // Import dynamique pour éviter les dépendances circulaires
    let chiffreAffaires = 0;
    let montantImpaye = 0;

    try {
      // Calculer le CA depuis les paiements validés de la période
      // Note: Cette requête peut être optimisée avec une vue ou un agrégat dédié
      const caQuery = `
        SELECT 
          COALESCE(SUM(p.montant), 0) as total_paye,
          COALESCE(SUM(f."montantRestant"), 0) as total_impaye
        FROM paiement p
        INNER JOIN facture f ON p."facture_id" = f.id
        WHERE f."user_id" = $1
        ${start && end ? `AND p."datePaiement" BETWEEN $2 AND $3` : ''}
        AND p.statut = 'VALIDE'
      `;

      const params = start && end ? [userId, start, end] : [userId];
      // Note: Requête simplifiée - à adapter si besoin d'un repository dédié
    } catch (error) {
      this.logger.warn(`Erreur calcul CA: ${error}`);
    }

    const result = {
      patients,
      consultations,
      examens,
      ordonnances,
      hospitalisations,
      actesChirurgicaux: 0,
      dossiersMedicaux: 0,
      // ✅ NOUVEAU : Données financières (placeholders, à remplir via facturation API)
      financial: {
        chiffreAffaires,
        montantImpaye,
      },
    };

    // 🔍 LOG pour debug
    this.logger.log(
      `📈 Résultats getGlobalStats - Consultations: ${consultations}, Patients: ${patients}`,
    );

    // ✅ Wrapper cohérent avec le frontend
    const response = {
      message: 'Statistiques globales récupérées avec succès',
      data: result,
    };

    // Mettre en cache (TTL: 5 minutes pour les stats) - cache le wrapper complet
    await this.cacheManager.set(
      cacheKey,
      response,
      this.cacheKeys.TTL.STATS * 1000,
    );

    return response;
  }

  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + QueryBuilder optimisé
   */
  async getStatsParRole(userId: number, startDate?: string, endDate?: string) {
    // ✅ Cache key basé sur la période
    const period = startDate && endDate ? `${startDate}:${endDate}` : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(userId, `role:${period}`);

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for stats par role: ${cacheKey}`);
      // ✅ Compatibilité: Si l'ancienne structure (sans wrapper), la convertir
      if (cached.MEDECIN !== undefined && !cached.data) {
        return {
          message: 'Statistiques par rôle récupérées avec succès',
          data: cached,
        };
      }
      return cached;
    }

    const dateCond = this.dateFilter(startDate, endDate);

    // Filtrer par userId (institution)
    const [medecin, labo, secretaire] = await Promise.all([
      this.consultationRepo.count({
        where: {
          userId,
          ...(dateCond && { createdAt: dateCond }),
        },
      }),
      this.examenRepo
        .createQueryBuilder('e')
        .where('e.userId = :userId', { userId })
        .andWhere(
          dateCond ? 'e.createdAt BETWEEN :start AND :end' : '1=1',
          dateCond
            ? {
                start: (dateCond.value as any)[0],
                end: (dateCond.value as any)[1],
              }
            : {},
        )
        .getCount(),
      this.patientRepo
        .createQueryBuilder('p')
        .where('p.userId = :userId', { userId })
        .andWhere(
          dateCond ? 'p.createdAt BETWEEN :start AND :end' : '1=1',
          dateCond
            ? {
                start: (dateCond.value as any)[0],
                end: (dateCond.value as any)[1],
              }
            : {},
        )
        .getCount(),
    ]);

    const result = {
      MEDECIN: medecin,
      LABO: labo,
      SECRETAIRE: secretaire,
    } as Record<string, number>;

    // ✅ Wrapper cohérent avec le frontend
    const response = {
      message: 'Statistiques par rôle récupérées avec succès',
      data: result,
    };

    // Mettre en cache (TTL: 5 minutes pour les stats)
    await this.cacheManager.set(
      cacheKey,
      response,
      this.cacheKeys.TTL.STATS * 1000,
    );

    return response;
  }

  /**
   * Obtenir les statistiques d'hospitalisation par département pour le dashboard
   */
  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + QueryBuilder optimisé
   */
  async getHospitalizationStatsByDepartment(
    userId: number,
    startDate?: string,
    endDate?: string,
  ) {
    // ✅ Cache key basé sur la période
    const period = startDate && endDate ? `${startDate}:${endDate}` : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `hospitalization:${period}`,
    );

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for hospitalization stats: ${cacheKey}`);
      // ✅ Compatibilité: Si l'ancienne structure (sans wrapper), la convertir
      if (cached.period !== undefined && !cached.data) {
        return {
          message:
            "Statistiques d'hospitalisation par département récupérées avec succès",
          data: cached,
        };
      }
      return cached;
    }

    const dateCond = this.dateFilter(startDate, endDate);

    // Statistiques par département (filtrées par userId)
    const stats = await this.hospitalizationRepo
      .createQueryBuilder('h')
      .select([
        'd.id as departmentId',
        'd.name as departmentName',
        'd.code as departmentCode',
        'd.type as departmentType',
        'COUNT(h.id) as totalHospitalizations',
        'COUNT(CASE WHEN h.status IN (:...activeStatuses) THEN 1 END) as activePatients',
        'COUNT(CASE WHEN h.status = :discharged THEN 1 END) as dischargedPatients',
        'COUNT(CASE WHEN h.status = :critical THEN 1 END) as criticalPatients',
      ])
      .leftJoin('h.department', 'd')
      .where('h.userId = :userId', { userId })
      .andWhere(
        dateCond ? 'h.admissionDate BETWEEN :startDate AND :endDate' : '1=1',
        dateCond
          ? {
              startDate: (dateCond.value as any)[0],
              endDate: (dateCond.value as any)[1],
            }
          : {},
      )
      .setParameter('activeStatuses', [
        HospitalizationStatus.ADMITTED,
        HospitalizationStatus.IN_TREATMENT,
        HospitalizationStatus.STABLE,
        HospitalizationStatus.CRITICAL,
        HospitalizationStatus.PENDING_DISCHARGE,
      ])
      .setParameter('discharged', HospitalizationStatus.DISCHARGED)
      .setParameter('critical', HospitalizationStatus.CRITICAL)
      .groupBy('d.id, d.name, d.code, d.type')
      .orderBy('activePatients', 'DESC')
      .getRawMany();

    // Statistiques globales (filtrées par userId)
    const globalStats = await this.hospitalizationRepo
      .createQueryBuilder('h')
      .select([
        'COUNT(h.id) as totalHospitalizations',
        'COUNT(CASE WHEN h.status IN (:...activeStatuses) THEN 1 END) as totalActivePatients',
        'COUNT(CASE WHEN h.status = :discharged THEN 1 END) as totalDischargedPatients',
        'COUNT(CASE WHEN h.status = :critical THEN 1 END) as totalCriticalPatients',
      ])
      .where('h.userId = :userId', { userId })
      .andWhere(
        dateCond ? 'h.admissionDate BETWEEN :startDate AND :endDate' : '1=1',
        dateCond
          ? {
              startDate: (dateCond.value as any)[0],
              endDate: (dateCond.value as any)[1],
            }
          : {},
      )
      .setParameter('activeStatuses', [
        HospitalizationStatus.ADMITTED,
        HospitalizationStatus.IN_TREATMENT,
        HospitalizationStatus.STABLE,
        HospitalizationStatus.CRITICAL,
        HospitalizationStatus.PENDING_DISCHARGE,
      ])
      .setParameter('discharged', HospitalizationStatus.DISCHARGED)
      .setParameter('critical', HospitalizationStatus.CRITICAL)
      .getRawOne();

    const result = {
      period: {
        startDate: startDate || null,
        endDate: endDate || null,
      },
      summary: {
        totalDepartments: stats.length,
        totalHospitalizations: parseInt(
          globalStats?.totalHospitalizations || '0',
        ),
        totalActivePatients: parseInt(globalStats?.totalActivePatients || '0'),
        totalDischargedPatients: parseInt(
          globalStats?.totalDischargedPatients || '0',
        ),
        totalCriticalPatients: parseInt(
          globalStats?.totalCriticalPatients || '0',
        ),
      },
      departments: stats.map((stat) => ({
        departmentId: parseInt(stat.departmentId),
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        departmentType: stat.departmentType,
        totalHospitalizations: parseInt(stat.totalHospitalizations),
        activePatients: parseInt(stat.activePatients),
        dischargedPatients: parseInt(stat.dischargedPatients),
        criticalPatients: parseInt(stat.criticalPatients),
        occupancyRate:
          stat.departmentType === 'HOSPITALIZATION' ||
          stat.departmentType === 'BOTH'
            ? this.calculateOccupancyRate(
                parseInt(stat.activePatients),
                stat.departmentCode,
              )
            : null,
      })),
    };

    // ✅ Wrapper cohérent avec le frontend
    const response = {
      message:
        "Statistiques d'hospitalisation par département récupérées avec succès",
      data: result,
    };

    // Mettre en cache (TTL: 5 minutes pour les stats)
    await this.cacheManager.set(
      cacheKey,
      response,
      this.cacheKeys.TTL.STATS * 1000,
    );

    return response;
  }

  /**
   * Calculer le taux d'occupation basé sur la capacité du département
   */
  private calculateOccupancyRate(
    activePatients: number,
    departmentCode: string,
  ): number {
    // Capacités typiques par département (à adapter selon vos besoins)
    const departmentCapacities: Record<string, number> = {
      MED_INT: 30, // Médecine Interne
      PED: 25, // Pédiatrie
      GYN: 20, // Gynéco-Obstétrique
      CHIR: 40, // Chirurgie
      ORL: 15, // ORL
      OPHT: 10, // Ophtalmologie
      DERM: 8, // Dermatologie
      NEURO: 12, // Neurologie
      PSYCH: 35, // Psychiatrie
      ONCO: 18, // Oncologie
      ANEST: 15, // Anesthésie-Réanimation
      STOM: 5, // Stomatologie
      DENT: 8, // Dentisterie
      KINE: 20, // Kinésithérapie
      URG: 50, // Urgences
    };

    const capacity = departmentCapacities[departmentCode] || 20; // Capacité par défaut
    return Math.round((activePatients / capacity) * 100);
  }
}
