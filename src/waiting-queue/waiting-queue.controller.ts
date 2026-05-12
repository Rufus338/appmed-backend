import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  NotFoundException,
  Delete,
  HttpStatus,
  Patch,
  ParseIntPipe,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { WaitingQueueService } from './waiting-queue.service';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { CreateWaitingQueueDto } from './dto/create-waiting-queue.dto';
import { UpdateWaitingQueueStatusDto } from './dto/update-waiting-queue-status.dto';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  QUEUE_MANAGEMENT_ROLES,
  CLINICAL_READ_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { RoleScope, StaffRole } from '../staff/entities/membership-role.entity';

@ApiTags('waiting-queue')
@Controller('waiting-queue')
@ApiBearerAuth('JWT')
@UseStaffGuards()
export class WaitingQueueController {
  constructor(
    private readonly waitingQueueService: WaitingQueueService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Obtenir toutes les files d'attente" })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Liste de toutes les files d'attente",
  })
  @RequiredRoles(...CLINICAL_READ_ROLES)
  async getAllQueues() {
    return {
      message: "Liste des files d'attente récupérée avec succès",
      data: [],
    };
  }

  @Get('active')
  @ApiOperation({ summary: "Obtenir les files d'attente actives" })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Liste des files d'attente actives",
  })
  @RequiredRoles(...CLINICAL_READ_ROLES)
  async getActiveQueues() {
    return {
      message: "Files d'attente actives récupérées avec succès",
      data: [],
    };
  }

  @Get('department/:departmentId')
  @RequireDepartmentScope(false)
  @ApiOperation({ summary: "Obtenir la file d'attente d'un département" })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Liste des patients dans la file d'attente",
  })
  @RequiredRoles(...CLINICAL_READ_ROLES)
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async getDepartmentQueue(
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const effectiveDepartmentId = this.resolveDepartmentScope(
      departmentId,
      membership,
    );
    const queue = await this.waitingQueueService.getDepartmentQueue(
      effectiveDepartmentId,
    );

    return {
      message: "Liste des patients dans la file d'attente",
      data: queue,
    };
  }

  private resolveDepartmentScope(
    requestedDepartmentId: number,
    membership: StaffMembership,
  ): number {
    const hasGlobalAccess = this.hasGlobalDepartmentAccess(membership);

    if (requestedDepartmentId === 0) {
      if (hasGlobalAccess) {
        return 0;
      }

      if (membership.departmentId) {
        return membership.departmentId;
      }

      throw new ForbiddenException(
        "Aucun département accessible pour cette file d'attente",
      );
    }

    if (hasGlobalAccess) {
      return requestedDepartmentId;
    }

    if (membership.departmentId === requestedDepartmentId) {
      return requestedDepartmentId;
    }

    throw new ForbiddenException(
      `Accès refusé au département ${requestedDepartmentId}`,
    );
  }

  private hasGlobalDepartmentAccess(membership: StaffMembership): boolean {
    if (!membership.departmentId) {
      return true;
    }

    const activeRoles = membership.getActiveRoles();

    return activeRoles.some(
      (role) =>
        role.scope === RoleScope.GLOBAL ||
        role.role === StaffRole.ADMIN_HOPITAL ||
        role.role === StaffRole.MEDECIN_DIRECTEUR,
    );
  }

  @Get('patient/:patientId')
  @ApiOperation({
    summary: "Vérifier si un patient est dans la file d'attente",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Information sur la position du patient',
  })
  @RequiredRoles(...CLINICAL_READ_ROLES)
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async getPatientStatus(@Param('patientId', ParseIntPipe) patientId: number) {
    try {
      const isInQueue =
        await this.waitingQueueService.isPatientInQueue(patientId);

      if (!isInQueue) {
        return {
          message: "Le patient n'est pas dans la file d'attente",
          inQueue: false,
        };
      }

      const position =
        await this.waitingQueueService.getPatientPosition(patientId);
      return {
        message: "Le patient est dans la file d'attente",
        inQueue: true,
        position,
      };
    } catch (error: any) {
      return {
        message: 'Erreur lors de la vérification du statut du patient',
        inQueue: false,
        error: error.message,
      };
    }
  }

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...QUEUE_MANAGEMENT_ROLES)
  @ApiOperation({ summary: "Ajouter un patient à la file d'attente" })
  async addToQueue(
    @Body() createDto: CreateWaitingQueueDto,
    @GetMembership() membership: StaffMembership,
  ) {
    // ✅ Source de vérité: membership.structureId -> userId (tenant isolation)
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const queueData: any = {
      patientId: createDto.patientId,
      departmentId: createDto.departmentId,
      userId: userId,
    };

    if (createDto.priority) {
      queueData.priority = createDto.priority;
    }
    if (createDto.reasonForVisit) {
      queueData.reasonForVisit = createDto.reasonForVisit;
    }
    if (createDto.assignedStaffMembershipId) {
      queueData.assignedStaffMembershipId = createDto.assignedStaffMembershipId;
    }
    if (createDto.notes) {
      queueData.notes = createDto.notes;
    }

    const result = await this.waitingQueueService.addPatientToQueue(queueData);

    return {
      message: "Patient ajouté à la file d'attente avec succès",
      data: result,
    };
  }

  @Delete(':id')
  @RequiredRoles(...QUEUE_MANAGEMENT_ROLES)
  @ApiOperation({ summary: "Retirer un patient de la file d'attente" })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async removeFromQueue(@Param('id', ParseIntPipe) id: number) {
    await this.waitingQueueService.removePatientFromQueue(id);
    return {
      message: "Patient retiré de la file d'attente avec succès",
    };
  }

  @Patch(':id/status')
  @RequiredRoles(...QUEUE_MANAGEMENT_ROLES)
  @ApiOperation({ summary: "Mettre à jour le statut d'une entrée de file" })
  // ✅ HAUTE #4: Validation des paramètres d'URL avec ParseIntPipe
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWaitingQueueStatusDto,
  ) {
    const updated = await this.waitingQueueService.updateStatus(id, dto);
    if (!updated) {
      throw new NotFoundException('Entrée de file introuvable');
    }
    return {
      message: 'Statut mis à jour avec succès',
      data: updated,
    };
  }

  @Get('stats')
  @ApiOperation({
    summary: "Obtenir des statistiques en temps réel de la file d'attente",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Statistiques de la file d'attente",
  })
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @RequireDepartmentScope(false)
  async getStats(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const stats = await this.waitingQueueService.getStats(userId);
    return {
      message: 'Statistiques récupérées avec succès',
      data: stats,
    };
  }
}
