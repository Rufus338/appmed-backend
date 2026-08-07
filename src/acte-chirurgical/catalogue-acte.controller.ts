import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  ACTE_CHIRURGICAL_CREATE_ROLES,
  ACTE_CHIRURGICAL_READ_ROLES,
  ACTE_CHIRURGICAL_UPDATE_ROLES,
  ACTE_CHIRURGICAL_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { CatalogueActeService } from './catalogue-acte.service';
import { CatalogueActe } from './catalogue-acte.entity';

@ApiTags('Catalogue des actes (Bloc & Interventions)')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('acte-chirurgical/catalogue')
export class CatalogueActeController {
  constructor(
    private readonly service: CatalogueActeService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_READ_ROLES)
  @ApiOperation({ summary: 'Lister le catalogue des actes (avec prix, catégorie)' })
  async getCatalogue(@GetMembership() membership: StaffMembership) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.findAll(userId);
  }

  @Get('resoudre')
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_READ_ROLES)
  @ApiOperation({ summary: 'Résoudre un acte du catalogue par code (prix)' })
  @ApiQuery({ name: 'code', required: true, description: "Code de l'acte (ex: CESARIENNE)" })
  async resoudre(
    @Query('code') code: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.resoudreActe(code, userId);
  }

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_CREATE_ROLES)
  @ApiOperation({ summary: 'Ajouter un acte au catalogue' })
  async add(@Body() dto: any): Promise<CatalogueActe> {
    return this.service.add(dto);
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_UPDATE_ROLES)
  @ApiOperation({ summary: "Modifier un acte du catalogue (prix, dispo, etc.)" })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: any,
  ): Promise<CatalogueActe> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_DELETE_ROLES)
  @ApiOperation({ summary: "Retirer un acte du catalogue" })
  async remove(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ message: string }> {
    return this.service.remove(id);
  }

  private async getUserIdFromStructureId(structureId: string): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(structureId);
  }
}
