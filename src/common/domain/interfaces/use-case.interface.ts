/**
 * Interface de base pour les cas d'usage dans l'architecture hexagonale
 * Définit les opérations métier spécifiques
 */
export interface IUseCase<Request, Response> {
  /**
   * Exécute le cas d'usage
   */
  execute(request: Request): Promise<Response>;
}

/**
 * Interface pour les cas d'usage avec validation
 */
export interface IValidatedUseCase<Request, Response> extends IUseCase<Request, Response> {
  /**
   * Valide la requête
   */
  validate(request: Request): Promise<boolean>;
}

/**
 * Interface pour les cas d'usage avec audit
 */
export interface IAuditedUseCase<Request, Response> extends IUseCase<Request, Response> {
  /**
   * Exécute avec audit
   */
  executeWithAudit(request: Request, userId: number): Promise<Response>;
}

/**
 * Interface pour les cas d'usage avec cache
 */
export interface ICachedUseCase<Request, Response> extends IUseCase<Request, Response> {
  /**
   * Exécute avec cache
   */
  executeWithCache(request: Request): Promise<Response>;

  /**
   * Invalide le cache
   */
  invalidateCache(request: Request): Promise<void>;
}

/**
 * Interface pour les cas d'usage avec retry
 */
export interface IRetryableUseCase<Request, Response> extends IUseCase<Request, Response> {
  /**
   * Exécute avec retry automatique
   */
  executeWithRetry(request: Request, maxRetries?: number): Promise<Response>;
}

/**
 * Interface pour les cas d'usage avec métriques
 */
export interface IMetricUseCase<Request, Response> extends IUseCase<Request, Response> {
  /**
   * Exécute avec métriques
   */
  executeWithMetrics(request: Request): Promise<Response>;
} 