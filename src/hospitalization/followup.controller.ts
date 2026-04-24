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
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HospitalizationFollowUpService } from './followup.service';
import { FollowUpIAService } from './followup-ia.service';
import { CreateFollowUpDto } from './dto/create-followup.dto';
import { UpdateFollowUpDto } from './dto/update-followup.dto';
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
import { Quota } from '../quota/decorators/quota.decorator';
import { QuotaGuard } from '../quota/guards/quota.guard';
import { QuotaModuleType } from '../quota/quota.types';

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
  @RequiredRoles(...FOLLOWUP_READ_ROLES)
  @ApiOperation({ summary: 'Get a specific followup by ID' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.followupService.findOne(id, membership, userId);
  }

  @Get(':hospitalizationId')
  @RequiredRoles(...FOLLOWUP_READ_ROLES)
  @ApiOperation({ summary: 'Get all followups for a hospitalization' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async findAll(
    @Param('hospitalizationId', ParseIntPipe) hospitalizationId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.followupService.findAllByHospitalization(
      hospitalizationId,
      membership,
      userId,
    );
  }

  @Post(':hospitalizationId')
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.FOLLOWUPS)
  @RequireDepartmentScope()
  @RequiredRoles(...FOLLOWUP_CREATE_ROLES)
  @ApiOperation({ summary: 'Create a new followup for a hospitalization' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async create(
    @Param('hospitalizationId', ParseIntPipe) hospitalizationId: number,
    @Body() createFollowupDto: CreateFollowUpDto,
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
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.IA_FOLLOWUPS)
  @RequiredRoles(...FOLLOWUP_CREATE_ROLES)
  @ApiOperation({
    summary: 'Generate contextual IA analysis for a new followup',
  })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async generateIAAnalysis(
    @Param('hospitalizationId', ParseIntPipe) hospitalizationId: number,
    @Body() followupData: CreateFollowUpDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.iaService.generateContextualAnalysis(
      hospitalizationId,
      followupData,
      userId,
    );
  }

  @Post('analyze/:followupId')
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.IA_FOLLOWUPS)
  @RequiredRoles(...FOLLOWUP_READ_ROLES)
  @ApiOperation({
    summary: 'Generate or regenerate IA analysis for an existing followup',
  })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async analyzeFollowup(
    @Param('followupId', ParseIntPipe) followupId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.iaService.analyzeExistingFollowup(followupId, userId);
  }

  @Put('update/:followupId')
  @RequiredRoles(...FOLLOWUP_UPDATE_ROLES)
  @ApiOperation({ summary: 'Update an existing followup' })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async update(
    @Param('followupId', ParseIntPipe) followupId: number,
    @Body() updateData: UpdateFollowUpDto,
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
  async remove(
    @Param('followupId', ParseIntPipe) followupId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.followupService.delete(followupId, membership, userId);
  }
  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   */
}
