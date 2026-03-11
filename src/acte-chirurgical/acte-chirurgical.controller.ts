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
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { CreateActeChirurgicalDto } from './dto/create-acte-chirurgical.dto';
import { UpdateActeChirurgicalDto } from './dto/update-acte-chirurgical.dto';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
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
import { StaffRole } from '../staff/entities/membership-role.entity';

@ApiTags('Actes chirurgicaux')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('acte-chirurgical')
export class ActeChirurgicalController {
  constructor(
    private readonly service: ActeChirurgicalService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer un acte chirurgical' })
  async create(
    @Body() dto: CreateActeChirurgicalDto,
    @GetMembership() membership: StaffMembership,
  ) {
    try {
      const userId = await this.getUserIdFromStructureId(
        membership.structureId,
      );
      return this.service.create(dto, membership, userId);
    } catch (error: any) {
      return {
        message: "Erreur lors de la création de l'acte chirurgical",
        error: error.message,
      };
    }
  }

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...ACTE_CHIRURGICAL_READ_ROLES)
  @ApiOperation({
    summary: 'Lister tous les actes chirurgicaux (pagination cursor-based)',
  })
  @ApiQuery({
    name: 'patientId',
    required: false,
    description: 'Filtrer par ID patient',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (fallback si cursor non fourni)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: "Nombre d'éléments par page",
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'Cursor pour pagination cursor-based',
  })
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Date de début (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    description: 'Date de fin (YYYY-MM-DD)',
  })
  async findAll(
    @GetMembership() membership: StaffMembership,
    @Query('patientId') patientId?: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.findAll(
      { user: { id: userId } },
      patientId,
      startDate,
      endDate,
      page,
      limit,
      cursor,
    );
  }

  @Get(':id')
  @RequiredRoles(...ACTE_CHIRURGICAL_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer un acte chirurgical' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.findOne(id, { user: { id: userId } });
  }

  @Patch(':id')
  @RequiredRoles(...ACTE_CHIRURGICAL_UPDATE_ROLES)
  @ApiOperation({ summary: 'Modifier un acte chirurgical' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateActeChirurgicalDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.update(id, dto, membership, userId);
  }

  @Delete(':id')
  @RequiredRoles(...ACTE_CHIRURGICAL_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer un acte chirurgical' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.remove(id, membership, userId);
  }

  @Patch(':id/valider')
  @RequiredRoles(...ACTE_CHIRURGICAL_UPDATE_ROLES)
  @ApiOperation({
    summary:
      "Valider un acte chirurgical et l'injecter dans le dossier médical",
  })
  async valider(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    return this.service.validerActe(id, membership, userId);
  }

  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   */
  private async getUserIdFromStructureId(structureId: string): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(structureId);
  }
}
