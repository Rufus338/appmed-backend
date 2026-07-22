import { Controller, Get, Param, ParseIntPipe, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { DispensationService } from '../services/dispensation.service';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { DISPENSATION_READ_ROLES } from '../../staff/permissions/role-groups';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - FHIR R4')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('fhir/MedicationDispense')
export class PharmacieFhirController {
  constructor(private readonly dispensationService: DispensationService) {}

  @Get(':id')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'FHIR R4 MedicationDispense' })
  async getMedicationDispense(@Param('id', ParseIntPipe) id: number, @ResolvedUserId() userId: number) {
    const d = await this.dispensationService.findOne(id, userId);
    return {
      resourceType: 'MedicationDispense',
      id: String(d.id),
      status: d.statut === 'COMPLETE' ? 'completed' : 'in-progress',
      medicationReference: { display: `Dispensation #${d.id}` },
      subject: { reference: `Patient/${d.patientId}` },
      whenHandedOver: d.dateDispensation?.toISOString(),
      performer: [{ actor: { reference: `Practitioner/${d.dispensateurMembershipId || 'unknown'}` } }],
      quantity: { value: 1, unit: 'dispensation' },
    };
  }
}
