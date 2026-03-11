import {
  Repository,
  FindOptionsWhere,
  DeepPartial,
  ObjectLiteral,
  FindOptionsOrder,
} from 'typeorm';
import {
  NotFoundException,
  BadRequestException,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { AppLogger } from '../logger/logger.service';
import {
  PaginationQueryDto,
  SortOrder,
  PaginatedResponse,
} from '../dto/pagination-query.dto';

/**
 * Service de base abstrait fournissant les opérations CRUD communes
 * et une gestion standardisée des erreurs
 */
export abstract class BaseService<T extends ObjectLiteral> {
  protected constructor(
    protected readonly repository: Repository<T>,
    protected readonly logger: Logger,
    protected readonly entityName: string,
  ) {}

  /**
   * Trouve une entité par son ID
   * @throws NotFoundException si l'entité n'existe pas
   */
  async findOneById(id: number): Promise<T> {
    try {
      const entity = await this.repository.findOne({ where: { id } as any });

      if (!entity) {
        throw new BadRequestException(
          `${this.entityName} with id ${id} not found`,
        );
      }

      return entity;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;

      this.logger.error(`Error finding ${this.entityName} by ID`, error);
      throw new InternalServerErrorException(
        `Error finding ${this.entityName}`,
      );
    }
  }

  /**
   * Crée une nouvelle entité
   * @throws BadRequestException si la création échoue
   */
  async create(createDto: DeepPartial<T>): Promise<T> {
    try {
      const entity = this.repository.create(createDto);
      return await this.repository.save(entity);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `Failed to create ${this.entityName}: ${errorMessage}`,
        errorStack,
      );
      throw error;
    }
  }

  /**
   * Met à jour une entité existante
   * @throws NotFoundException si l'entité n'existe pas
   * @throws BadRequestException si la mise à jour échoue
   */
  async update(id: number, updateDto: DeepPartial<T>): Promise<T> {
    try {
      const entity = await this.findOneById(id);

      // Apply updates
      Object.assign(entity, updateDto);

      // Save and return updated entity
      return await this.repository.save(entity);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;

      this.logger.error(`Error updating ${this.entityName}`, error);
      throw new InternalServerErrorException(
        `Error updating ${this.entityName}`,
      );
    }
  }

  /**
   * Supprime une entité
   * @throws NotFoundException si l'entité n'existe pas
   */
  async remove(id: number): Promise<void> {
    try {
      const entity = await this.findOneById(id);
      await this.repository.remove(entity);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;

      this.logger.error(`Error removing ${this.entityName}`, error);
      throw new InternalServerErrorException(
        `Error removing ${this.entityName}`,
      );
    }
  }

  /**
   * Trouve toutes les entités avec pagination
   */
  async findAll(page = 1, limit = 10): Promise<[T[], number]> {
    try {
      return await this.repository.findAndCount({
        skip: (page - 1) * limit,
        take: limit,
        order: { createdAt: 'DESC' } as any,
      });
    } catch (error) {
      this.logger.error(`Error finding all ${this.entityName}`, error);
      throw new InternalServerErrorException(
        `Error finding ${this.entityName} list`,
      );
    }
  }

  /**
   * Paginate entities with sorting and filtering
   */
  protected async paginate(
    options: {
      where?: FindOptionsWhere<T>;
      order?: FindOptionsOrder<T>;
      relations?: string[];
      select?: (keyof T)[];
    },
    paginationQuery: PaginationQueryDto,
  ) {
    try {
      const { page = 1, limit = 10, sort = SortOrder.DESC } = paginationQuery;
      const skip = (page - 1) * limit;

      const findOptions: any = {
        order: options.order || this.buildOrder('createdAt' as any, sort),
        skip,
        take: limit,
      };

      if (options.where) {
        findOptions.where = options.where;
      }
      if (options.relations) {
        findOptions.relations = options.relations;
      }
      if (options.select) {
        findOptions.select = options.select as any;
      }

      const [data, total] = await this.repository.findAndCount(findOptions);

      return {
        data,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error(
        'BaseService',
        `Error during pagination: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      throw new InternalServerErrorException('Error during pagination');
    }
  }

  /**
   * Build order object for sorting
   */
  protected buildOrder<K extends keyof T>(
    defaultSortField: K,
    sort: SortOrder = SortOrder.DESC,
  ): FindOptionsOrder<T> {
    return { [defaultSortField]: sort } as FindOptionsOrder<T>;
  }

  /**
   * Build where clause for filtering
   */
  protected buildWhere(
    conditions: Partial<Record<keyof T, any>>,
  ): FindOptionsWhere<T> {
    return conditions as FindOptionsWhere<T>;
  }

  /**
   * Handle pagination errors
   */
  protected async handlePaginationError(error: Error) {
    this.logger.error('Pagination error', error);
    throw new InternalServerErrorException(
      'Error processing pagination request',
    );
  }

  /**
   * Build where clause from filters
   */
  protected buildWhereClause(
    filters: Record<string, any>,
  ): FindOptionsWhere<T> {
    const whereClause = {} as Record<string, any>;

    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        whereClause[key] = value;
      }
    });

    return whereClause as FindOptionsWhere<T>;
  }
}
