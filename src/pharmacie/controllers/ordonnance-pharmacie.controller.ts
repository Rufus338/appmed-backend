import { Controller, Get, Patch, Param, Body, Query, ParseIntPipe, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { OrdonnancePharmacieService } from '../services/ordonnance-pharmacie.service';
import { ValidationOrdonnanceDto } from '../dto/validation-ordonnance.dto';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { DISPENSATION_READ_ROLES } from '../../staff/permissions/role-groups';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - Ordonnances')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('pharmacie/ordonnances')
export class OrdonnancePharmacieController {
  constructor(private readonly service: OrdonnancePharmacieService) {}

  @Get()
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getOrdonnances(@ResolvedUserId() userId: number) {
    return this.service.getOrdonnancesEnAttente(userId);
  }

  @Get(':id')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  async getOrdonnance(@Param('id', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    return this.service.getOrdonnanceDetail(id, userId);
  }

  @Patch(':ligneId/valider')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  async validerLigne(@Param('ligneId', ParseIntPipe) id: number, @Body() dto: ValidationOrdonnanceDto, @ResolvedUserId() userId: number) {
    return this.service.validerLigne(id, userId, dto.commentaire);
  }

  @Patch(':ligneId/refuser')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  async refuserLigne(@Param('ligneId', ParseIntPipe) id: number, @Body() dto: ValidationOrdonnanceDto, @ResolvedUserId() userId: number) {
    return this.service.refuserLigne(id, userId, dto.commentaire || 'Refusé par le pharmacien');
  }
}
