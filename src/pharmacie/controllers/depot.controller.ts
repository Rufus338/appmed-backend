import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { DepotService } from '../services/depot.service';
import { CreateDepotDto } from '../dto/create-depot.dto';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';

@ApiTags('Pharmacie - Dépôts')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('pharmacie/depots')
export class DepotController {
  constructor(
    private readonly depotService: DepotService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer un dépôt' })
  async createDepot(
    @Body() dto: CreateDepotDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.depotService.createDepot(dto, userId);
  }

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Lister les dépôts' })
  async getDepots(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.depotService.getDepots(userId);
  }

  @Get(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Détail d\'un dépôt' })
  async getDepot(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.depotService.getDepot(id, userId);
  }
}
