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
    const exceptionMessage: string = (typeof message === 'string'
      ? message
      : (message?.message || '')).toString();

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
      message: this.nodeEnv === 'production'
        ? (status >= 500 ? 'Une erreur est survenue' : (typeof message === 'string' ? message : (message.message || 'Erreur')))
        : (typeof message === 'string' ? message : (message.message || message)),
    };

    // Stack trace uniquement en développement
    if (this.nodeEnv !== 'production' && exception.stack) {
      errorResponse.stack = exception.stack;
    }

    // Logger l'erreur complète côté serveur (toujours)
    if (status >= 500) {
      this.logger.error(`Internal Server Error: ${request.method} ${request.url}`, {
        statusCode: status,
        message: exceptionMessage,
        stack: exception.stack,
        userId: (request as any).user?.id || (request as any).staff?.id,
        ip: request.ip,
      });
    } else {
      this.logger.warn(`Client Error: ${request.method} ${request.url}`, {
        statusCode: status,
        message: exceptionMessage,
        userId: (request as any).user?.id || (request as any).staff?.id,
        ip: request.ip,
      });
    }

    response.status(status).json(errorResponse);
  }
}
