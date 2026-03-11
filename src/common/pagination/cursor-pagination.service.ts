import { Injectable } from '@nestjs/common';
import { SelectQueryBuilder, ObjectLiteral } from 'typeorm';
import { CursorPaginationResult } from './cursor-pagination.dto';

/**
 * ✅ 4.4: Service pour pagination cursor-based
 * Utilise les IDs comme curseurs pour éviter les problèmes de performance avec skip/take
 */
@Injectable()
export class CursorPaginationService {
  /**
   * Applique la pagination cursor-based à une requête
   * @param queryBuilder QueryBuilder TypeORM
   * @param cursor ID du dernier élément de la page précédente (optionnel)
   * @param limit Nombre d'éléments à retourner
   * @param orderBy Colonne pour le tri (par défaut 'id')
   * @param order Direction du tri (par défaut 'DESC')
   */
  async paginate<T extends ObjectLiteral>(
    queryBuilder: SelectQueryBuilder<T>,
    cursor?: string,
    limit: number = 50,
    orderBy: string = 'id',
    order: 'ASC' | 'DESC' = 'DESC',
  ): Promise<CursorPaginationResult<T>> {
    // Appliquer le tri
    const alias = queryBuilder.alias;
    queryBuilder.orderBy(`${alias}.${orderBy}`, order);

    // Si un cursor est fourni, filtrer pour ne prendre que les éléments après le cursor
    if (cursor) {
      const operator = order === 'DESC' ? '<' : '>';
      queryBuilder.andWhere(`${alias}.${orderBy} ${operator} :cursor`, {
        cursor: parseInt(cursor, 10),
      });
    }

    // Prendre limit + 1 pour savoir s'il y a une page suivante
    queryBuilder.take(limit + 1);

    const results = await queryBuilder.getMany();
    const hasMore = results.length > limit;

    // Si on a plus de résultats que demandé, retirer le dernier
    const data = hasMore ? results.slice(0, limit) : results;

    // Le nextCursor est l'ID du dernier élément de la page actuelle
    const nextCursor = hasMore && data.length > 0
      ? String((data[data.length - 1] as any)[orderBy])
      : undefined;

    return {
      data,
      nextCursor,
      hasMore,
      limit,
    };
  }
}

