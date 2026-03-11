import { Injectable, Logger } from '@nestjs/common';
import { Repository, SelectQueryBuilder } from 'typeorm';

export interface QueryOptions {
  includeRelations?: string[];
  selectFields?: string[];
  whereConditions?: Record<string, any>;
  orderBy?: Record<string, 'ASC' | 'DESC'>;
  limit?: number;
  offset?: number;
}

@Injectable()
export class QueryOptimizerService {
  private readonly logger = new Logger(QueryOptimizerService.name);

  /**
   * Optimise une requête avec des jointures explicites pour éviter N+1
   */
  optimizeQuery<T extends object>(
    repository: Repository<T>,
    options: QueryOptions = {},
  ): SelectQueryBuilder<T> {
    const queryBuilder = repository.createQueryBuilder('entity');

    // Sélection des champs spécifiques si demandé
    if (options.selectFields && options.selectFields.length > 0) {
      const selectFields = options.selectFields.map(field => `entity.${field}`);
      queryBuilder.select(selectFields);
    }

    // Ajout des relations avec jointures explicites
    if (options.includeRelations && options.includeRelations.length > 0) {
      options.includeRelations.forEach((relation, index) => {
        const alias = `relation${index}`;
        queryBuilder.leftJoinAndSelect(`entity.${relation}`, alias);
      });
    }

    // Conditions WHERE
    if (options.whereConditions) {
      Object.entries(options.whereConditions).forEach(([key, value], index) => {
        const paramName = `param${index}`;
        queryBuilder.andWhere(`entity.${key} = :${paramName}`, { [paramName]: value });
      });
    }

    // Tri
    if (options.orderBy) {
      Object.entries(options.orderBy).forEach(([field, direction]) => {
        queryBuilder.addOrderBy(`entity.${field}`, direction);
      });
    }

    // Pagination
    if (options.limit) {
      queryBuilder.limit(options.limit);
    }
    if (options.offset) {
      queryBuilder.offset(options.offset);
    }

    return queryBuilder;
  }

