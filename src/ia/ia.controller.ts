// ✅ ia.controller.ts - mis à jour avec rate limiting
import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  ParseIntPipe,
  UseGuards,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';

import { IAService } from './ia.service';

import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  IA_ACCESS_ROLES,
  ADMIN_ONLY_ROLES,
  SENIOR_MEDICAL_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
// GetIdentity and Identity are no longer used (parseInt(identity.id) UUID bug was fixed)
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../user/user.entity';
import { Quota } from '../quota/decorators/quota.decorator';
import { QuotaGuard } from '../quota/guards/quota.guard';
import { QuotaModuleType } from '../quota/quota.types';

@ApiTags('Intelligence Artificielle')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('ia')
export class IAController {
  private readonly logger = new Logger(IAController.name);

  constructor(
    private readonly iaService: IAService,
    private readonly legacyService: LegacyCompatibilityService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   * Retourne 0 si introuvable (userId n'est utilisé que pour le logging dans le service IA)
   */
  private async getUserIdFromStructureId(structureId: string): Promise<number> {
    try {
      const user = await this.userRepository.findOne({
        where: { publicId: structureId },
      });
      return user?.id ?? 0;
    } catch {
      return 0;
    }
  }

  // ========== ROUTE PRINCIPALE ==========

  @Get()
  @ApiOperation({
    summary: 'Statut du service IA',
    description:
      "Retourne le statut et les informations du service d'intelligence artificielle",
  })
  @ApiResponse({
    status: 200,
    description: 'Statut du service IA',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'active' },
        version: { type: 'string', example: '1.0' },
        services: { type: 'array', items: { type: 'string' } },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  async getIaStatus() {
    return {
      status: 'active',
      version: '1.0',
      services: [
        'Analyse de consultations',
        "Interprétation d'examens",
        'Génération de diagnostics différentiels',
        'Recommandations thérapeutiques',
      ],
      timestamp: new Date().toISOString(),
      message: 'Service IA opérationnel',
    };
  }

  // ========== ROUTES POUR LE STAFF (MÉDECINS, LABO) ==========

  @Post('consultation/:id/analyse')
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.IA_CONSULTATIONS)
  @RequiredRoles(...IA_ACCESS_ROLES)
  @ApiOperation({
    summary: 'Analyser une consultation avec IA',
    description: "Génère une analyse IA complète d'une consultation médicale",
  })
  @ApiParam({ name: 'id', description: 'ID de la consultation' })
  @ApiResponse({
    status: 200,
    description: 'Analyse IA générée avec succès',
    schema: {
      type: 'object',
      properties: {
        prompt: { type: 'string' },
        resultatIA: { type: 'string' },
        analyseStructuree: { type: 'object' },
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - Médecin requis',
  })
  @ApiResponse({
    status: 404,
    description: 'Consultation non trouvée',
  })
  async analyseConsultation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    const result = await this.iaService.analyseConsultationComplete(id, userId);
    return result;
  }

  // Route alternative pour compatibilité
  @Post('consultation/:id/analyse-complete')
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.IA_CONSULTATIONS)
  @RequiredRoles(...SENIOR_MEDICAL_ROLES)
  @ApiOperation({
    summary: 'Analyser une consultation avec IA (route alternative)',
    description: "Génère une analyse IA complète d'une consultation médicale",
  })
  @ApiParam({ name: 'id', description: 'ID de la consultation' })
  @ApiResponse({
    status: 200,
    description: 'Analyse IA générée avec succès',
  })
  async analyseConsultationComplete(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
    @Body() body: { useRealIA?: boolean } = {},
  ) {
    const userId = await this.getUserIdFromStructureId(membership.structureId);
    const result = await this.iaService.analyseConsultationComplete(
      id,
      userId,
      body.useRealIA,
    );
    return result;
  }

  // Route supprimée - Méthode analyseExamens n'existe plus dans IAService

  // Route supprimée - Méthode analyseExamens n'existe plus dans IAService

  // ========== ROUTES POUR LES PATIENTS ==========

  // Route supprimée - Méthode generateInterpretationExamenJson n'existe plus dans IAService

  // ========== ROUTES DE DIAGNOSTIC ==========

  @Get('health')
  @ApiOperation({
    summary: "Vérifier l'état du service IA",
    description: 'Endpoint de santé pour vérifier que le service IA fonctionne',
  })
  @ApiResponse({
    status: 200,
    description: 'Service IA opérationnel',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'healthy' },
        version: { type: 'string', example: '1.0' },
        timestamp: { type: 'string', format: 'date-time' },
      },
    },
  })
  async healthCheck() {
    return {
      status: 'healthy',
      version: '1.0',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('stats')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({
    summary: 'Obtenir les statistiques du service IA',
    description: "Statistiques d'utilisation du service IA (admins uniquement)",
  })
  @ApiResponse({
    status: 200,
    description: 'Statistiques du service IA',
  })
  async getStats() {
    return {
      message: 'Statistiques du service IA',
      data: {
        totalRequests: 0,
        averageResponseTime: 0,
        successRate: 100,
        lastUpdated: new Date().toISOString(),
      },
    };
  }

  // Routes de test supprimées - Plus nécessaires en production

  @Post('consultation/:id/analyse-automatique')
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.IA_CONSULTATIONS)
  @RequiredRoles(...IA_ACCESS_ROLES)
  @ApiOperation({
    summary: "Déclencher l'analyse automatique des données cliniques",
  })
  @ApiResponse({
    status: 200,
    description: 'Analyse automatique déclenchée avec succès',
  })
  @ApiResponse({ status: 404, description: 'Consultation non trouvée' })
  async declencherAnalyseAutomatique(
    @Param('id', ParseIntPipe) consultationId: number,
    @Body()
    body: {
      triggerSource:
        | 'PLAINTES'
        | 'EXAMEN_CLINIQUE'
        | 'SIGNES_VITAUX'
        | 'ANALYSE_CLINIQUE'
        | 'MANUEL';
    },
    @GetMembership() membership: StaffMembership,
  ) {
    this.logger.debug(
      `Déclenchement analyse automatique consultation ${consultationId} - Source: ${body.triggerSource}`,
    );

    try {
      // FIX: identity.id is a UUID string — parseInt() returns NaN. Resolve integer userId via structureId.
      const userId = await this.getUserIdFromStructureId(
        membership.structureId,
      );

      const result = await this.iaService.analyseAutomatiqueDonneesCliniques(
        consultationId,
        userId,
        body.triggerSource,
      );

      return {
        message: 'Analyse automatique déclenchée avec succès',
        data: {
          scoreConfiance: result.scoreConfiance,
          tempsAnalyse: result.tempsAnalyse,
          analyseIA: result.analyseIA,
        },
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(
        `Erreur analyse automatique consultation ${consultationId}: ${errorMessage}`,
      );
      throw error;
    }
  }
}
