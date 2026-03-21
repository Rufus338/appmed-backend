import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';
import { VersioningService } from './versioning.service';

@Injectable()
export class VersioningInterceptor implements NestInterceptor {
  private readonly logger = new Logger(VersioningInterceptor.name);

  constructor(private readonly versioningService: VersioningService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    // Extraire la version de la requête
    const version = this.versioningService.extractVersion(request);

    // Vérifier si la version est supportée
    if (!this.versioningService.isVersionSupported(version)) {
      response.status(400).json({
        statusCode: 400,
        message: `API version ${version} is not supported`,
        supported: this.versioningService.getVersionInfo().supported,
      });
      return new Observable((subscriber) => {
        subscriber.complete();
      });
    }

    // Ajouter la version au contexte de la requête
    (request as any)['apiVersion'] = version;

    // Logger si la version est dépréciée
    if (this.versioningService.isVersionDeprecated(version)) {
      this.logger.warn(
        `Deprecated API version ${version} used by ${request.ip}`,
      );
    }

    return next.handle().pipe(
      tap(() => {
        if (response.headersSent) {
          return;
        }
        // Ajouter les headers de version à la réponse
        const headers = this.versioningService.getVersionHeaders(version);
        Object.entries(headers).forEach(([key, value]) => {
          response.setHeader(key, value);
        });
      }),
    );
  }
}
