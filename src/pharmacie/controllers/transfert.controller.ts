import { Controller, Get, Post, Patch, Param, Body, Query, ParseIntPipe, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { TransfertService } from '../services/transfert.service';
import { CreateTransfertDto } from '../dto/create-transfert.dto';
import { StatutTransfert } from '../transfert-stock.entity';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - Transferts')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('pharmacie/transferts')
export class TransfertController {
  constructor(private readonly transfertService: TransfertService) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  async createTransfert(@Body() dto: CreateTransfertDto, @ResolvedUserId() userId: number, @GetMembership() m: StaffMembership) {
    return this.transfertService.createTransfert(dto, userId, m.id);
  }

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiQuery({ name: 'statut', required: false })
  async getTransferts(@ResolvedUserId() userId: number, @Query('statut') statut?: StatutTransfert) {
    return this.transfertService.getTransferts(userId, statut);
  }

  @Get(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  async getTransfert(@Param('id', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    return this.transfertService.getTransfert(id, userId);
  }

  @Patch(':id/valider')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  async validerTransfert(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateTransfertDto, @ResolvedUserId() userId: number, @GetMembership() m: StaffMembership) {
    return this.transfertService.validerTransfert(id, userId, dto, m.id);
  }
}
