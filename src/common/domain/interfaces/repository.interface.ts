/**
 * Interface de base pour les repositories dans l'architecture hexagonale
 * Définit les opérations CRUD communes pour toutes les entités
 */
export interface IRepository<T, ID = number> {
  /**
   * Trouve une entité par son ID
   */
  findById(id: ID): Promise<T | null>;

  /**
   * Trouve toutes les entités
   */
  findAll(): Promise<T[]>;

  /**
   * Trouve des entités avec pagination
   */
  findWithPagination(page: number, limit: number): Promise<{ data: T[]; total: number }>;

  /**
   * Crée une nouvelle entité
   */
  create(entity: Partial<T>): Promise<T>;

  /**
   * Met à jour une entité existante
   */
  update(id: ID, entity: Partial<T>): Promise<T>;

  /**
   * Supprime une entité
   */
  delete(id: ID): Promise<boolean>;

  /**
   * Vérifie si une entité existe
   */
  exists(id: ID): Promise<boolean>;

  /**
   * Compte le nombre total d'entités
   */
  count(): Promise<number>;
}

/**
 * Interface pour les repositories avec recherche avancée
 */
export interface ISearchableRepository<T, ID = number> extends IRepository<T, ID> {
  /**
   * Recherche des entités avec des critères
   */
  search(criteria: Record<string, any>): Promise<T[]>;

  /**
   * Recherche avec filtres et tri
   */
  findWithFilters(
    filters: Record<string, any>,
    sort?: Record<string, 'ASC' | 'DESC'>,
    page?: number,
    limit?: number
  ): Promise<{ data: T[]; total: number }>;
}

/**
 * Interface pour les repositories avec cache
 */
export interface ICachedRepository<T, ID = number> extends IRepository<T, ID> {
  /**
   * Invalide le cache pour une entité
   */
  invalidateCache(id: ID): Promise<void>;

  /**
   * Invalide tout le cache
   */
  invalidateAllCache(): Promise<void>;

  /**
   * Récupère avec cache
   */
  findByIdWithCache(id: ID): Promise<T | null>;
} 