import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly configService: ConfigService) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const env = this.configService.get<string>('NODE_ENV');
    if (env === 'development') {
      Logger.log('🚧 [DEV MODE] Authentification désactivée pour les tests.');
      return true; // Bypass l'auth en DEV
    }
    return super.canActivate(context); // Auth classique en PROD
  }
}
