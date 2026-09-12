import {
  Controller,
  Get,
  Post,
  Put,
  Param,
  Body,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { IT_MANAGEMENT_ROLES } from '../staff/permissions/role-groups';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import { ItService } from './it.service';

/**
 * 🖥️ Espace informatique DE L'HÔPITAL (scopé à la structure de l'IT).
 *
 * Réservé à l'informaticien de l'établissement (+ SUPER_ADMIN).
 * Aucune donnée clinique ou financière ne transite ici.
 */
@ApiTags('IT — Espace informatique de la structure')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@RequiredRoles(...IT_MANAGEMENT_ROLES)
@Controller('it')
export class ItController {
  constructor(private readonly itService: ItService) {}

  @Get('overview')
  @ApiOperation({
    summary: "Vue technique de la structure",
    description:
      'Compteurs techniques : effectif, comptes actifs, comptes verrouillés, MFA activés.',
  })
  async getOverview(@GetMembership() membership: StaffMembership) {
    return this.itService.getOverview(membership.structureId);
  }

  @Post('accounts/:identityId/unlock')
  @ApiParam({ name: 'identityId', description: 'UUID du profil' })
  @ApiOperation({ summary: 'Débloquer un compte verrouillé (structure)' })
  @ApiResponse({ status: 200, description: 'Compte débloqué' })
  async unlockAccount(
    @Param('identityId') identityId: string,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.itService.unlockAccount(
      membership.structureId,
      identityId,
      identity.id,
    );
  }

  @Post('accounts/:identityId/reset-mfa')
  @ApiParam({ name: 'identityId', description: 'UUID du profil' })
  @ApiOperation({
    summary: "Réinitialiser la MFA d'un compte (structure)",
    description:
      "Désactive la MFA et efface les secrets. Le collaborateur devra la ré-enrôler.",
  })
  @ApiResponse({ status: 200, description: 'MFA réinitialisée' })
  async resetMfa(
    @Param('identityId') identityId: string,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.itService.resetMfa(
      membership.structureId,
      identityId,
      identity.id,
    );
  }

  // 🧭 SESSION_MANAGE
  @Get('sessions')
  @ApiOperation({ summary: 'Sessions actives de la structure' })
  async listSessions(@GetMembership() membership: StaffMembership) {
    return this.itService.listSessions(membership.structureId);
  }

  @Post('accounts/:identityId/revoke-sessions')
  @ApiParam({ name: 'identityId', description: 'UUID du profil' })
  @ApiOperation({ summary: 'Forcer la déconnexion (révoquer les sessions)' })
  async revokeSessions(
    @Param('identityId') identityId: string,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.itService.revokeSessions(
      membership.structureId,
      identityId,
      identity.id,
    );
  }

  // ⚙️ SYSTEM_CONFIG / FEATURE_FLAG_MANAGE
  @Get('settings')
  @ApiOperation({ summary: 'Réglages techniques de la structure' })
  async listSettings(@GetMembership() membership: StaffMembership) {
    return this.itService.listSettings(membership.structureId);
  }

  @Put('settings/:key')
  @ApiParam({ name: 'key', description: 'Clé du réglage (ex: maintenance_mode)' })
  @ApiOperation({ summary: 'Définir un réglage technique de la structure' })
  async upsertSetting(
    @Param('key') key: string,
    @Body() body: { value: Record<string, any> },
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.itService.upsertSetting(
      membership.structureId,
      key,
      body?.value ?? {},
      identity.id,
    );
  }
}
