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
  COMPLAINT_CATALOG_DELETE_ROLES,
  COMPLAINT_CATALOG_MANAGE_ROLES,
  COMPLAINT_CATALOG_READ_ROLES,
} from '../staff/permissions/role-groups';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { CataloguePlainteService } from './catalogue-plainte.service';
import { CreateCataloguePlainteDto } from './dto/create-catalogue-plainte.dto';
import { UpdateCataloguePlainteDto } from './dto/update-catalogue-plainte.dto';
import { SearchCataloguePlainteDto } from './dto/search-catalogue-plainte.dto';

@ApiTags('Catalogue des plaintes / symptômes')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('catalogue-plaintes')
export class CataloguePlainteController {
  constructor(
    private readonly service: CataloguePlainteService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('search')
  @RequiredRoles(...COMPLAINT_CATALOG_READ_ROLES)
  @ApiOperation({
    summary: 'Rechercher des plaintes (autocomplétion, global + structure)',
  })
  @ApiQuery({ name: 'q', required: false, description: 'Terme (min 2 caractères)' })
  @ApiQuery({ name: 'categorie', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async search(
    @Query() query: SearchCataloguePlainteDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.search(userId, query.q, query.categorie, query.limit);
  }

  @Get()
  @RequiredRoles(...COMPLAINT_CATALOG_READ_ROLES)
  @ApiOperation({ summary: 'Lister le catalogue des plaintes (global + structure)' })
  async findAll(
    @Query() query: SearchCataloguePlainteDto,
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
  @RequiredRoles(...COMPLAINT_CATALOG_READ_ROLES)
  @ApiOperation({ summary: "Détail d'une plainte du catalogue" })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    return this.service.findOne(id, userId);
  }

  @Post()
  @RequiredRoles(...COMPLAINT_CATALOG_MANAGE_ROLES)
  @ApiOperation({ summary: 'Ajouter une plainte au catalogue de la structure' })
  async create(
    @Body() dto: CreateCataloguePlainteDto,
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
      endpoint: '/api/catalogue-plaintes',
      httpMethod: 'POST',
      newValues: { label: created.label, categorie: created.categorie },
      success: true,
    });

    return created;
  }

  @Patch(':id')
  @RequiredRoles(...COMPLAINT_CATALOG_MANAGE_ROLES)
  @ApiOperation({ summary: 'Modifier une plainte du catalogue de la structure' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCataloguePlainteDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.resolveUserId(membership);
    const updated = await this.service.update(id, dto, userId, membership.id);

    await this.auditService.logAsync({
      userId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: id,
      endpoint: `/api/catalogue-plaintes/${id}`,
      httpMethod: 'PATCH',
      newValues: { label: updated.label, isActive: updated.isActive },
      success: true,
    });

    return updated;
  }

  @Delete(':id')
  @RequiredRoles(...COMPLAINT_CATALOG_DELETE_ROLES)
  @ApiOperation({ summary: 'Désactiver une plainte du catalogue (suppression logique)' })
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
      resourceId: id,
      endpoint: `/api/catalogue-plaintes/${id}`,
      httpMethod: 'DELETE',
      success: true,
    });

    return updated;
  }

  @Post(':id/utiliser')
  @RequiredRoles(...COMPLAINT_CATALOG_READ_ROLES)
  @ApiOperation({ summary: "Enregistrer l'utilisation d'une plainte (ranking)" })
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
