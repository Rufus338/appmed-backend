import { Controller, Get, Post, Delete, Param, Body, ParseIntPipe, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { SubstitutionService } from '../services/substitution.service';
import { CreateSubstitutionDto } from '../dto/create-substitution.dto';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - Substitutions')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('pharmacie/substitutions')
export class SubstitutionController {
  constructor(private readonly substitutionService: SubstitutionService) {}

  @Post()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  async creerRegle(@Body() dto: CreateSubstitutionDto, @ResolvedUserId() userId: number) {
    return this.substitutionService.creerRegle(dto, userId);
  }

  @Get('medicament/:medicamentId')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  async getEquivalents(@Param('medicamentId', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    return this.substitutionService.getEquivalents(id, userId);
  }

  @Delete(':id')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  async supprimerRegle(@Param('id', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    await this.substitutionService.supprimerRegle(id, userId);
    return { message: 'Règle supprimée' };
  }
}
