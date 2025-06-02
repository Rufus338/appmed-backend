import { ExecutionContext, Injectable } from '@nestjs/common';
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
      console.log('🚧 [DEV MODE] Authentification désactivée pour les tests.');
      return true; // Bypass l'auth en DEV
    }
    return super.canActivate(context); // Auth classique en PROD
  }
}
