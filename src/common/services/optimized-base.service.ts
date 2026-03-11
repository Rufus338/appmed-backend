import { Logger } from '@nestjs/common';
import {
  Repository,
  ObjectLiteral,
  SelectQueryBuilder,
  FindOptionsWhere,
  FindOptionsOrder,
} from 'typeorm';
import {
  PaginationQueryDto,
  PaginatedResponse,
} from '../dto/pagination-query.dto';

export abstract class OptimizedBaseService<T extends ObjectLiteral> {
  protected constructor(
    protected readonly repository: Repository<T>,
    protected readonly logger: Logger,
    protected readonly entityName: string,
  ) {}

  /**
   * Optimized findOne with explicit relations to avoid N+1
   */
  async findOneOptimized(
    id: number,
    relations: string[] = [],
    selectFields?: (keyof T)[],
  ): Promise<T> {
    const qb = this.repository.createQueryBuilder(
      this.entityName.toLowerCase(),
    );

    if (selectFields) {
      const fields = selectFields.map(
        (field) => `${this.entityName.toLowerCase()}.${String(field)}`,
      );
      qb.select(fields);
    }

    // Add explicit joins instead of using relations option
    relations.forEach((relation, index) => {
      const alias = `${relation}_${index}`;
      qb.leftJoinAndSelect(
        `${this.entityName.toLowerCase()}.${relation}`,
        alias,
      );
    });

    qb.where(`${this.entityName.toLowerCase()}.id = :id`, { id });

    const result = await qb.getOne();
    if (!result) {
      throw new Error(`${this.entityName} with ID ${id} not found`);
    }

    return result;
  }

