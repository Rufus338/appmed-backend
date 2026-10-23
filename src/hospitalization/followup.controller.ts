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
  Res,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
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
import {
  endSse,
  initSse,
  isAbortError,
  sendSse,
} from '../common/ai/sse.util';
import { extractPartialJsonStringField } from '../common/ai/json-stream.util';

@ApiTags('hospitalization-followup')
@Controller('hospitalization-followup')
@ApiBearerAuth('JWT')
@UseStaffGuards()
export class HospitalizationFollowUpController {
  private readonly logger = new Logger(HospitalizationFollowUpController.name);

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

  /**
   * Analyse IA d'un suivi en streaming (SSE).
   *
   * Le fournisseur renvoie du JSON ; on extrait progressivement le champ
   * `synthese` pour afficher un texte lisible pendant la génération, puis on
   * envoie l'analyse structurée complète dans `done`.
   */
  @Post('analyze/:followupId/stream')
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.IA_FOLLOWUPS)
  @RequiredRoles(...FOLLOWUP_READ_ROLES)
  async analyzeFollowupStream(
    @Param('followupId', ParseIntPipe) followupId: number,
    @GetMembership() membership: StaffMembership,
    @Res() res: Response,
  ) {
    initSse(res);
    const abortController = new AbortController();
    const onClose = () => abortController.abort();
    res.on('close', onClose);
    // Maintient la connexion ouverte pendant les phases de raisonnement longues.
    const keepAlive = setInterval(() => {
      if (!res.writableEnded && !res.destroyed) {
        res.write(': ping\n\n');
      }
    }, 15000);

    let raw = '';
    let emittedLength = 0;

    try {
      const userId = await this.legacyService.getUserIdFromStructureId(
        membership.structureId,
      );
      sendSse(res, 'start', {
        followupId,
        at: new Date().toISOString(),
      });

      const analysis = await this.iaService.analyzeExistingFollowupStream(
        followupId,
        userId,
        (text) => {
          raw += text;
          const synthese = extractPartialJsonStringField(raw, 'synthese');
          if (synthese.length > emittedLength) {
            sendSse(res, 'delta', {
              text: synthese.slice(emittedLength),
            });
            emittedLength = synthese.length;
          }
        },
        abortController.signal,
      );

      sendSse(res, 'done', {
        followupId,
        analyseIA: analysis,
        analyseStructuree: analysis,
      });
    } catch (error) {
      if (!abortController.signal.aborted && !isAbortError(error)) {
        const message =
          error instanceof Error
            ? error.message
            : "Erreur lors de la génération IA";
        this.logger.error(
          `Streaming analyse suivi ${followupId}: ${message}`,
        );
        sendSse(res, 'error', { message });
      }
    } finally {
      clearInterval(keepAlive);
      res.off?.('close', onClose);
      endSse(res);
    }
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
