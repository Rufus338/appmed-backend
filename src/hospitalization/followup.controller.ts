import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Request,
  Delete,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HospitalizationFollowUpService } from './followup.service';
import { FollowUpIAService } from './followup-ia.service';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  FOLLOWUP_CREATE_ROLES,
  FOLLOWUP_READ_ROLES,
  FOLLOWUP_UPDATE_ROLES,
  ADMIN_ONLY_ROLES,
} from '../staff/permissions/role-groups';

@ApiTags('hospitalization-followup')
@Controller('hospitalization-followup')
@ApiBearerAuth('JWT')
@UseStaffGuards()
export class HospitalizationFollowUpController {
  constructor(
    private readonly followupService: HospitalizationFollowUpService,
    private readonly iaService: FollowUpIAService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('single/:id')
  @ApiOperation({ summary: 'Get a specific followup by ID' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async findOne(@Param('id', ParseIntPipe) id: number, @Request() req: any) {
    return this.followupService.findOne(id);
  }

  @Get(':hospitalizationId')
  @RequiredRoles(...FOLLOWUP_READ_ROLES)
  @ApiOperation({ summary: 'Get all followups for a hospitalization' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async findAll(
    @Param('hospitalizationId', ParseIntPipe) hospitalizationId: number,
    @Request() req: any,
  ) {
    return this.followupService.findAllByHospitalization(hospitalizationId);
  }

  @Post(':hospitalizationId')
  @RequireDepartmentScope()
  @RequiredRoles(...FOLLOWUP_CREATE_ROLES)
  @ApiOperation({ summary: 'Create a new followup for a hospitalization' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async create(
    @Param('hospitalizationId', ParseIntPipe) hospitalizationId: number,
    @Body() createFollowupDto: any,
    @GetMembership() membership: StaffMembership,
  ) {
    // Adapter le DTO pour inclure l'ID d'hospitalisation
    const dto = {
      ...createFollowupDto,
      hospitalizationId,
    };

    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.followupService.create(dto, membership, userId);
  }

  @Post(':hospitalizationId/generate-ia-analysis')
  @RequiredRoles(...FOLLOWUP_CREATE_ROLES)
  @ApiOperation({
    summary: 'Generate contextual IA analysis for a new followup',
  })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async generateIAAnalysis(
    @Param('hospitalizationId', ParseIntPipe) hospitalizationId: number,
    @Body() followupData: any,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.iaService.generateContextualAnalysis(
      hospitalizationId,
      followupData,
    );
  }

  @Post('analyze/:followupId')
  @RequiredRoles(...FOLLOWUP_READ_ROLES)
  @ApiOperation({
    summary: 'Generate or regenerate IA analysis for an existing followup',
  })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async analyzeFollowup(
    @Param('followupId', ParseIntPipe) followupId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.iaService.analyzeExistingFollowup(followupId);
  }

  @Put('update/:followupId')
  @ApiOperation({ summary: 'Update an existing followup' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async update(
    @Param('followupId', ParseIntPipe) followupId: number,
    @Body() updateData: any,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.followupService.update(
      followupId,
      updateData,
      membership,
      userId,
    );
  }

  @Delete(':followupId')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: 'Delete a followup (ADMIN_LOCAL only)' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async remove(@Param('followupId', ParseIntPipe) followupId: number) {
    return this.followupService.delete(followupId);
  }
  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   */
}
