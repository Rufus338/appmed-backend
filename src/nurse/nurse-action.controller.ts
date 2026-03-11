import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { NurseActionService } from './nurse-action.service';
import { CreateNurseActionDto } from './dto/create-nurse-action.dto';
import { UpdateNurseActionDto } from './dto/update-nurse-action.dto';
import { GetNurseActionsDto } from './dto/get-nurse-actions.dto';
import { NurseAction, NurseActionStatus } from './nurse-action.entity';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  NURSE_READ_ROLES,
  NURSE_ACTION_ROLES,
  ADMIN_ONLY_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { StaffRole } from '../staff/entities/membership-role.entity';

@ApiTags('Actions Infirmières')
@ApiBearerAuth()
@UseStaffGuards()
@Controller('nurse-actions')
export class NurseActionController {
  private readonly logger = new Logger(NurseActionController.name);

  constructor(
    private readonly nurseActionService: NurseActionService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Créer une nouvelle action infirmière' })
  @ApiResponse({ status: 201, description: 'Action créée avec succès.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  async create(
    @Body() createDto: CreateNurseActionDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseAction> {
    return await this.nurseActionService.createAction(createDto, membership);
  }

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({ summary: 'Lister les actions infirmières avec pagination' })
  @ApiResponse({
    status: 200,
    description: 'Liste des actions récupérée avec succès.',
  })
  async findAll(
    @Query() query: any,
    @GetMembership() membership: StaffMembership,
  ) {
    // Mapper 'status' (venant du frontend) vers 'statut' (attendu par le backend)
    const mappedQuery: GetNurseActionsDto = {
      ...query,
      statut: query.status || query.statut, // Accepter les deux formats
      limit: query.limit ? Number(query.limit) : 1000, // Augmenter la limite par défaut
      page: query.page ? Number(query.page) : 1,
    };
    // Supprimer 'status' si présent pour éviter la confusion
    delete (mappedQuery as any).status;

    this.logger.log(
      `🔍 Récupération des actions avec query: ${JSON.stringify(mappedQuery)}`,
    );
    const result = await this.nurseActionService.findAllPaginated(
      mappedQuery,
      membership,
    );
    this.logger.log(
      `✅ ${result.data.length} actions trouvées sur ${result.meta.total} total`,
    );
    this.logger.log(
      `📦 Structure de la réponse: { data: Array(${result.data.length}), meta: { total: ${result.meta.total}, page: ${result.meta.page}, limit: ${result.meta.limit} } }`,
    );
    return result;
  }

  @Get(':id')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer une action infirmière par ID' })
  @ApiParam({ name: 'id', description: "ID de l'action" })
  @ApiResponse({ status: 200, description: 'Action trouvée.' })
  @ApiResponse({ status: 404, description: 'Action non trouvée.' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseAction> {
    return await this.nurseActionService.findOne(id, membership);
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Modifier une action infirmière' })
  @ApiParam({ name: 'id', description: "ID de l'action" })
  @ApiResponse({ status: 200, description: 'Action modifiée avec succès.' })
  @ApiResponse({ status: 404, description: 'Action non trouvée.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateNurseActionDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseAction> {
    return await this.nurseActionService.updateAction(
      id,
      updateDto,
      membership,
    );
  }

  @Patch(':id/status')
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: "Modifier le statut d'une action infirmière" })
  @ApiParam({ name: 'id', description: "ID de l'action" })
  @ApiQuery({
    name: 'status',
    enum: NurseActionStatus,
    description: 'Nouveau statut',
  })
  @ApiResponse({ status: 200, description: 'Statut modifié avec succès.' })
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Query('status') status: NurseActionStatus,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseAction> {
    return await this.nurseActionService.updateStatus(id, status, membership);
  }

  @Patch(':id/complete')
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Terminer une action infirmière' })
  @ApiParam({ name: 'id', description: "ID de l'action" })
  @ApiResponse({ status: 200, description: 'Action terminée avec succès.' })
  @ApiResponse({ status: 404, description: 'Action non trouvée.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  async complete(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { heureFin?: string; remarques?: string },
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseAction> {
    // Utiliser updateStatus pour mettre le statut à DONE
    const action = await this.nurseActionService.updateStatus(
      id,
      NurseActionStatus.DONE,
      membership,
    );

    // Si des remarques ou une heure de fin personnalisée sont fournies, mettre à jour
    if (body.remarques || body.heureFin) {
      const updateDto: UpdateNurseActionDto = {};
      if (body.remarques) {
        updateDto.remarques = body.remarques;
      }
      if (body.heureFin) {
        updateDto.heureFin = body.heureFin;
      }
      return await this.nurseActionService.updateAction(
        id,
        updateDto,
        membership,
      );
    }

    return action;
  }

  @Delete(':id')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: 'Supprimer une action infirmière' })
  @ApiParam({ name: 'id', description: "ID de l'action" })
  @ApiResponse({ status: 204, description: 'Action supprimée avec succès.' })
  @ApiResponse({ status: 404, description: 'Action non trouvée.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<void> {
    await this.nurseActionService.removeAction(id, membership);
  }

  @Get('patient/:patientId/date/:date')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer les actions d'un patient pour une date donnée",
  })
  @ApiParam({ name: 'patientId', description: 'ID du patient' })
  @ApiParam({ name: 'date', description: 'Date (YYYY-MM-DD)' })
  @ApiResponse({ status: 200, description: 'Actions récupérées avec succès.' })
  async findByPatientAndDate(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Param('date') date: string,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseAction[]> {
    return await this.nurseActionService.findByPatientAndDate(
      patientId,
      date,
      membership,
    );
  }
}
