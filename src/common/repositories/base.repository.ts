import {
  Repository,
  ObjectLiteral,
  FindOptionsWhere,
  FindOptionsOrder,
  DataSource,
  DeepPartial,
} from 'typeorm';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  PaginationQueryDto,
  PaginatedResponse,
} from '../dto/pagination-query.dto';

export interface BaseRepositoryInterface<T extends ObjectLiteral> {
  findById(id: number): Promise<T>;
  findByIdOptional(id: number): Promise<T | null>;
  save(entity: T): Promise<T>;
  update(id: number, updateData: DeepPartial<T>): Promise<T>;
  delete(id: number): Promise<void>;
  findPaginated(
    dto: PaginationQueryDto,
    options?: any,
  ): Promise<PaginatedResponse<T>>;
  count(where?: FindOptionsWhere<T>): Promise<number>;
}

@Injectable()
export abstract class BaseRepository<T extends ObjectLiteral>
  implements BaseRepositoryInterface<T>
{
  protected readonly logger = new Logger(this.constructor.name);

  constructor(
    protected readonly repository: Repository<T>,
    protected readonly dataSource: DataSource,
    protected readonly entityName: string,
  ) {}

  /**
   * Find entity by ID with error handling
   */
  async findById(id: number): Promise<T> {
    const entity = await this.repository.findOne({ where: { id } as any });

    if (!entity) {
      throw new NotFoundException(`${this.entityName} with ID ${id} not found`);
    }

    return entity;
  }

  /**
   * Find entity by ID without throwing error
   */
  async findByIdOptional(id: number): Promise<T | null> {
    return await this.repository.findOne({ where: { id } as any });
  }

  /**
   * Save entity with optimistic locking
   */
  async save(entity: T): Promise<T> {
    try {
      return await this.repository.save(entity);
    } catch (error) {
      this.logger.error(`Failed to save ${this.entityName}`, error);
      throw error;
    }
  }

  /**
   * Update entity by ID
   */
  async update(id: number, updateData: DeepPartial<T>): Promise<T> {
    const entity = await this.findById(id);

    Object.assign(entity, updateData);

    return await this.save(entity);
  }

  /**
   * Soft delete entity
   */
  async delete(id: number): Promise<void> {
    const entity = await this.findById(id);

    // If entity has isDeleted field, use soft delete
    if ('isDeleted' in entity) {
      (entity as any).isDeleted = true;
      await this.save(entity);
    } else {
      await this.repository.delete(id);
    }
  }

  /**
   * Find with pagination and advanced filtering
   */
  async findPaginated(
    dto: PaginationQueryDto,
    options: {
      relations?: string[];
      searchFields?: string[];
      where?: FindOptionsWhere<T>;
      orderBy?: FindOptionsOrder<T>;
    } = {},
  ): Promise<PaginatedResponse<T>> {
    const { page = 1, limit = 10, search, sort = 'DESC' } = dto;
    const offset = (page - 1) * limit;

    const qb = this.repository.createQueryBuilder('entity');

    // Add relations
    if (options.relations) {
      options.relations.forEach((relation) => {
        qb.leftJoinAndSelect(`entity.${relation}`, relation);
      });
    }

    // Add where conditions
    if (options.where) {
      Object.entries(options.where).forEach(([key, value], index) => {
        qb.andWhere(`entity.${key} = :value${index}`, {
          [`value${index}`]: value,
        });
      });
    }

    // Add search functionality
    if (search && options.searchFields) {
      const searchConditions = options.searchFields.map(
        (field, index) => `entity.${field} ILIKE :search${index}`,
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

    // Add ordering
    if (options.orderBy) {
      Object.entries(options.orderBy).forEach(([field, direction]) => {
        qb.addOrderBy(`entity.${field}`, direction);
      });
    } else {
      qb.orderBy('entity.createdAt', sort);
    }

    // Apply pagination
    qb.skip(offset).take(limit);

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
   * Count entities with conditions
   */
  async count(where?: FindOptionsWhere<T>): Promise<number> {
    const options: any = {};
    if (where) {
      options.where = where;
    }
    return await this.repository.count(options);
  }

  /**
   * Execute bulk operations efficiently
   */
  async bulkInsert(entities: Partial<T>[]): Promise<void> {
    if (entities.length === 0) return;

    const chunkSize = 100;
    const chunks = this.chunkArray(entities, chunkSize);

    for (const chunk of chunks) {
      await this.repository
        .createQueryBuilder()
        .insert()
        .values(chunk)
        .execute();
    }

    this.logger.log(
      `Bulk inserted ${entities.length} ${this.entityName} entities`,
    );
  }

  /**
   * Execute bulk update efficiently
   */
  async bulkUpdate(
    where: FindOptionsWhere<T>,
    updateData: Partial<T>,
  ): Promise<number> {
    const result = await this.repository
      .createQueryBuilder()
      .update()
      .set(updateData)
      .where(where)
      .execute();

    const affected = result.affected || 0;
    this.logger.log(`Bulk updated ${affected} ${this.entityName} entities`);

    return affected;
  }

  /**
   * Find entities with optimized joins
   */
  async findWithRelations(
    where?: FindOptionsWhere<T>,
    relations: string[] = [],
  ): Promise<T[]> {
    const qb = this.repository.createQueryBuilder('entity');

    // Add explicit joins
    relations.forEach((relation) => {
      qb.leftJoinAndSelect(`entity.${relation}`, relation);
    });

    if (where) {
      Object.entries(where).forEach(([key, value], index) => {
        qb.andWhere(`entity.${key} = :value${index}`, {
          [`value${index}`]: value,
        });
      });
    }

    return await qb.getMany();
  }

  /**
   * Execute transaction with rollback support
   */
  async executeTransaction<R>(
    operation: (manager: any) => Promise<R>,
  ): Promise<R> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const result = await operation(queryRunner.manager);
      await queryRunner.commitTransaction();
      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error('Transaction failed, rolled back', error);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Check if entity exists
   */
  async exists(where: FindOptionsWhere<T>): Promise<boolean> {
    const options: any = { where };
    const count = await this.repository.count(options);
    return count > 0;
  }

  /**
   * Find or create entity
   */
  async findOrCreate(
    where: FindOptionsWhere<T>,
    createData: Partial<T>,
  ): Promise<{ entity: T; created: boolean }> {
    const entity = await this.repository.findOne({ where });

    if (entity) {
      return { entity, created: false };
    }

    const combined = { ...where, ...createData } as DeepPartial<T>;
    const newEntity = this.repository.create(combined);
    const savedEntity = await this.save(newEntity);

    return { entity: savedEntity, created: true };
  }

  /**
   * Archive entity (soft delete with timestamp)
   */
  async archive(id: number): Promise<T> {
    const entity = await this.findById(id);

    if ('isArchived' in entity) {
      (entity as any).isArchived = true;
      (entity as any).archivedAt = new Date();
      return await this.save(entity);
    }

    throw new Error(`${this.entityName} does not support archiving`);
  }

  /**
   * Restore archived entity
   */
  async restore(id: number): Promise<T> {
    const entity = await this.findById(id);

    if ('isArchived' in entity) {
      (entity as any).isArchived = false;
      (entity as any).archivedAt = null;
      return await this.save(entity);
    }

    throw new Error(`${this.entityName} does not support restoration`);
  }

  /**
   * Utility method to chunk arrays
   */
  private chunkArray<U>(array: U[], size: number): U[][] {
    const chunks: U[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}
