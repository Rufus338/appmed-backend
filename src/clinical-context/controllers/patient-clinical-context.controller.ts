import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { PATIENT_READ_ROLES } from '../../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { PatientClinicalContextDto } from '../dto/patient-clinical-context.dto';
import { PatientClinicalContextService } from '../services/patient-clinical-context.service';

@ApiTags('Clinical Context')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('patients')
export class PatientClinicalContextController {
  constructor(
    private readonly patientClinicalContextService: PatientClinicalContextService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get(':id/clinical-context')
  @RequiredRoles(...PATIENT_READ_ROLES)
  @ApiOperation({
    summary: 'Récupérer le contexte clinique agrégé d’un patient',
    description:
      'Endpoint additif du Clinical Continuity Engine. Agrège facts, observations et fallback legacy sans modifier les workflows existants.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    required: true,
    description: 'ID du patient',
  })
  @ApiResponse({
    status: 200,
    type: PatientClinicalContextDto,
    description: 'Contexte clinique agrégé du patient',
  })
  @ApiResponse({ status: 404, description: 'Patient introuvable' })
  async getPatientClinicalContext(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<PatientClinicalContextDto> {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);
    return this.patientClinicalContextService.getPatientClinicalContext(
      id,
      userId,
      membership,
    );
  }
}
