import { SelectQueryBuilder, ObjectLiteral } from 'typeorm';
import { GetListDto } from '../dto/get-list.dto';

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Applique pagination, tri et renvoie le résultat.
 * @param qb QueryBuilder déjà configuré (avec jointures et filtres)
 * @param dto Contient page, limit et sort
 */
export async function paginate<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  dto: GetListDto,
): Promise<PaginatedResult<T>> {
  const page = dto.page ?? 1;
  const limit = dto.limit ?? 10;

  // Appliquer tri sur la colonne createdAt par défaut
  qb.orderBy(`${qb.alias}.createdAt`, dto.sort);
  qb.skip((page - 1) * limit).take(limit);

  const [items, total] = await qb.getManyAndCount();
  return { items, total, page, limit };
}
