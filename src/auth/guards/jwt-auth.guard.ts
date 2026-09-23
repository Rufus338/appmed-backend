import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  Optional,
  Logger,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AppLogger } from '../../common/logger/logger.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(@Optional() private readonly logger?: AppLogger) {
    super();
  }

  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    if (err || !user) {
      const request = context.switchToHttp().getRequest();
      const ip = request.ip;
      // Utiliser le logger s'il est disponible, sinon le logger statique
      if (this.logger) {
        this.logger.warn(`Access denied. IP: ${ip}, Error: ${err || info}`);
      } else {
        // Fallback si le logger n'est pas disponible (cas où le guard est utilisé sans injection)
        Logger.warn(`Access denied. IP: ${ip}, Error: ${err || info}`);
      }
      throw err || new UnauthorizedException();
    }
    return user;
  }
}