  /**
   * Optimized pagination with explicit joins and field selection
   */
  async findPaginatedOptimized(
    dto: PaginationQueryDto,
    options: {
      relations?: string[];
      selectFields?: (keyof T)[];
      searchFields?: (keyof T)[];
      whereConditions?: FindOptionsWhere<T>;
      customOrderBy?: Record<string, 'ASC' | 'DESC'>;
    } = {},
  ): Promise<PaginatedResponse<T>> {
    const { page = 1, limit = 10, search, sort = 'DESC' } = dto;
    const offset = (page - 1) * limit;

    const qb = this.repository.createQueryBuilder(
      this.entityName.toLowerCase(),
    );

    // Optimize field selection
    if (options.selectFields) {
      const fields = options.selectFields.map(
        (field) => `${this.entityName.toLowerCase()}.${String(field)}`,
      );
      qb.select(fields);
    }

    // Add explicit joins for relations to avoid N+1
    if (options.relations) {
      options.relations.forEach((relation, index) => {
        const alias = `${relation}_${index}`;
        qb.leftJoinAndSelect(
          `${this.entityName.toLowerCase()}.${relation}`,
          alias,
        );
      });
    }

    // Apply where conditions
    if (options.whereConditions) {
      Object.entries(options.whereConditions).forEach(
        ([field, value], index) => {
          qb.andWhere(
            `${this.entityName.toLowerCase()}.${field} = :value${index}`,
            { [`value${index}`]: value },
          );
        },
      );
    }

    // Apply search across multiple fields
    if (search && options.searchFields) {
      const searchConditions = options.searchFields.map(
        (field, index) =>
          `${this.entityName.toLowerCase()}.${String(field)} ILIKE :search${index}`,
      );
      qb.andWhere(
        `(${searchConditions.join(' OR ')})`,
        Object.fromEntries(
          options.searchFields.map((_, index) => [
            `search${index}`,
            `%${search}%`,
          ]),
        ),
      );
    }

    // Apply custom ordering or default
    if (options.customOrderBy) {
      Object.entries(options.customOrderBy).forEach(([field, direction]) => {
        qb.addOrderBy(`${this.entityName.toLowerCase()}.${field}`, direction);
      });
    } else {
      qb.orderBy(`${this.entityName.toLowerCase()}.createdAt`, sort);
    }

    // Apply pagination
    qb.skip(offset).take(limit);

    // Execute query with count
    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Bulk operations for better performance
   */
  async createMany(entities: Partial<T>[]): Promise<T[]> {
    const startTime = Date.now();

    try {
      // Use insert instead of save for better performance
      const result = await this.repository
        .createQueryBuilder()
        .insert()
        .into(this.repository.target)
        .values(entities)
        .returning('*')
        .execute();

      const duration = Date.now() - startTime;
      this.logger.log(
        `Bulk created ${entities.length} ${this.entityName} entities in ${duration}ms`,
      );

      return result.generatedMaps as T[];
    } catch (error) {
      this.logger.error(
        `Failed to bulk create ${this.entityName} entities`,
        error,
      );
      throw error;
    }
  }

  /**
   * Bulk update with optimized query
   */
  async updateMany(
    whereCondition: FindOptionsWhere<T>,
    updateData: Partial<T>,
  ): Promise<number> {
    const startTime = Date.now();

    try {
      const result = await this.repository
        .createQueryBuilder()
        .update()
        .set(updateData)
        .where(whereCondition)
        .execute();

      const duration = Date.now() - startTime;
      this.logger.log(
        `Bulk updated ${result.affected} ${this.entityName} entities in ${duration}ms`,
      );

      return result.affected || 0;
    } catch (error) {
      this.logger.error(
        `Failed to bulk update ${this.entityName} entities`,
        error,
      );
      throw error;
    }
  }

  /**
   * Optimized count with conditions
   */
  async countOptimized(whereConditions?: FindOptionsWhere<T>): Promise<number> {
    const qb = this.repository.createQueryBuilder(
      this.entityName.toLowerCase(),
    );

    if (whereConditions) {
      Object.entries(whereConditions).forEach(([field, value], index) => {
        qb.andWhere(
          `${this.entityName.toLowerCase()}.${field} = :value${index}`,
          { [`value${index}`]: value },
        );
      });
    }

    return await qb.getCount();
  }

  /**
   * Raw query execution for complex operations
   */
  async executeRawQuery<R = any>(
    query: string,
    parameters?: any[],
  ): Promise<R[]> {
    const startTime = Date.now();

    try {
      const result = await this.repository.query(query, parameters);
      const duration = Date.now() - startTime;

      this.logger.debug(`Raw query executed in ${duration}ms`);
      return result;
    } catch (error) {
      this.logger.error('Raw query failed', { query, parameters, error });
      throw error;
    }
  }

  /**
   * Optimized aggregation queries
   */
  async getAggregatedData(
    groupBy: keyof T,
    aggregations: {
      count?: boolean;
      sum?: (keyof T)[];
      avg?: (keyof T)[];
      min?: (keyof T)[];
      max?: (keyof T)[];
    },
    whereConditions?: FindOptionsWhere<T>,
  ): Promise<any[]> {
    const qb = this.repository.createQueryBuilder(
      this.entityName.toLowerCase(),
    );

    // Group by field
    qb.groupBy(`${this.entityName.toLowerCase()}.${String(groupBy)}`);

    // Select group by field
    qb.select(
      `${this.entityName.toLowerCase()}.${String(groupBy)}`,
      'groupField',
    );

    // Add aggregations
    if (aggregations.count) {
      qb.addSelect('COUNT(*)', 'count');
    }

    if (aggregations.sum) {
      aggregations.sum.forEach((field) => {
        qb.addSelect(
          `SUM(${this.entityName.toLowerCase()}.${String(field)})`,
          `sum_${String(field)}`,
        );
      });
    }

    if (aggregations.avg) {
      aggregations.avg.forEach((field) => {
        qb.addSelect(
          `AVG(${this.entityName.toLowerCase()}.${String(field)})`,
          `avg_${String(field)}`,
        );
      });
    }

    if (aggregations.min) {
      aggregations.min.forEach((field) => {
        qb.addSelect(
          `MIN(${this.entityName.toLowerCase()}.${String(field)})`,
          `min_${String(field)}`,
        );
      });
    }

    if (aggregations.max) {
      aggregations.max.forEach((field) => {
        qb.addSelect(
          `MAX(${this.entityName.toLowerCase()}.${String(field)})`,
          `max_${String(field)}`,
        );
      });
    }

    // Apply where conditions
    if (whereConditions) {
      Object.entries(whereConditions).forEach(([field, value], index) => {
        qb.andWhere(
          `${this.entityName.toLowerCase()}.${field} = :value${index}`,
          { [`value${index}`]: value },
        );
      });
    }

    return await qb.getRawMany();
  }

  /**
   * Cache-friendly exists check
   */
  async existsOptimized(
    whereConditions: FindOptionsWhere<T>,
  ): Promise<boolean> {
    const count = await this.repository
      .createQueryBuilder(this.entityName.toLowerCase())
      .select('1')
      .where(whereConditions)
      .limit(1)
      .getCount();

    return count > 0;
  }

  /**
   * Memory-efficient batch processing
   */
  async processBatch<R>(
    batchSize: number = 1000,
    processor: (batch: T[]) => Promise<R[]>,
    whereConditions?: FindOptionsWhere<T>,
  ): Promise<R[]> {
    const results: R[] = [];
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      const qb = this.repository
        .createQueryBuilder(this.entityName.toLowerCase())
        .skip(offset)
        .take(batchSize);

      if (whereConditions) {
        qb.where(whereConditions);
      }

      const batch = await qb.getMany();

      if (batch.length === 0) {
        hasMore = false;
        break;
      }

      const batchResults = await processor(batch);
      results.push(...batchResults);

      offset += batchSize;
      hasMore = batch.length === batchSize;

      // Log progress for long operations
      if (offset % (batchSize * 10) === 0) {
        this.logger.log(`Processed ${offset} ${this.entityName} entities`);
      }
    }

    return results;
  }
}
