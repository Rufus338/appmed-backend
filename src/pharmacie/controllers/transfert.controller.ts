import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { TransfertService } from '../services/transfert.service';
import { CreateTransfertDto } from '../dto/create-transfert.dto';
import { StatutTransfert } from '../transfert-stock.entity';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';

@ApiTags('Pharmacie - Transferts')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('pharmacie/transferts')
export class TransfertController {
  constructor(
    private readonly transfertService: TransfertService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer un transfert inter-dépôts' })
  async createTransfert(
    @Body() dto: CreateTransfertDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.transfertService.createTransfert(dto, userId, membership.id);
  }

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Lister les transferts' })
  @ApiQuery({ name: 'statut', required: false })
  async getTransferts(
    @GetMembership() membership: StaffMembership,
    @Query('statut') statut?: StatutTransfert,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.transfertService.getTransferts(userId, statut);
  }

  @Get(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Détail d\'un transfert' })
  async getTransfert(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.transfertService.getTransfert(id, userId);
  }

  @Patch(':id/valider')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Valider un transfert (décrémente source, incrémente dest.)' })
  async validerTransfert(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateTransfertDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.transfertService.validerTransfert(id, userId, dto, membership.id);
  }
}
