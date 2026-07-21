import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  ParseIntPipe,
  UseGuards,
import { UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { LotService } from '../services/lot.service';
import { CreateLotDto } from '../dto/create-lot.dto';
import { StatutLot } from '../lot-medicament.entity';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - Lots')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('pharmacie/lots')
export class LotController {
  constructor(private readonly lotService: LotService) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer un lot de médicament' })
  async createLot(@Body() dto: CreateLotDto, @ResolvedUserId() userId: number) {
    return this.lotService.createLot(dto, userId);
  }

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Lister les lots' })
  @ApiQuery({ name: 'medicamentId', required: false, type: Number })
  @ApiQuery({ name: 'depotId', required: false, type: Number })
  @ApiQuery({ name: 'statut', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getLots(
    @ResolvedUserId() userId: number,
    @Query('medicamentId') medicamentId?: number,
    @Query('depotId') depotId?: number,
    @Query('statut') statut?: StatutLot,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.lotService.getLots(userId, {
      medicamentId: medicamentId ? Number(medicamentId) : undefined,
      depotId: depotId ? Number(depotId) : undefined,
      statut,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Détail d\'un lot' })
  async getLot(@Param('id', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    return this.lotService.getLot(id, userId);
  }

  @Patch(':id/rappeler')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Rappeler un lot' })
  async rappelerLot(
    @Param('id', ParseIntPipe) id: number,
    @Body('motif') motif: string,
    @ResolvedUserId() userId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.lotService.rappelerLot(id, userId, motif, membership.id);
  }
}
