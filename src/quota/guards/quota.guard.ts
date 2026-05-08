import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { QuotaService } from '../services/quota.service';
import { QUOTA_MODULE_METADATA_KEY, QuotaModuleType } from '../quota.types';

@Injectable()
export class QuotaGuard implements CanActivate {
  private readonly logger = new Logger(QuotaGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly quotaService: QuotaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const quotaModule = this.reflector.getAllAndOverride<QuotaModuleType>(
      QUOTA_MODULE_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!quotaModule) {
      return true;
    }

    const request = context.switchToHttp().getRequest();

    if (request?.user?.isOwner) {
      this.logger.log(
        `[QuotaGuard] ✅ OWNER BYPASS - module ${quotaModule} ignoré pour le propriétaire`,
      );
      return true;
    }

    const userId =
      Number(request?.user?.sub) ||
      Number(request?.user?.id) ||
      Number(request?.user?.userId);

    if (!userId) {
      throw new UnauthorizedException('Utilisateur non authentifié');
    }

    await this.quotaService.checkQuota(userId, quotaModule);
    return true;
  }
}
