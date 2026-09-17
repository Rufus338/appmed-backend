// src/license-authority/license-authority.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OwnerAdminGuard } from '../common/guards/owner-admin.guard';
import { InstallationStatus } from './entities/installation-registry.entity';
import {
  IssueLicenseInput,
  LicenseAuthorityService,
  RegisterInstallationInput,
  UpdateAiContractInput,
} from './license-authority.service';

@ApiTags('License Authority (admin)')
@Controller('license-authority')
@UseGuards(JwtAuthGuard, OwnerAdminGuard)
@ApiBearerAuth('JWT')
export class LicenseAuthorityController {
  constructor(
    private readonly licenseAuthorityService: LicenseAuthorityService,
  ) {}

  @Get('config')
  @ApiOperation({
    summary: 'Clé publique + état de la License Authority',
    description:
      'À copier dans MEDIQORA_LICENSE_PUBLIC_KEYS de chaque installation on-premise.',
  })
  getConfig() {
    return this.licenseAuthorityService.getConfig();
  }

  @Get('installations')
  @ApiOperation({ summary: 'Lister les installations on-premise' })
  listInstallations(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.licenseAuthorityService.listInstallations({
      search,
      status,
      page: Number(page || 1),
      limit: Number(limit || 25),
    });
  }

  @Get('installations/:installationId')
  @ApiOperation({ summary: "Détail d'une installation" })
  getInstallation(@Param('installationId') installationId: string) {
    return this.licenseAuthorityService.getInstallation(installationId);
  }

  @Get('anomalies')
  @ApiOperation({
    summary: 'Anomalies de licence signalées (détection de fraude)',
  })
  listAnomalies(
    @Query('installationId') installationId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.licenseAuthorityService.listAnomalies({
      installationId,
      limit: Number(limit || 100),
    });
  }

  @Post('installations')
  @ApiOperation({
    summary: 'Enregistrer une installation et émettre son credential',
    description:
      'Le credential en clair est retourné UNE SEULE FOIS (seul son hash est stocké).',
  })
  registerInstallation(@Body() body: RegisterInstallationInput) {
    return this.licenseAuthorityService.registerInstallation(body);
  }

  @Post('installations/:installationId/status')
  @ApiOperation({ summary: 'Activer / suspendre / révoquer une installation' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { status: { type: 'string', enum: Object.values(InstallationStatus) } },
      required: ['status'],
    },
  })
  setStatus(
    @Param('installationId') installationId: string,
    @Body() body: { status?: InstallationStatus },
  ) {
    if (!body?.status || !Object.values(InstallationStatus).includes(body.status)) {
      throw new BadRequestException('status invalide.');
    }
    return this.licenseAuthorityService.setStatus(installationId, body.status);
  }

  @Post('installations/:installationId/ai-contract')
  @ApiOperation({ summary: 'Configurer le contrat IA (budget, quota, expiration)' })
  updateAiContract(
    @Param('installationId') installationId: string,
    @Body() body: UpdateAiContractInput,
  ) {
    return this.licenseAuthorityService.updateAiContract(installationId, body);
  }

  @Post('installations/:installationId/license')
  @ApiOperation({
    summary: 'Générer une licence signée (.lic)',
    description:
      'deliverByHeartbeat=true → la licence sera poussée à la prochaine synchronisation.',
  })
  issueLicense(
    @Param('installationId') installationId: string,
    @Body() body: Omit<IssueLicenseInput, 'installationId'>,
  ) {
    return this.licenseAuthorityService.issueLicense({
      ...body,
      installationId,
    });
  }
}
