import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { SubstitutionService } from '../services/substitution.service';
import { CreateSubstitutionDto } from '../dto/create-substitution.dto';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';

@ApiTags('Pharmacie - Substitutions')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('pharmacie/substitutions')
export class SubstitutionController {
  constructor(
    private readonly substitutionService: SubstitutionService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer une règle de substitution' })
  async creerRegle(
    @Body() dto: CreateSubstitutionDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.substitutionService.creerRegle(dto, userId);
  }

  @Get('medicament/:medicamentId')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Équivalents thérapeutiques d\'un médicament' })
  async getEquivalents(
    @Param('medicamentId', ParseIntPipe) medicamentId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.substitutionService.getEquivalents(medicamentId, userId);
  }

  @Delete(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Supprimer une règle de substitution' })
  async supprimerRegle(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    await this.substitutionService.supprimerRegle(id, userId);
    return { message: 'Règle de substitution supprimée' };
  }
}
