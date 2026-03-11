// ✅ COURT TERME #1: Helper de filtrage tenant pour éviter les oublis
import { FindOptionsWhere, FindManyOptions, FindOneOptions } from 'typeorm';

/**
 * Interface pour les entités qui ont une relation avec User (tenant)
 */
export interface TenantAwareEntity {
  user?: {
    id: number;
  };
}

/**
 * Helper pour ajouter automatiquement le filtre tenant à une requête TypeORM
 * 
 * @example
 * // Au lieu de :
 * const patients = await patientRepo.find({
 *   where: { 
 *     id: patientId,
 *     user: { id: userId }
 *   }
 * });
 * 
 * // Utiliser :
 * const patients = await patientRepo.find(
 *   withTenantFilter({ id: patientId }, userId)
 * );
 */
export function withTenantFilter<T extends TenantAwareEntity>(
  where: FindOptionsWhere<T>,
  userId: number,
): FindOptionsWhere<T> {
  return {
    ...where,
    user: { id: userId } as any,
  } as FindOptionsWhere<T>;
}

/**
 * Helper pour ajouter le filtre tenant à FindManyOptions
 * 
 * @example
 * const options = withTenantFilterMany(
 *   { where: { isArchived: false }, relations: ['patient'] },
 *   userId
 * );
 * const patients = await patientRepo.find(options);
 */
export function withTenantFilterMany<T extends TenantAwareEntity>(
  options: FindManyOptions<T>,
  userId: number,
): FindManyOptions<T> {
  return {
    ...options,
    where: options.where
      ? Array.isArray(options.where)
        ? options.where.map((w) => withTenantFilter(w, userId))
        : withTenantFilter(options.where, userId)
      : { user: { id: userId } } as FindOptionsWhere<T>,
  };
}

/**
 * Helper pour ajouter le filtre tenant à FindOneOptions
 * 
 * @example
 * const options = withTenantFilterOne(
 *   { where: { id: patientId }, relations: ['user'] },
 *   userId
 * );
 * const patient = await patientRepo.findOne(options);
 */
export function withTenantFilterOne<T extends TenantAwareEntity>(
  options: FindOneOptions<T>,
  userId: number,
): FindOneOptions<T> {
  return {
    ...options,
    where: options.where
      ? Array.isArray(options.where)
        ? options.where.map((w) => withTenantFilter(w, userId))
        : withTenantFilter(options.where, userId)
      : { user: { id: userId } } as FindOptionsWhere<T>,
  };
}

/**
 * Helper pour QueryBuilder - ajoute la condition tenant
 * 
 * @example
 * const qb = patientRepo.createQueryBuilder('patient')
 *   .where('patient.id = :id', { id: patientId });
 * addTenantFilterToQueryBuilder(qb, userId, 'patient');
 * const patient = await qb.getOne();
 */
export function addTenantFilterToQueryBuilder(
  queryBuilder: any,
  userId: number,
  alias: string = 'entity',
): void {
  queryBuilder.andWhere(`${alias}.userId = :userId`, { userId });
}

