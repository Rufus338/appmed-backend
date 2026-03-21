import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-code.enum';

/**
 * ✅ 5.2: Exception structurée pour MediQora
 * Permet un suivi précis des erreurs avec codes et métadonnées
 */
export class AppException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    status: number = HttpStatus.INTERNAL_SERVER_ERROR,
    public readonly metadata?: Record<string, any>,
  ) {
    super(
      {
        code,
        message,
        timestamp: new Date().toISOString(),
        ...(metadata && { metadata }),
      },
      status,
    );
  }

  /**
   * Crée une exception pour une ressource non trouvée
   */
  static notFound(
    code: ErrorCode,
    resource: string,
    identifier?: string | number,
  ): AppException {
    return new AppException(
      code,
      `${resource}${identifier ? ` avec l'identifiant ${identifier}` : ''} non trouvé(e)`,
      HttpStatus.NOT_FOUND,
      { resource, identifier },
    );
  }

  /**
   * Crée une exception pour un accès non autorisé
   */
  static unauthorized(
    code: ErrorCode,
    message: string,
    metadata?: Record<string, any>,
  ): AppException {
    return new AppException(
      code,
      message,
      HttpStatus.UNAUTHORIZED,
      metadata,
    );
  }

  /**
   * Crée une exception pour un accès interdit
   */
  static forbidden(
    code: ErrorCode,
    message: string,
    metadata?: Record<string, any>,
  ): AppException {
    return new AppException(
      code,
      message,
      HttpStatus.FORBIDDEN,
      metadata,
    );
  }

  /**
   * Crée une exception pour une erreur de validation
   */
  static validation(
    code: ErrorCode,
    message: string,
    errors?: Record<string, string[]>,
  ): AppException {
    return new AppException(
      code,
      message,
      HttpStatus.BAD_REQUEST,
      { validationErrors: errors },
    );
  }

  /**
   * Crée une exception pour une erreur interne
   */
  static internal(
    code: ErrorCode,
    message: string,
    metadata?: Record<string, any>,
  ): AppException {
    return new AppException(
      code,
      message,
      HttpStatus.INTERNAL_SERVER_ERROR,
      metadata,
    );
  }
}

