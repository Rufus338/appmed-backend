import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { OrdonnancePharmacieService } from '../services/ordonnance-pharmacie.service';
import { ValidationOrdonnanceDto } from '../dto/validation-ordonnance.dto';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { DISPENSATION_READ_ROLES } from '../../staff/permissions/role-groups';

@ApiTags('Pharmacie - Ordonnances')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('pharmacie/ordonnances')
export class OrdonnancePharmacieController {
  constructor(
    private readonly ordonnancePharmacieService: OrdonnancePharmacieService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Ordonnances en attente de validation' })
  async getOrdonnances(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.ordonnancePharmacieService.getOrdonnancesEnAttente(userId);
  }

  @Get(':id')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Détail d\'une ordonnance (vue pharmacie)' })
  async getOrdonnance(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.ordonnancePharmacieService.getOrdonnanceDetail(id, userId);
  }

  @Patch(':ligneId/valider')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Valider une ligne d\'ordonnance' })
  async validerLigne(
    @Param('ligneId', ParseIntPipe) ligneId: number,
    @Body() dto: ValidationOrdonnanceDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.ordonnancePharmacieService.validerLigne(
      ligneId,
      userId,
      dto.commentaire,
    );
  }

  @Patch(':ligneId/refuser')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Refuser une ligne d\'ordonnance' })
  async refuserLigne(
    @Param('ligneId', ParseIntPipe) ligneId: number,
    @Body() dto: ValidationOrdonnanceDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.ordonnancePharmacieService.refuserLigne(
      ligneId,
      userId,
      dto.commentaire || 'Refusé par le pharmacien',
    );
  }
}
