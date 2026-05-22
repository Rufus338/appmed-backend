/**
 * Standardized Error Response DTO
 *
 * All API errors follow this format to provide consistent error handling
 * across backend, frontend, and mobile layers.
 *
 * Used in fail-open patterns: errors logged but never block operations.
 */
export class ErrorResponseDto {
  /**
   * HTTP status code (e.g., 404, 500)
   */
  statusCode: number;

  /**
   * Error message (human-readable)
   */
  message: string;

  /**
   * Error code for programmatic handling (e.g., 'NOT_FOUND', 'PERMISSION_DENIED')
   */
  code: string;

  /**
   * Timestamp when error occurred
   */
  timestamp: string;

  /**
   * Request path that caused error
   */
  path?: string;

  /**
   * Whether stale data is available as fallback
   * Used by frontend/mobile to determine whether to show cached data
   */
  hasStaleDataFallback?: boolean;

  /**
   * TTL in milliseconds before requesting fresh data
   * Useful for client-side retry logic
   */
  retryAfterMs?: number;

  /**
   * Additional context for debugging
   */
  context?: Record<string, unknown>;

  constructor(
    statusCode: number,
    message: string,
    code: string,
    path?: string,
    hasStaleDataFallback = false,
    retryAfterMs?: number,
    context?: Record<string, unknown>,
  ) {
    this.statusCode = statusCode;
    this.message = message;
    this.code = code;
    this.timestamp = new Date().toISOString();
    this.path = path;
    this.hasStaleDataFallback = hasStaleDataFallback;
    this.retryAfterMs = retryAfterMs;
    this.context = context;
  }

  /**
   * Create a "not found" error
   */
  static notFound(message: string, path?: string, context?: Record<string, unknown>) {
    return new ErrorResponseDto(404, message, 'NOT_FOUND', path, false, undefined, context);
  }

  /**
   * Create a "permission denied" error
   */
  static permissionDenied(message: string, path?: string) {
    return new ErrorResponseDto(403, message, 'PERMISSION_DENIED', path, false);
  }

  /**
   * Create a "bad request" error
   */
  static badRequest(message: string, path?: string, context?: Record<string, unknown>) {
    return new ErrorResponseDto(400, message, 'BAD_REQUEST', path, false, undefined, context);
  }

  /**
   * Create an "internal server error" with stale data fallback hint
   */
  static internalError(
    message: string,
    path?: string,
    hasStaleDataFallback = true,
    retryAfterMs = 5000,
  ) {
    return new ErrorResponseDto(
      500,
      message,
      'INTERNAL_ERROR',
      path,
      hasStaleDataFallback,
      retryAfterMs,
    );
  }

  /**
   * Create a "timeout" error with stale data fallback hint
   */
  static timeout(
    message: string,
    path?: string,
    hasStaleDataFallback = true,
    retryAfterMs = 10000,
  ) {
    return new ErrorResponseDto(504, message, 'TIMEOUT', path, hasStaleDataFallback, retryAfterMs);
  }

  /**
   * Create an "unavailable" error (service down, etc.)
   */
  static unavailable(
    message: string,
    path?: string,
    hasStaleDataFallback = true,
    retryAfterMs = 30000,
  ) {
    return new ErrorResponseDto(
      503,
      message,
      'SERVICE_UNAVAILABLE',
      path,
      hasStaleDataFallback,
      retryAfterMs,
    );
  }
}

/**
 * Generic API Response Wrapper
 * Used to provide consistent response structure across all endpoints
 */
export interface ApiResponseDto<T> {
  success: boolean;
  data?: T;
  error?: ErrorResponseDto;
  timestamp: string;
  version: string; // Clinical context version for cache invalidation
}

/**
 * Cache Invalidation Event
 * Sent via WebSocket when backend data changes
 */
export interface CacheInvalidationEventDto {
  type: 'CONTEXT_UPDATED' | 'ALERT_UPDATED' | 'VITALS_UPDATED' | 'FEATURE_FLAG_CHANGED';
  patientId: string;
  contextVersion: string;
  previousVersion?: string;
  timestamp: string;
  reason?: string;
}

/**
 * List Response DTO
 * Standardized pagination for list endpoints
 */
export interface ListResponseDto<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  timestamp: string;
}
