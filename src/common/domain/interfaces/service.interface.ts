/**
 * Interface de base pour les services dans l'architecture hexagonale
 * Définit les opérations métier communes
 */
export interface IService<T, ID = number> {
  /**
   * Récupère une entité par son ID
   */
  getById(id: ID): Promise<T>;

  /**
   * Récupère toutes les entités
   */
  getAll(): Promise<T[]>;

  /**
   * Récupère des entités avec pagination
   */
  getWithPagination(page: number, limit: number): Promise<{ data: T[]; total: number }>;

  /**
   * Crée une nouvelle entité
   */
  create(data: Partial<T>): Promise<T>;

  /**
   * Met à jour une entité existante
   */
  update(id: ID, data: Partial<T>): Promise<T>;

  /**
   * Supprime une entité
   */
  delete(id: ID): Promise<boolean>;

  /**
   * Vérifie si une entité existe
   */
  exists(id: ID): Promise<boolean>;
}

/**
 * Interface pour les services avec validation
 */
export interface IValidatedService<T, ID = number> extends IService<T, ID> {
  /**
   * Valide les données avant création
   */
  validateCreate(data: Partial<T>): Promise<boolean>;

  /**
   * Valide les données avant mise à jour
   */
  validateUpdate(id: ID, data: Partial<T>): Promise<boolean>;

  /**
   * Valide les données avant suppression
   */
  validateDelete(id: ID): Promise<boolean>;
}

/**
 * Interface pour les services avec audit
 */
export interface IAuditedService<T, ID = number> extends IService<T, ID> {
  /**
   * Crée avec audit
   */
  createWithAudit(data: Partial<T>, userId: number): Promise<T>;

  /**
   * Met à jour avec audit
   */
  updateWithAudit(id: ID, data: Partial<T>, userId: number): Promise<T>;

  /**
   * Supprime avec audit
   */
  deleteWithAudit(id: ID, userId: number): Promise<boolean>;
}

/**
 * Interface pour les services avec cache
 */
export interface ICachedService<T, ID = number> extends IService<T, ID> {
  /**
   * Récupère avec cache
   */
  getByIdWithCache(id: ID): Promise<T>;

  /**
   * Invalide le cache
   */
  invalidateCache(id: ID): Promise<void>;

  /**
   * Invalide tout le cache
   */
  invalidateAllCache(): Promise<void>;
} 