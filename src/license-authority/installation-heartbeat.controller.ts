// src/license-authority/installation-heartbeat.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LicenseAuthorityService } from './license-authority.service';

@ApiTags('Installation')
@Controller('license-authority/v1')
export class InstallationHeartbeatController {
  constructor(
    private readonly licenseAuthorityService: LicenseAuthorityService,
  ) {}

  @Post('heartbeat')
  @ApiOperation({
    summary: 'Heartbeat d’une installation on-premise (credential install.)',
  })
  @ApiHeader({ name: 'x-mediqora-installation-id', required: true })
  @ApiHeader({ name: 'x-mediqora-installation-credential', required: true })
  async heartbeat(
    @Headers('x-mediqora-installation-id') headerInstallationId?: string,
    @Headers('x-mediqora-installation-credential') credential?: string,
    @Body()
    body?: {
      installationId?: string;
      licenseGeneration?: number;
      licenseState?: string;
      appVersion?: string | null;
      buildFingerprint?: string | null;
      anomalies?: Array<{
        type: string;
        detail?: string | null;
        occurredAt?: string | null;
      }>;
    },
  ) {
    const installationId = headerInstallationId || body?.installationId;
    if (!installationId || !credential) {
      throw new BadRequestException(
        'installationId et credential requis (en-têtes x-mediqora-*).',
      );
    }

    return this.licenseAuthorityService.handleHeartbeat({
      installationId,
      credential,
      licenseGeneration: body?.licenseGeneration,
      licenseState: body?.licenseState,
      appVersion: body?.appVersion,
      buildFingerprint: body?.buildFingerprint,
      anomalies: body?.anomalies,
    });
  }
}
