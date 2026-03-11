import { Repository, FindOptionsWhere, DeepPartial, ObjectLiteral, FindOptionsOrder } from 'typeorm';
import { Logger, NotFoundException } from '@nestjs/common';
import { IRepository, ISearchableRepository, ICachedRepository } from '../../domain/interfaces';
import { RedisCacheService } from '../../../cache/redis-cache.service';

/**
 * Repository de base implémentant l'architecture hexagonale
 * Fournit les opérations CRUD communes avec cache intégré
 */
export abstract class BaseRepository<T extends ObjectLiteral> 
  implements IRepository<T>, ISearchableRepository<T>, ICachedRepository<T> {
  
  protected constructor(
    protected readonly repository: Repository<T>,
    protected readonly logger: Logger,
    protected readonly entityName: string,
    protected readonly cacheService: RedisCacheService,
  ) {}

  /**
   * Génère une clé de cache pour une entité
   */
  protected getCacheKey(id: number): string {
    return `${this.entityName}:${id}`;
  }

  /**
   * Génère une clé de cache pour une liste
   */
  protected getListCacheKey(page: number, limit: number): string {
    return `${this.entityName}:list:${page}:${limit}`;
  }

  /**
   * Génère une clé de cache pour une recherche
   */
  protected getSearchCacheKey(criteria: Record<string, any>): string {
    const criteriaString = JSON.stringify(criteria);
    return `${this.entityName}:search:${Buffer.from(criteriaString).toString('base64')}`;
  }

  async findById(id: number): Promise<T | null> {
    try {
      return await this.repository.findOne({ where: { id } as unknown as FindOptionsWhere<T> });
    } catch (error) {
      this.logger.error(`Erreur lors de la recherche de ${this.entityName} par ID ${id}:`, error);
      throw error;
    }
  }

  async findByIdWithCache(id: number): Promise<T | null> {
    const cacheKey = this.getCacheKey(id);
    
    try {
      // Essayer de récupérer du cache
      const cached = await this.cacheService.get<T>(cacheKey);
      if (cached) {
        this.logger.debug(`Cache HIT pour ${this.entityName} ${id}`);
        return cached;
      }

      // Récupérer de la base de données
      const entity = await this.findById(id);
      if (entity) {
        // Mettre en cache
        await this.cacheService.set(cacheKey, entity, { ttl: 300 }); // 5 minutes
        this.logger.debug(`Cache MISS pour ${this.entityName} ${id}, mis en cache`);
      }

      return entity;
    } catch (error) {
      this.logger.error(`Erreur lors de la recherche avec cache de ${this.entityName} ${id}:`, error);
      return null;
    }
  }

  async findAll(): Promise<T[]> {
    try {
      return await this.repository.find();
    } catch (error) {
      this.logger.error(`Erreur lors de la récupération de tous les ${this.entityName}:`, error);
      throw error;
    }
  }

  async findWithPagination(page: number, limit: number): Promise<{ data: T[]; total: number }> {
    const cacheKey = this.getListCacheKey(page, limit);
    
    try {
      // Essayer de récupérer du cache
      const cached = await this.cacheService.get<{ data: T[]; total: number }>(cacheKey);
      if (cached) {
        this.logger.debug(`Cache HIT pour liste ${this.entityName} page ${page}`);
        return cached;
      }

      // Récupérer de la base de données
      const [data, total] = await this.repository.findAndCount({
        skip: (page - 1) * limit,
        take: limit,
      });

      const result = { data, total };
      
      // Mettre en cache
      await this.cacheService.set(cacheKey, result, { ttl: 180 }); // 3 minutes
      this.logger.debug(`Cache MISS pour liste ${this.entityName} page ${page}, mis en cache`);

      return result;
    } catch (error) {
      this.logger.error(`Erreur lors de la pagination des ${this.entityName}:`, error);
      throw error;
    }
  }

  async create(entity: Partial<T>): Promise<T> {
    try {
      const created = await this.repository.save(entity as DeepPartial<T>);
      this.logger.log(`${this.entityName} créé avec succès: ${created['id']}`);
      
      // Invalider les caches de liste
      await this.invalidateListCache();
      
      return created;
    } catch (error) {
      this.logger.error(`Erreur lors de la création de ${this.entityName}:`, error);
      throw error;
    }
  }

  async update(id: number, entity: Partial<T>): Promise<T> {
    try {
      const existing = await this.findById(id);
      if (!existing) {
        throw new NotFoundException(`${this.entityName} avec l'ID ${id} non trouvé`);
      }

      await this.repository.update(id, entity as unknown as any);
      const updated = await this.findById(id);
      
      // Invalider les caches
      await this.invalidateCache(id);
      await this.invalidateListCache();
      
      this.logger.log(`${this.entityName} ${id} mis à jour avec succès`);
      return updated!;
    } catch (error) {
      this.logger.error(`Erreur lors de la mise à jour de ${this.entityName} ${id}:`, error);
      throw error;
    }
  }

  async delete(id: number): Promise<boolean> {
    try {
      const existing = await this.findById(id);
      if (!existing) {
        return false;
      }

      await this.repository.delete(id);
      
      // Invalider les caches
      await this.invalidateCache(id);
      await this.invalidateListCache();
      
      this.logger.log(`${this.entityName} ${id} supprimé avec succès`);
      return true;
    } catch (error) {
      this.logger.error(`Erreur lors de la suppression de ${this.entityName} ${id}:`, error);
      throw error;
    }
  }

  async exists(id: number): Promise<boolean> {
    try {
      const count = await this.repository.count({ where: { id } as unknown as FindOptionsWhere<T> });
      return count > 0;
    } catch (error) {
      this.logger.error(`Erreur lors de la vérification d'existence de ${this.entityName} ${id}:`, error);
      return false;
    }
  }

  async count(): Promise<number> {
    try {
      return await this.repository.count();
    } catch (error) {
      this.logger.error(`Erreur lors du comptage des ${this.entityName}:`, error);
      throw error;
    }
  }

  async search(criteria: Record<string, any>): Promise<T[]> {
    const cacheKey = this.getSearchCacheKey(criteria);
    
    try {
      // Essayer de récupérer du cache
      const cached = await this.cacheService.get<T[]>(cacheKey);
      if (cached) {
        this.logger.debug(`Cache HIT pour recherche ${this.entityName}`);
        return cached;
      }

      // Rechercher dans la base de données
      const results = await this.repository.find({ where: criteria as FindOptionsWhere<T> });
      
      // Mettre en cache
      await this.cacheService.set(cacheKey, results, { ttl: 300 }); // 5 minutes
      this.logger.debug(`Cache MISS pour recherche ${this.entityName}, mis en cache`);

      return results;
    } catch (error) {
      this.logger.error(`Erreur lors de la recherche de ${this.entityName}:`, error);
      throw error;
    }
  }

  async findWithFilters(
    filters: Record<string, any>,
    sort?: Record<string, 'ASC' | 'DESC'>,
    page?: number,
    limit?: number
  ): Promise<{ data: T[]; total: number }> {
    try {
      const queryBuilder = this.repository.createQueryBuilder(this.entityName.toLowerCase());

      // Appliquer les filtres
      Object.entries(filters).forEach(([key, value], index) => {
        if (value !== undefined && value !== null) {
          if (index === 0) {
            queryBuilder.where(`${this.entityName.toLowerCase()}.${key} = :${key}`, { [key]: value });
          } else {
            queryBuilder.andWhere(`${this.entityName.toLowerCase()}.${key} = :${key}`, { [key]: value });
          }
        }
      });

      // Appliquer le tri
      if (sort) {
        Object.entries(sort).forEach(([key, order]) => {
          queryBuilder.addOrderBy(`${this.entityName.toLowerCase()}.${key}`, order);
        });
      }

      // Appliquer la pagination
      if (page && limit) {
        queryBuilder.skip((page - 1) * limit).take(limit);
      }

      const [data, total] = await queryBuilder.getManyAndCount();
      return { data, total };
    } catch (error) {
      this.logger.error(`Erreur lors de la recherche avec filtres de ${this.entityName}:`, error);
      throw error;
    }
  }

  async invalidateCache(id: number): Promise<void> {
    try {
      const cacheKey = this.getCacheKey(id);
      await this.cacheService.del(cacheKey);
      this.logger.debug(`Cache invalidé pour ${this.entityName} ${id}`);
    } catch (error) {
      this.logger.error(`Erreur lors de l'invalidation du cache pour ${this.entityName} ${id}:`, error);
    }
  }

  async invalidateAllCache(): Promise<void> {
    try {
      const pattern = `${this.entityName}:*`;
      await this.cacheService.delPattern(pattern);
      this.logger.debug(`Tout le cache invalidé pour ${this.entityName}`);
    } catch (error) {
      this.logger.error(`Erreur lors de l'invalidation de tout le cache pour ${this.entityName}:`, error);
    }
  }

  private async invalidateListCache(): Promise<void> {
    try {
      const pattern = `${this.entityName}:list:*`;
      await this.cacheService.delPattern(pattern);
      this.logger.debug(`Cache de liste invalidé pour ${this.entityName}`);
    } catch (error) {
      this.logger.error(`Erreur lors de l'invalidation du cache de liste pour ${this.entityName}:`, error);
    }
  }
} 