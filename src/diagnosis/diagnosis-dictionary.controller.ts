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
  DIAGNOSIS_CATALOG_DELETE_ROLES,
  DIAGNOSIS_CATALOG_MANAGE_ROLES,
  DIAGNOSIS_CATALOG_READ_ROLES,
} from '../staff/permissions/role-groups';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { DiagnosisDictionaryService } from './diagnosis-dictionary.service';
import { CreateDiagnosisDictionaryDto } from './dto/create-diagnosis-dictionary.dto';
import { UpdateDiagnosisDictionaryDto } from './dto/update-diagnosis-dictionary.dto';
import { SearchDiagnosisDictionaryDto } from './dto/search-diagnosis-dictionary.dto';

@ApiTags('Référentiel des diagnostics')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('diagnosis-dictionary')
export class DiagnosisDictionaryController {
  constructor(
    private readonly service: DiagnosisDictionaryService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('search')
  @RequiredRoles(...DIAGNOSIS_CATALOG_READ_ROLES)
  @ApiOperation({
    summary: 'Rechercher des diagnostics (autocomplétion, global + structure)',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Terme (min 2 caractères)' })
  @ApiQuery({ name: 'categorie', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async search(
    @Query() query: SearchDiagnosisDictionaryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.search(
      userId,
      query.q,
      query.categorie,
      query.limit,
      query.includeGlobal ?? true,
    );
  }

  @Get()
  @RequiredRoles(...DIAGNOSIS_CATALOG_READ_ROLES)
  @ApiOperation({ summary: 'Lister le référentiel (pagination)' })
  async findAll(
    @Query() query: SearchDiagnosisDictionaryDto,
    @Query('page') page: string | undefined,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.findAll(userId, {
      page: page ? Number(page) : undefined,
      limit: query.limit,
      categorie: query.categorie,
      includeGlobal: query.includeGlobal ?? true,
    });
  }

  @Get(':id')
  @RequiredRoles(...DIAGNOSIS_CATALOG_READ_ROLES)
  @ApiOperation({ summary: "Détail d'une entrée du référentiel" })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.findOne(id, userId);
  }

  @Post()
  @RequiredRoles(...DIAGNOSIS_CATALOG_MANAGE_ROLES)
  @ApiOperation({
    summary: 'Ajouter un diagnostic au référentiel de la structure',
  })
  async create(
    @Body() dto: CreateDiagnosisDictionaryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const created = await this.service.create(dto, userId, membership.id);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: created.id,
      endpoint: '/api/diagnosis-dictionary',
      httpMethod: 'POST',
      newValues: { label: created.label, cim10Code: created.cim10Code },
      success: true,
    });

    return created;
  }

  @Patch(':id')
  @RequiredRoles(...DIAGNOSIS_CATALOG_MANAGE_ROLES)
  @ApiOperation({ summary: 'Modifier une entrée (copy-on-write si globale)' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDiagnosisDictionaryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const updated = await this.service.update(id, dto, userId, membership.id);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: updated.id,
      endpoint: `/api/diagnosis-dictionary/${id}`,
      httpMethod: 'PATCH',
      newValues: { label: updated.label, isActive: updated.isActive },
      success: true,
    });

    return updated;
  }

  @Delete(':id')
  @RequiredRoles(...DIAGNOSIS_CATALOG_DELETE_ROLES)
  @ApiOperation({ summary: "Désactiver une entrée locale (jamais supprimée)" })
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
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: updated.id,
      endpoint: `/api/diagnosis-dictionary/${id}`,
      httpMethod: 'DELETE',
      success: true,
    });

    return updated;
  }

  @Post(':id/utiliser')
  @RequiredRoles(...DIAGNOSIS_CATALOG_READ_ROLES)
  @ApiOperation({ summary: "Incrémenter le compteur d'utilisation" })
  async utiliser(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.recordUsage(id, userId);
  }

  private async resolveUserId(membership: StaffMembership): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(membership.structureId);
  }
}
