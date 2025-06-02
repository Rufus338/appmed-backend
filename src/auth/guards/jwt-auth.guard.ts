import { Injectable, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AppLogger } from '../../common/logger/logger.service';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly logger: AppLogger) {
    super();
  }

  handleRequest(err, user, info, context: ExecutionContext) {
    if (err || !user) {
      const request = context.switchToHttp().getRequest();
      const ip = request.ip;
      this.logger.warn(`Access denied. IP: ${ip}, Error: ${err || info}`);
      throw err || new UnauthorizedException();
    }
    return user;
  }
}
