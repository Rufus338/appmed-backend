import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AppLogger } from '../../common/logger/logger.service';

@Injectable()
export class RefreshTokenGuard extends AuthGuard('jwt-refresh') {
  constructor(private readonly logger: AppLogger) {
    super();
  }

  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    if (err || !user) {
      const request = context.switchToHttp().getRequest();
      const ip = request.ip;
      this.logger.warn(
        `Refresh token access denied. IP: ${ip}, Error: ${err || info}`,
      );
      throw err || new UnauthorizedException('Refresh token invalide');
    }
    return user;
  }
}
