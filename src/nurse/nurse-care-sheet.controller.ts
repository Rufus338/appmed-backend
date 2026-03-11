import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { NurseCareSheetService } from './nurse-care-sheet.service';
import { NurseCareSheetResponseDto } from './dto/nurse-care-sheet.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { NURSE_READ_ROLES } from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@ApiTags('Nurse Care Sheets')
@ApiBearerAuth()
@UseStaffGuards()
@Controller('nurse/care-sheets')
export class NurseCareSheetController {
  constructor(
    private readonly careSheetService: NurseCareSheetService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('patient/:patientId/date/:date')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: 'Générer la feuille de soins pour un patient et une date',
  })
  @ApiParam({ name: 'patientId', description: 'ID du patient' })
  @ApiParam({ name: 'date', description: 'Date (YYYY-MM-DD)' })
  @ApiResponse({
    status: 200,
    description: 'Feuille de soins générée',
    type: NurseCareSheetResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  async generateCareSheet(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Param('date') date: string,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseCareSheetResponseDto> {
    return await this.careSheetService.generateCareSheet(
      patientId,
      date,
      membership,
    );
  }

  @Get('patient/:patientId/summary')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({ summary: 'Générer un résumé des soins sur une période' })
  @ApiParam({ name: 'patientId', description: 'ID du patient' })
  @ApiQuery({ name: 'startDate', description: 'Date de début (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', description: 'Date de fin (YYYY-MM-DD)' })
  @ApiResponse({
    status: 200,
    description: 'Résumé des soins généré',
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  async getCareSheetSummary(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @GetMembership() membership: StaffMembership,
  ) {
    return await this.careSheetService.getCareSheetSummary(
      patientId,
      startDate,
      endDate,
      membership,
    );
  }
}