  /**
   * Optimise les requêtes de patients avec toutes les relations nécessaires
   */
  optimizePatientQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.consultations', 'consultation')
      .leftJoinAndSelect('patient.hospitalizations', 'hospitalization')
      .leftJoinAndSelect('patient.examens', 'examen')
      .leftJoinAndSelect('patient.dossierMedical', 'dossier')
      .leftJoinAndSelect('consultation.ordonnances', 'ordonnance')
      .leftJoinAndSelect('consultation.staff', 'staff')
      .leftJoinAndSelect('staff.department', 'department')
      .where('patient.deletedAt IS NULL')
      .orderBy('patient.createdAt', 'DESC');
  }

  /**
   * Optimise les requêtes de consultations avec relations
   */
  optimizeConsultationQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .leftJoinAndSelect('consultation.staff', 'staff')
      .leftJoinAndSelect('consultation.ordonnances', 'ordonnance')
      .leftJoinAndSelect('consultation.examens', 'examen')
      .leftJoinAndSelect('staff.department', 'department')
      .where('consultation.deletedAt IS NULL')
      .orderBy('consultation.dateConsultation', 'DESC');
  }

  /**
   * Optimise les requêtes d'hospitalisation
   */
  optimizeHospitalizationQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('hospitalization')
      .leftJoinAndSelect('hospitalization.patient', 'patient')
      .leftJoinAndSelect('hospitalization.staff', 'staff')
      .leftJoinAndSelect('hospitalization.followups', 'followup')
      .leftJoinAndSelect('staff.department', 'department')
      .where('hospitalization.deletedAt IS NULL')
      .orderBy('hospitalization.dateEntree', 'DESC');
  }

  /**
   * Optimise les requêtes d'examens
   */
  optimizeExamenQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('examen')
      .leftJoinAndSelect('examen.patient', 'patient')
      .leftJoinAndSelect('examen.consultation', 'consultation')
      .leftJoinAndSelect('consultation.staff', 'staff')
      .where('examen.deletedAt IS NULL')
      .orderBy('examen.dateExamen', 'DESC');
  }

  /**
   * Optimise les requêtes d'ordonnances
   */
  optimizeOrdonnanceQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('ordonnance')
      .leftJoinAndSelect('ordonnance.consultation', 'consultation')
      .leftJoinAndSelect('ordonnance.patient', 'patient')
      .leftJoinAndSelect('consultation.staff', 'staff')
      .leftJoinAndSelect('ordonnance.medicaments', 'medicament')
      .where('ordonnance.deletedAt IS NULL')
      .orderBy('ordonnance.createdAt', 'DESC');
  }

  /**
   * Optimise les requêtes de staff
   */
  optimizeStaffQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('staff')
      .leftJoinAndSelect('staff.department', 'department')
      .leftJoinAndSelect('staff.user', 'user')
      .where('staff.deletedAt IS NULL')
      .orderBy('staff.createdAt', 'DESC');
  }

  /**
   * Optimise les requêtes d'audit
   */
  optimizeAuditQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('audit')
      .leftJoinAndSelect('audit.user', 'user')
      .leftJoinAndSelect('audit.staff', 'staff')
      .orderBy('audit.timestamp', 'DESC');
  }

  /**
   * Optimise les requêtes de dashboard avec agrégations
   */
  optimizeDashboardQuery(repository: Repository<any>) {
    return repository
      .createQueryBuilder('entity')
      .select([
        'COUNT(*) as total',
        'DATE(entity.createdAt) as date',
        'entity.status as status'
      ])
      .groupBy('DATE(entity.createdAt), entity.status')
      .orderBy('date', 'DESC');
  }

  /**
   * Optimise les requêtes de recherche avec full-text search
   */
  optimizeSearchQuery(repository: Repository<any>, searchTerm: string, entityType: string) {
    const queryBuilder = repository.createQueryBuilder('entity');

    switch (entityType) {
      case 'patient':
        queryBuilder
          .leftJoinAndSelect('entity.consultations', 'consultation')
          .where(`
            entity.firstName ILIKE :searchTerm OR 
            entity.lastName ILIKE :searchTerm OR 
            entity.phone ILIKE :searchTerm OR
            entity.email ILIKE :searchTerm
          `, { searchTerm: `%${searchTerm}%` });
        break;

      case 'consultation':
        queryBuilder
          .leftJoinAndSelect('entity.patient', 'patient')
          .leftJoinAndSelect('entity.staff', 'staff')
          .where(`
            patient.firstName ILIKE :searchTerm OR 
            patient.lastName ILIKE :searchTerm OR
            entity.diagnostic ILIKE :searchTerm
          `, { searchTerm: `%${searchTerm}%` });
        break;

      case 'staff':
        queryBuilder
          .leftJoinAndSelect('entity.department', 'department')
          .where(`
            entity.firstName ILIKE :searchTerm OR 
            entity.lastName ILIKE :searchTerm OR
            entity.email ILIKE :searchTerm OR
            department.name ILIKE :searchTerm
          `, { searchTerm: `%${searchTerm}%` });
        break;

      default:
        queryBuilder.where('entity.id = :searchTerm', { searchTerm });
    }

    return queryBuilder;
  }

  /**
   * Optimise les requêtes de statistiques avec cache
   */
  async getCachedStats<T extends object>(
    repository: Repository<T>,
    cacheKey: string,
    queryFn: () => SelectQueryBuilder<T>,
    cacheService: any,
    ttl: number = 300, // 5 minutes par défaut
  ): Promise<any> {
    // Vérifier le cache d'abord
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      this.logger.debug(`Cache hit pour ${cacheKey}`);
      return cached;
    }

    // Exécuter la requête
    const query = queryFn();
    const result = await query.getRawMany();

    // Mettre en cache
    await cacheService.set(cacheKey, result, ttl);
    this.logger.debug(`Cache miss pour ${cacheKey}, résultat mis en cache`);

    return result;
  }

  /**
   * Détecte les requêtes N+1 potentielles
   */
  detectNPlusOneQueries(queryBuilder: SelectQueryBuilder<any>): string[] {
    const warnings: string[] = [];
    const query = queryBuilder.getQuery();

    // Détecter les patterns N+1 courants
    if (query.includes('SELECT') && !query.includes('LEFT JOIN') && query.includes('WHERE')) {
      warnings.push('Requête potentiellement N+1 détectée - considérez ajouter des jointures');
    }

    if (query.includes('IN (') && query.includes('SELECT')) {
      warnings.push('Sous-requête IN détectée - considérez une jointure LEFT JOIN');
    }

    if (query.includes('EXISTS') && query.includes('SELECT')) {
      warnings.push('Sous-requête EXISTS détectée - considérez une jointure LEFT JOIN');
    }

    return warnings;
  }

  /**
   * Log les performances de requête
   */
  async logQueryPerformance<T extends object>(
    queryBuilder: SelectQueryBuilder<T>,
    operation: string,
  ): Promise<T[]> {
    const startTime = Date.now();
    
    try {
      const result = await queryBuilder.getMany();
      const duration = Date.now() - startTime;
      
      if (duration > 1000) {
        this.logger.warn(`Requête lente détectée: ${operation} - ${duration}ms`);
      } else {
        this.logger.debug(`Requête ${operation} exécutée en ${duration}ms`);
      }

      // Détecter les problèmes N+1
      const warnings = this.detectNPlusOneQueries(queryBuilder);
      if (warnings.length > 0) {
        this.logger.warn(`Problèmes potentiels N+1 pour ${operation}: ${warnings.join(', ')}`);
      }

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error(`Erreur requête ${operation} après ${duration}ms:`, error);
      throw error;
    }
  }
} 