import { Repository, SelectQueryBuilder, ObjectLiteral } from 'typeorm';
import { Logger } from '@nestjs/common';
import {
  PaginationQueryDto,
  PaginatedResponse,
} from '../dto/pagination-query.dto';

export interface PaginationOptions {
  defaultLimit?: number;
  maxLimit?: number;
  defaultSortField?: string;
  defaultSortOrder?: 'ASC' | 'DESC';
}

export abstract class PaginationService<T extends ObjectLiteral> {
  protected readonly defaultOptions: PaginationOptions = {
    defaultLimit: 10,
    maxLimit: 100,
    defaultSortField: 'createdAt',
    defaultSortOrder: 'DESC',
  };

  constructor(
    protected readonly repository: Repository<T>,
    protected readonly logger: Logger,
    protected readonly entityName: string,
    options?: Partial<PaginationOptions>,
  ) {
    this.defaultOptions = { ...this.defaultOptions, ...options };
  }

  /**
   * Applique la pagination à un QueryBuilder
   */
  protected async paginate(
    queryBuilder: SelectQueryBuilder<T>,
    dto: PaginationQueryDto,
    options?: {
      sortField?: string;
      relations?: string[];
      searchFields?: string[];
    },
  ): Promise<PaginatedResponse<T>> {
    const page = Math.max(1, dto.page || 1);
    const limit = Math.min(
      this.defaultOptions.maxLimit!,
      Math.max(1, dto.limit || this.defaultOptions.defaultLimit!),
    );

    // Recherche générique
    if (dto.search && options?.searchFields?.length) {
      const searchConditions = options.searchFields
        .map((field) => `${queryBuilder.alias}.${field} ILIKE :search`)
        .join(' OR ');
      queryBuilder.andWhere(`(${searchConditions})`, {
        search: `%${dto.search}%`,
      });
    }

    // Tri
    const sortField =
      options?.sortField || this.defaultOptions.defaultSortField!;
    const sortOrder = dto.sort || this.defaultOptions.defaultSortOrder!;
    queryBuilder.orderBy(`${queryBuilder.alias}.${sortField}`, sortOrder);

    // Pagination
    queryBuilder.skip((page - 1) * limit).take(limit);

    // Log de performance
    const startTime = Date.now();

    try {
      const [items, total] = await queryBuilder.getManyAndCount();

      const duration = Date.now() - startTime;
      if (duration > 1000) {
        this.logger.warn(
          `Slow query detected for ${this.entityName}: ${duration}ms`,
        );
      }

      return {
        data: items,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error(
        `Pagination error for ${this.entityName}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  /**
   * Construit un QueryBuilder optimisé avec sélection partielle
   */
  protected createOptimizedQueryBuilder(
    alias: string,
    selectFields: string[],
    relations?: string[],
  ): SelectQueryBuilder<T> {
    const qb = this.repository.createQueryBuilder(alias);

    // Sélection partielle pour optimiser les performances
    if (selectFields.length > 0) {
      qb.select(selectFields.map((field) => `${alias}.${field}`));
    }

    // Jointures optimisées
    if (relations) {
      relations.forEach((relation) => {
        if (relation) {
          const [relationName, ...nestedRelations] = relation.split('.');
          if (relationName && nestedRelations.length === 0) {
            qb.leftJoinAndSelect(`${alias}.${relationName}`, relationName);
          } else if (relationName) {
            // Support des relations imbriquées
            qb.leftJoinAndSelect(`${alias}.${relationName}`, relationName);
            let currentAlias = relationName;
            nestedRelations.forEach((nested, index) => {
              if (nested) {
                const nestedAlias = `${relationName}_${nested}`;
                qb.leftJoinAndSelect(`${currentAlias}.${nested}`, nestedAlias);
                currentAlias = nestedAlias;
              }
            });
          }
        }
      });
    }

    return qb;
  }
}
