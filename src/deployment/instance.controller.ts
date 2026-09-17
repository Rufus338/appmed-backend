// src/deployment/instance.controller.ts
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DeploymentService } from './deployment.service';
import { DeploymentMode } from './entities/deployment-profile.entity';
import { InstallFingerprintService } from './install-fingerprint.service';
import { LicenseService } from './license.service';
import { LicenseHeartbeatService } from './license-heartbeat.service';
import { EntitlementService } from './entitlement/entitlement.service';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import {
  SUBSCRIPTION_MANAGE_ROLES,
  SUBSCRIPTION_READ_ROLES,
} from '../staff/permissions/role-groups';

@ApiTags('Instance')
@Controller('instance')
@UseStaffGuards()
@ApiBearerAuth('JWT')
export class InstanceController {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly licenseService: LicenseService,
    private readonly entitlementService: EntitlementService,
    private readonly fingerprintService: InstallFingerprintService,
    private readonly heartbeatService: LicenseHeartbeatService,
  ) {}

  @Get()
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: "État de l'instance (mode de déploiement + licence)",
  })
  async getInstance() {
    // ✅ ON_PREMISE: on matérialise le profil au premier accès afin d'exposer
    // installation_id + empreinte nécessaires à l'émission de la licence.
    const mode = await this.deploymentService.getMode();
    const profile =
      mode === DeploymentMode.ON_PREMISE
        ? await this.deploymentService.getOrCreateProfile()
        : await this.deploymentService.getEffectiveProfile();
    const license = await this.licenseService.getStatusView();

    return {
      deploymentMode: profile.deploymentMode,
      deploymentModeLocked: profile.deploymentModeLocked,
      installationId: profile.installationId ?? null,
      installFingerprint:
        profile.installFingerprint ?? this.fingerprintService.computeFingerprint(),
      instanceName: profile.instanceName ?? null,
      heartbeatConfigured: this.heartbeatService.isConfigured(),
      lastSeenTimestamp: profile.lastSeenTimestamp ?? null,
      license,
    };
  }

  @Get('entitlements')
  @RequiredRoles(...SUBSCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: "Droits effectifs (CLOUD: abonnement, ON_PREMISE: licence)",
  })
  async getEntitlements(@Req() req: any) {
    return this.entitlementService.getSnapshot(req.user?.userId ?? 0);
  }

  @Post('license/activate')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({ summary: "Activer / renouveler une licence .lic" })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { licenseFile: { type: 'string' } },
      required: ['licenseFile'],
    },
  })
  async activateLicense(
    @Req() req: any,
    @Body() body: { licenseFile?: string },
  ) {
    if (!body?.licenseFile || !body.licenseFile.trim()) {
      throw new BadRequestException('licenseFile requis.');
    }

    const result = await this.licenseService.activate(body.licenseFile, {
      actor: req.user?.email ?? req.user?.sub ?? null,
      ip: req.ip ?? null,
    });

    return {
      ok: true,
      state: result.state,
      licenseId: result.license.licenseId,
      previousLicenseId: result.previousLicenseId,
    };
  }

  @Post('license/refresh')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({ summary: 'Réévaluer la licence locale' })
  async refreshLicense() {
    const result = await this.licenseService.evaluate();
    return { state: result.state, reason: result.reason };
  }

  @Post('heartbeat')
  @RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
  @ApiOperation({
    summary: 'Forcer une synchronisation avec MediQora (heartbeat)',
  })
  async runHeartbeat() {
    return this.heartbeatService.runHeartbeat();
  }
}
