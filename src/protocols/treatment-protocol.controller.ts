import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  TREATMENT_PROTOCOL_APPLY_ROLES,
  TREATMENT_PROTOCOL_DELETE_ROLES,
  TREATMENT_PROTOCOL_MANAGE_ROLES,
  TREATMENT_PROTOCOL_READ_ROLES,
} from '../staff/permissions/role-groups';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { TreatmentProtocolService } from './treatment-protocol.service';
import { CreateTreatmentProtocolDto } from './dto/create-treatment-protocol.dto';
import { UpdateTreatmentProtocolDto } from './dto/update-treatment-protocol.dto';
import { SearchTreatmentProtocolDto } from './dto/search-treatment-protocol.dto';
import { ApplyProtocolDto } from './dto/apply-protocol.dto';

@ApiTags('Protocoles thérapeutiques')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('protocols')
export class TreatmentProtocolController {
  constructor(
    private readonly service: TreatmentProtocolService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('search')
  @RequiredRoles(...TREATMENT_PROTOCOL_READ_ROLES)
  @ApiOperation({
    summary: 'Rechercher des protocoles (global + structure de l’utilisateur)',
  })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'categorie', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async search(
    @Query() query: SearchTreatmentProtocolDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.search(userId, query.q, query.categorie, query.limit);
  }

  @Get()
  @RequiredRoles(...TREATMENT_PROTOCOL_READ_ROLES)
  @ApiOperation({ summary: 'Lister les protocoles accessibles' })
  async findAll(
    @Query() query: SearchTreatmentProtocolDto,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @GetMembership() membership?: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership!);
    return this.service.findAll(userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      categorie: query.categorie,
    });
  }

  @Get(':id')
  @RequiredRoles(...TREATMENT_PROTOCOL_READ_ROLES)
  @ApiOperation({ summary: "Détail d'un protocole (avec ses lignes)" })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.findOne(id, userId);
  }

  @Post(':id/appliquer')
  @RequiredRoles(...TREATMENT_PROTOCOL_APPLY_ROLES)
  @ApiOperation({
    summary:
      'Préparer le préremplissage d’une ordonnance (aucune prescription créée)',
  })
  async appliquer(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ApplyProtocolDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const result = await this.service.appliquer(id, userId);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.APPLY_PROTOCOL,
      resourceType: AuditResourceType.TREATMENT_PROTOCOL,
      resourceId: id,
      endpoint: `/api/protocols/${id}/appliquer`,
      httpMethod: 'POST',
      metadata: {
        protocolId: result.protocolId,
        protocolVersion: result.protocolVersion,
        consultationId: body?.consultationId ?? null,
        hospitalizationFollowUpId: body?.hospitalizationFollowUpId ?? null,
        hospitalizationId: body?.hospitalizationId ?? null,
        itemCount: result.medicaments.length,
      },
      success: true,
    });

    return result;
  }

  @Post()
  @RequiredRoles(...TREATMENT_PROTOCOL_MANAGE_ROLES)
  @ApiOperation({ summary: 'Créer un protocole pour la structure' })
  async create(
    @Body() dto: CreateTreatmentProtocolDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const created = await this.service.create(dto, userId, membership.id);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.TREATMENT_PROTOCOL,
      resourceId: created.id,
      endpoint: '/api/protocols',
      httpMethod: 'POST',
      newValues: { nom: created.nom, version: created.version },
      success: true,
    });

    return created;
  }

  @Patch(':id')
  @RequiredRoles(...TREATMENT_PROTOCOL_MANAGE_ROLES)
  @ApiOperation({ summary: 'Modifier un protocole de la structure' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTreatmentProtocolDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const updated = await this.service.update(id, dto, userId, membership.id);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.TREATMENT_PROTOCOL,
      resourceId: id,
      endpoint: `/api/protocols/${id}`,
      httpMethod: 'PATCH',
      newValues: { nom: updated.nom, version: updated.version },
      success: true,
    });

    return updated;
  }

  @Delete(':id')
  @RequiredRoles(...TREATMENT_PROTOCOL_DELETE_ROLES)
  @ApiOperation({ summary: 'Désactiver un protocole (suppression logique)' })
  async desactiver(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const updated = await this.service.desactiver(id, userId);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.DEACTIVATE,
      resourceType: AuditResourceType.TREATMENT_PROTOCOL,
      resourceId: id,
      endpoint: `/api/protocols/${id}`,
      httpMethod: 'DELETE',
      success: true,
    });

    return updated;
  }

  private async resolveUserId(membership: StaffMembership): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(membership.structureId);
  }
}
