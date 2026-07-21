import { Controller, Get, Post, Param, Body, ParseIntPipe, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { DepotService } from '../services/depot.service';
import { CreateDepotDto } from '../dto/create-depot.dto';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - Dépôts')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('pharmacie/depots')
export class DepotController {
  constructor(private readonly depotService: DepotService) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer un dépôt' })
  async createDepot(@Body() dto: CreateDepotDto, @ResolvedUserId() userId: number) {
    return this.depotService.createDepot(dto, userId);
  }

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Lister les dépôts' })
  async getDepots(@ResolvedUserId() userId: number) {
    return this.depotService.getDepots(userId);
  }

  @Get(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: "Détail d'un dépôt" })
  async getDepot(@Param('id', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    return this.depotService.getDepot(id, userId);
  }
}
