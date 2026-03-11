import {
  Injectable,
  CanActivate,
  ExecutionContext,
  BadRequestException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { VersioningService } from './versioning.service';

export const ApiVersion = (versions: string[]) =>
  Reflect.metadata('apiVersions', versions);

@Injectable()
export class ApiVersionGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private versioningService: VersioningService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredVersions = this.reflector.get<string[]>(
      'apiVersions',
      context.getHandler(),
    );

    // Si aucune version spécifique n'est requise, autoriser
    if (!requiredVersions || requiredVersions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const version =
      (request as any)['apiVersion'] || this.versioningService.extractVersion(request);

    // Vérifier si la version actuelle est dans les versions requises
    if (!requiredVersions.includes(version)) {
      throw new BadRequestException(
        `This endpoint requires API version: ${requiredVersions.join(', ')}. Current version: ${version}`,
      );
    }

    return true;
  }
}
