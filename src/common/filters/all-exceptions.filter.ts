// src/common/filters/all-exceptions.filter.ts
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);
  private readonly nodeEnv: string;

  constructor(private readonly configService: ConfigService) {
    this.nodeEnv = configService.get<string>('NODE_ENV') || process.env.NODE_ENV || 'development';
  }

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (response.headersSent) {
      this.logger.warn(
        `Response already sent, skipping exception response for ${request.method} ${request.url}`,
      );
      return;
    }

    let status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message =
      exception instanceof HttpException
        ? exception.getResponse()
        : exception.message || 'Internal server error';

    // Gestion propre des erreurs JWT
    const exceptionName = exception?.name || (exception?.response && exception.response.name);
    // ✅ SÉCURITÉ: ne jamais exposer les objets ValidationError bruts (target/value).
    // On ne conserve que le nom du champ + les contraintes violées.
    const exceptionMessage: string = this.toSafeMessage(message);

    const isJwtError =
      exceptionName === 'JsonWebTokenError' ||
      exceptionName === 'TokenExpiredError' ||
      /jwt expired|token expired|invalid token|jwt malformed/i.test(exceptionMessage);

    if (isJwtError) {
      status = HttpStatus.UNAUTHORIZED;
      message = 'Token invalide ou expiré';
    }

    // ✅ HAUTE #8: Logs d'erreur non-verbose en production
    const errorResponse: any = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      // ✅ SÉCURITÉ: message toujours assaini (jamais de DTO brut / mot de passe / PHI).
      message:
        status >= 500 && this.nodeEnv === 'production'
          ? 'Une erreur est survenue'
          : this.toSafeMessage(message),
    };

    // Stack trace uniquement en développement
    if (this.nodeEnv !== 'production' && exception.stack) {
      errorResponse.stack = exception.stack;
    }

    const logPayload = {
      event: 'request.exception',
      statusCode: status,
      method: request.method,
      path: request.url,
      exceptionName,
      message: exceptionMessage || 'Internal server error',
      stack: exception?.stack,
      userId: (request as any).user?.id || (request as any).staff?.id,
      ip: request.ip,
    };

    // Logger l'erreur complète côté serveur (toujours)
    if (status >= 500) {
      this.logger.error(JSON.stringify(logPayload));
    } else {
      this.logger.warn(JSON.stringify(logPayload));
    }

    response.status(status).json(errorResponse);
  }

  /**
   * Convertit un message d'exception (string, objet HttpException, ou tableau de
   * ValidationError) en chaîne sûre, sans jamais inclure `target`/`value`
   * (donc sans refléter les secrets/PHI envoyés par le client).
   */
  private toSafeMessage(message: unknown): string {
    if (typeof message === 'string') {
      return message;
    }

    if (Array.isArray(message)) {
      const described = message
        .map((entry) => this.describeValidationError(entry))
        .filter((value): value is string => Boolean(value));
      return described.length > 0 ? described.join('; ') : 'Données invalides';
    }

    if (message && typeof message === 'object') {
      const nested = (message as { message?: unknown }).message;
      if (nested !== undefined && nested !== message) {
        return this.toSafeMessage(nested);
      }
      return 'Erreur';
    }

    return 'Erreur';
  }

  /**
   * Décrit une ValidationError en n'exposant que le champ et les contraintes.
   */
  private describeValidationError(error: unknown): string {
    if (typeof error === 'string') {
      return error;
    }

    if (!error || typeof error !== 'object') {
      return '';
    }

    const { property, constraints, message } = error as {
      property?: unknown;
      constraints?: unknown;
      message?: unknown;
    };

    if (constraints && typeof constraints === 'object') {
      const messages = Object.values(constraints).filter(
        (value): value is string => typeof value === 'string',
      );
      const field = typeof property === 'string' ? property : 'champ';
      return messages.length > 0 ? `${field}: ${messages.join(', ')}` : field;
    }

    return typeof message === 'string' ? message : '';
  }
}
