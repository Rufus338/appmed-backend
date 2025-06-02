import { Repository, FindOptionsWhere, DeepPartial, ObjectLiteral, FindOptionsOrder } from 'typeorm';
import { NotFoundException, BadRequestException, Logger, InternalServerErrorException } from '@nestjs/common';
import { AppLogger } from '../logger/logger.service';
import { PaginationQueryDto, SortOrder } from '../dto/pagination-query.dto';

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
    const entity = await this.repository.findOne({
      where: { id } as unknown as FindOptionsWhere<T>,
    });

    if (!entity) {
      this.logger.error(`${this.entityName} with id ${id} not found`, 'EntityNotFound');
      throw new NotFoundException(`${this.entityName} not found`);
    }

    return entity;
  }

  /**
   * Crée une nouvelle entité
   * @throws BadRequestException si la création échoue
   */
  async create(createDto: DeepPartial<T>): Promise<T> {
    try {
      const entity = this.repository.create(createDto);
      const saved = await this.repository.save(entity);
      this.logger.log(`Created ${this.entityName} with id ${saved['id']}`);
      return saved;
    } catch (error: unknown) {
      const trace = error instanceof Error ? error.stack || error.message : 'Unknown error';
      this.logger.error(`Error creating ${this.entityName}`, trace);
      throw new BadRequestException(`Error creating ${this.entityName}`);
    }
  }

  /**
   * Met à jour une entité existante
   * @throws NotFoundException si l'entité n'existe pas
   * @throws BadRequestException si la mise à jour échoue
   */
  async update(id: number, updateDto: DeepPartial<T>): Promise<T> {
    const entity = await this.findOneById(id);

    try {
      const updated = await this.repository.save({
        ...entity,
        ...updateDto,
      });
      this.logger.log(`Updated ${this.entityName} with id ${id}`);
      return updated;
    } catch (error: unknown) {
      const trace = error instanceof Error ? error.stack || error.message : 'Unknown error';
      this.logger.error(`Error updating ${this.entityName}`, trace);
      throw new BadRequestException(`Error updating ${this.entityName}`);
    }
  }

  /**
   * Supprime une entité
   * @throws NotFoundException si l'entité n'existe pas
   */
  async remove(id: number): Promise<void> {
    const entity = await this.findOneById(id);

    try {
      await this.repository.remove(entity);
      this.logger.log(`Removed ${this.entityName} with id ${id}`);
    } catch (error: unknown) {
      const trace = error instanceof Error ? error.stack || error.message : 'Unknown error';
      this.logger.error(`Error removing ${this.entityName}`, trace);
      throw new BadRequestException(`Error removing ${this.entityName}`);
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
      });
    } catch (error: unknown) {
      const trace = error instanceof Error ? error.stack || error.message : 'Unknown error';
      this.logger.error(`Error fetching ${this.entityName} list`, trace);
      throw new BadRequestException(`Error fetching ${this.entityName} list`);
    }
  }

  protected async paginate(
    options: {
      where?: FindOptionsWhere<T>;
      order?: FindOptionsOrder<T>;
      relations?: string[];
      select?: (keyof T)[];
    },
    paginationQuery: PaginationQueryDto,
  ) {
    const { page = 1, limit = 10 } = paginationQuery;
    const skip = (page - 1) * limit;

    try {
      const [items, total] = await this.repository.findAndCount({
        ...options,
        skip,
        take: limit,
      });

      return {
        items,
        meta: {
          total,
          page,
          limit,
        },
      };
    } catch (error) {
      this.logger.error(
        `Error during pagination: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  protected buildOrder<K extends keyof T>(
    defaultSortField: K,
    sort: SortOrder = SortOrder.DESC,
  ): FindOptionsOrder<T> {
    return {
      [defaultSortField]: sort,
    } as FindOptionsOrder<T>;
  }

  protected buildWhere(
    conditions: Partial<Record<keyof T, any>>,
  ): FindOptionsWhere<T> {
    return Object.entries(conditions).reduce((acc, [key, value]) => {
      if (value !== undefined && value !== null) {
        acc[key] = value;
      }
      return acc;
    }, {} as FindOptionsWhere<T>);
  }

  protected async handlePaginationError(error: Error) {
    this.logger.error(
      'BaseService',
      `Error during pagination: ${error.message}`,
      error.stack,
    );
    throw new InternalServerErrorException('Error during pagination');
  }

  protected buildWhereClause(filters: Record<string, any>): FindOptionsWhere<T> {
    return Object.entries(filters).reduce((acc, [key, value]) => {
      if (value !== undefined && value !== null) {
        acc[key as keyof T] = value;
      }
      return acc;
    }, {} as FindOptionsWhere<T>);
  }
} 