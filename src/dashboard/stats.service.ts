import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Consultation } from '../consultation/consultation.entity';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { CacheKeys } from '../common/cache/cache-keys';

@Injectable()
export class StatsService {
  private readonly logger = new Logger(StatsService.name);
  private readonly cacheKeys = new CacheKeys();

  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,

    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,

    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,

    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /**
   * Applique un filtre de dates sur un QueryBuilder
   */
  private applyDateFilter(
    qb: SelectQueryBuilder<any>,
    alias: string,
    startDate?: Date,
    endDate?: Date,
  ) {
    if (startDate) {
      qb.andWhere(`${alias}.createdAt >= :startDate`, {
        startDate: startDate.toISOString(),
      });
    }
    if (endDate) {
      qb.andWhere(`${alias}.createdAt <= :endDate`, {
        endDate: endDate.toISOString(),
      });
    }
  }

  /**
   * Helper to calculate week number
   */
  private getWeek(date: Date): number {
    const d = new Date(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
    );
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  }

  /**
   * Statistiques de consultations
   */
  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + Logger au lieu de console.error
   */
  async getConsultationStats(userId: number, startDate?: Date, endDate?: Date) {
    // ✅ Cache key
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}`
        : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `consultations:${period}`,
    );

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for consultation stats: ${cacheKey}`);
      return cached;
    }

    try {
      const qb = this.consultationRepo
        .createQueryBuilder('c')
        .select('COUNT(*)', 'count')
        .where('c.userId = :userId', { userId });

      this.applyDateFilter(qb, 'c', startDate, endDate);

      const result = await qb.getRawOne();
      const stats = { count: parseInt(result?.count) || 0 };

      // Mettre en cache
      await this.cacheManager.set(
        cacheKey,
        stats,
        this.cacheKeys.TTL.STATS * 1000,
      );

      return stats;
    } catch (error) {
      this.logger.error(
        'Error in getConsultationStats:',
        error instanceof Error ? error.stack : error,
      );
      return { count: 0 };
    }
  }

  /**
   * Statistiques de patients
   */
  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + Logger au lieu de console.error
   */
  async getPatientStats(userId: number, startDate?: Date, endDate?: Date) {
    // ✅ Cache key
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}`
        : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `patients:${period}`,
    );

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for patient stats: ${cacheKey}`);
      return cached;
    }

    try {
      const qb = this.patientRepo
        .createQueryBuilder('p')
        .select('COUNT(*)', 'count')
        .where('p.userId = :userId', { userId });

      this.applyDateFilter(qb, 'p', startDate, endDate);

      const result = await qb.getRawOne();
      const stats = { count: parseInt(result?.count) || 0 };

      // Mettre en cache
      await this.cacheManager.set(
        cacheKey,
        stats,
        this.cacheKeys.TTL.STATS * 1000,
      );

      return stats;
    } catch (error) {
      this.logger.error(
        'Error in getPatientStats:',
        error instanceof Error ? error.stack : error,
      );
      return { count: 0 };
    }
  }

  /**
   * Statistiques d'examens
   */
  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + Logger au lieu de console.error
   */
  async getExamStats(userId: number, startDate?: Date, endDate?: Date) {
    // ✅ Cache key
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}`
        : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(userId, `examens:${period}`);

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for exam stats: ${cacheKey}`);
      return cached;
    }

    try {
      const qb = this.examenRepo
        .createQueryBuilder('e')
        .select('COUNT(*)', 'count')
        .where('e.userId = :userId', { userId });

      this.applyDateFilter(qb, 'e', startDate, endDate);

      const result = await qb.getRawOne();
      const stats = { count: parseInt(result?.count) || 0 };

      // Mettre en cache
      await this.cacheManager.set(
        cacheKey,
        stats,
        this.cacheKeys.TTL.STATS * 1000,
      );

      return stats;
    } catch (error) {
      this.logger.error(
        'Error in getExamStats:',
        error instanceof Error ? error.stack : error,
      );
      return { count: 0 };
    }
  }

  /**
   * Statistiques d'ordonnances
   */
  /**
   * ✅ OPTIMISÉ: Cache Redis (TTL: 5 min) + Logger au lieu de console.error
   */
  async getOrdonnanceStats(userId: number, startDate?: Date, endDate?: Date) {
    // ✅ Cache key
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}`
        : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `ordonnances:${period}`,
    );

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for ordonnance stats: ${cacheKey}`);
      return cached;
    }

    try {
      const qb = this.ordonnanceRepo
        .createQueryBuilder('o')
        .select('COUNT(*)', 'count')
        .where('o.userId = :userId', { userId });

      this.applyDateFilter(qb, 'o', startDate, endDate);

      const result = await qb.getRawOne();
      const stats = { count: parseInt(result?.count) || 0 };

      // Mettre en cache
      await this.cacheManager.set(
        cacheKey,
        stats,
        this.cacheKeys.TTL.STATS * 1000,
      );

      return stats;
    } catch (error) {
      this.logger.error(
        'Error in getOrdonnanceStats:',
        error instanceof Error ? error.stack : error,
      );
      return { count: 0 };
    }
  }

  /**
   * Time-series data for consultations, patients, examens, ordonnances
   * Returns daily, weekly, or monthly aggregations based on the period
   */
  async getTimeSeriesStats(
    userId: number,
    startDate?: Date,
    endDate?: Date,
    groupBy: 'day' | 'week' | 'month' = 'day',
  ) {
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}:${groupBy}`
        : `all:${groupBy}`;
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `timeseries:${period}`,
    );

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for time series stats: ${cacheKey}`);
      return cached;
    }

    try {
      // Use PostgreSQL DATE_TRUNC for grouping
      const truncFormat =
        groupBy === 'day' ? 'day' : groupBy === 'week' ? 'week' : 'month';

      // Consultations time series
      const consultationsQb = this.consultationRepo
        .createQueryBuilder('c')
        .select(`DATE_TRUNC('${truncFormat}', c.createdAt)`, 'date')
        .addSelect('COUNT(*)', 'count')
        .where('c.userId = :userId', { userId })
        .groupBy('date')
        .orderBy('date', 'ASC');

      this.applyDateFilter(consultationsQb, 'c', startDate, endDate);

      // Patients time series
      const patientsQb = this.patientRepo
        .createQueryBuilder('p')
        .select(`DATE_TRUNC('${truncFormat}', p.createdAt)`, 'date')
        .addSelect('COUNT(*)', 'count')
        .where('p.userId = :userId', { userId })
        .groupBy('date')
        .orderBy('date', 'ASC');

      this.applyDateFilter(patientsQb, 'p', startDate, endDate);

      // Examens time series
      const examensQb = this.examenRepo
        .createQueryBuilder('e')
        .select(`DATE_TRUNC('${truncFormat}', e.createdAt)`, 'date')
        .addSelect('COUNT(*)', 'count')
        .where('e.userId = :userId', { userId })
        .groupBy('date')
        .orderBy('date', 'ASC');

      this.applyDateFilter(examensQb, 'e', startDate, endDate);

      // Ordonnances time series
      const ordonnancesQb = this.ordonnanceRepo
        .createQueryBuilder('o')
        .select(`DATE_TRUNC('${truncFormat}', o.createdAt)`, 'date')
        .addSelect('COUNT(*)', 'count')
        .where('o.userId = :userId', { userId })
        .groupBy('date')
        .orderBy('date', 'ASC');

      this.applyDateFilter(ordonnancesQb, 'o', startDate, endDate);

      const [consultationsRaw, patientsRaw, examensRaw, ordonnancesRaw] =
        await Promise.all([
          consultationsQb.getRawMany(),
          patientsQb.getRawMany(),
          examensQb.getRawMany(),
          ordonnancesQb.getRawMany(),
        ]);

      // Format dates to ISO string for consistency
      const formatDate = (date: any) => {
        if (!date) return '';
        const d = new Date(date);
        if (groupBy === 'day') return d.toISOString().split('T')[0];
        if (groupBy === 'week') {
          const week = this.getWeek(d);
          return `${d.getFullYear()}-W${week.toString().padStart(2, '0')}`;
        }
        return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
      };

      const consultations = consultationsRaw.map((r: any) => ({
        date: formatDate(r.date),
        count: parseInt(r.count) || 0,
      }));
      const patients = patientsRaw.map((r: any) => ({
        date: formatDate(r.date),
        count: parseInt(r.count) || 0,
      }));
      const examens = examensRaw.map((r: any) => ({
        date: formatDate(r.date),
        count: parseInt(r.count) || 0,
      }));
      const ordonnances = ordonnancesRaw.map((r: any) => ({
        date: formatDate(r.date),
        count: parseInt(r.count) || 0,
      }));

      const result = {
        consultations,
        patients,
        examens,
        ordonnances,
      };

      await this.cacheManager.set(
        cacheKey,
        result,
        this.cacheKeys.TTL.STATS * 1000,
      );
      return result;
    } catch (error) {
      this.logger.error(
        'Error in getTimeSeriesStats:',
        error instanceof Error ? error.stack : error,
      );
      return {
        consultations: [],
        patients: [],
        examens: [],
        ordonnances: [],
      };
    }
  }

  /**
   * Distribution statistics for diagnosis, exam types, etc.
   */
  async getDistributionStats(userId: number, startDate?: Date, endDate?: Date) {
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}`
        : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `distributions:${period}`,
    );

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for distribution stats: ${cacheKey}`);
      return cached;
    }

    try {
      // Diagnosis distribution (using hypotheseDiagnostique from consultation)
      // Note: hypotheseDiagnostique is a text field, so we'll extract common patterns
      const diagnosisQb = this.consultationRepo
        .createQueryBuilder('c')
        .select('c.hypotheseDiagnostique', 'diagnosis')
        .addSelect('COUNT(*)', 'count')
        .where('c.userId = :userId', { userId })
        .andWhere('c.hypotheseDiagnostique IS NOT NULL')
        .andWhere("c.hypotheseDiagnostique != ''")
        .groupBy('c.hypotheseDiagnostique')
        .orderBy('count', 'DESC')
        .limit(10);

      this.applyDateFilter(diagnosisQb, 'c', startDate, endDate);
      const diagnoses = await diagnosisQb.getRawMany();

      // Exam types distribution (using type enum field)
      // Note: Examens can be linked to consultation OR hospitalization
      // Using userId directly from examen entity for better coverage
      const examTypesQb = this.examenRepo
        .createQueryBuilder('e')
        .select('e.type', 'type')
        .addSelect('COUNT(*)', 'count')
        .where('e.userId = :userId', { userId })
        .andWhere('e.type IS NOT NULL')
        .groupBy('e.type')
        .orderBy('count', 'DESC');

      this.applyDateFilter(examTypesQb, 'e', startDate, endDate);
      const examTypes = await examTypesQb.getRawMany();

      const result = {
        diagnoses: diagnoses
          // ✅ On exclut les valeurs techniques (UUID, IDs, tokens) qui
          // peuvent se retrouver dans hypotheseDiagnostique : on ne garde
          // que les diagnostics réellement lisibles.
          .filter((r: any) => {
            const v = String(r?.diagnosis || '').trim();
            if (!v) return false;
            if (v.toLowerCase() === 'non spécifié') return false;
            // UUID / token technique (36 chars, hex + tirets)
            if (
              /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                v,
              )
            ) {
              return false;
            }
            // Préfixes techniques fréquents (UID_, #, id numérique seul)
            if (/^(uid[_:-]|#\d+$|\d{5,}$)/i.test(v)) return false;
            return true;
          })
          .map((r: any) => ({
            name: String(r.diagnosis || '').trim(),
            value: parseInt(r.count) || 0,
          }))
          // ✅ Enlève les doublons de libellés (cas sensible à la casse)
          .filter(
            (d, i, arr) =>
              arr.findIndex(
                (x) => x.name.toLowerCase() === d.name.toLowerCase(),
              ) === i,
          ),
        examTypes: examTypes.map((r: any) => ({
          name: r.type || 'Non spécifié',
          value: parseInt(r.count) || 0,
        })),
      };

      await this.cacheManager.set(
        cacheKey,
        result,
        this.cacheKeys.TTL.STATS * 1000,
      );
      return result;
    } catch (error) {
      this.logger.error(
        'Error in getDistributionStats:',
        error instanceof Error ? error.stack : error,
      );
      return {
        diagnoses: [],
        examTypes: [],
      };
    }
  }

  /**
   * Overview statistics combining multiple metrics
   */
  async getOverviewStats(userId: number, startDate?: Date, endDate?: Date) {
    const period =
      startDate && endDate
        ? `${startDate.toISOString()}:${endDate.toISOString()}`
        : 'all';
    const cacheKey = this.cacheKeys.dashboardStats(
      userId,
      `overview:${period}`,
    );

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for overview stats: ${cacheKey}`);
      return cached;
    }

    try {
      const [consultations, patients, examens, ordonnances] = await Promise.all(
        [
          this.getConsultationStats(userId, startDate, endDate),
          this.getPatientStats(userId, startDate, endDate),
          this.getExamStats(userId, startDate, endDate),
          this.getOrdonnanceStats(userId, startDate, endDate),
        ],
      );

      // Calculate previous period for comparison
      let previousStart: Date | undefined;
      let previousEnd: Date | undefined;

      if (startDate && endDate) {
        const periodDays = Math.ceil(
          (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
        );
        previousEnd = new Date(startDate);
        previousEnd.setDate(previousEnd.getDate() - 1);
        previousStart = new Date(previousEnd);
        previousStart.setDate(previousStart.getDate() - periodDays);
      }

      const [
        previousConsultations,
        previousPatients,
        previousExamens,
        previousOrdonnances,
      ] =
        previousStart && previousEnd
          ? await Promise.all([
              this.getConsultationStats(userId, previousStart, previousEnd),
              this.getPatientStats(userId, previousStart, previousEnd),
              this.getExamStats(userId, previousStart, previousEnd),
              this.getOrdonnanceStats(userId, previousStart, previousEnd),
            ])
          : [{ count: 0 }, { count: 0 }, { count: 0 }, { count: 0 }];

      const calculateChange = (current: number, previous: number) => {
        if (previous === 0) return current > 0 ? 100 : 0;
        return Math.round(((current - previous) / previous) * 100);
      };

      const result = {
        consultations: {
          current: consultations.count,
          previous: previousConsultations.count,
          change: calculateChange(
            consultations.count,
            previousConsultations.count,
          ),
        },
        patients: {
          current: patients.count,
          previous: previousPatients.count,
          change: calculateChange(patients.count, previousPatients.count),
        },
        examens: {
          current: examens.count,
          previous: previousExamens.count,
          change: calculateChange(examens.count, previousExamens.count),
        },
        ordonnances: {
          current: ordonnances.count,
          previous: previousOrdonnances.count,
          change: calculateChange(ordonnances.count, previousOrdonnances.count),
        },
      };

      await this.cacheManager.set(
        cacheKey,
        result,
        this.cacheKeys.TTL.STATS * 1000,
      );
      return result;
    } catch (error) {
      this.logger.error(
        'Error in getOverviewStats:',
        error instanceof Error ? error.stack : error,
      );
      return {
        consultations: { current: 0, previous: 0, change: 0 },
        patients: { current: 0, previous: 0, change: 0 },
        examens: { current: 0, previous: 0, change: 0 },
        ordonnances: { current: 0, previous: 0, change: 0 },
      };
    }
  }
}
