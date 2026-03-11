import { Controller, Get, Post, Body } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
} from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { QUEUE_MANAGEMENT_ROLES } from '../staff/permissions/role-groups';

@ApiTags('Queue')
@Controller('queue')
@ApiBearerAuth()
@UseStaffGuards()
export class QueueController {
  @Get()
  @ApiOperation({ summary: "Obtenir la file d'attente générale" })
  @ApiResponse({
    status: 200,
    description: "File d'attente récupérée avec succès",
  })
  async getQueue() {
    return {
      message: "File d'attente récupérée avec succès",
      data: [],
    };
  }

  @Get('status')
  @ApiOperation({ summary: "Obtenir le statut de la file d'attente" })
  @ApiResponse({ status: 200, description: "Statut de la file d'attente" })
  @RequiredRoles(...QUEUE_MANAGEMENT_ROLES)
  async getQueueStatus() {
    return {
      message: "Statut de la file d'attente récupéré avec succès",
      data: {
        totalPatients: 0,
        averageWaitTime: 0,
        isActive: true,
        lastUpdate: new Date().toISOString(),
      },
    };
  }

  @Post('add')
  @ApiOperation({ summary: "Ajouter un patient à la file d'attente" })
  @ApiResponse({
    status: 201,
    description: "Patient ajouté à la file d'attente",
  })
  @RequiredRoles(...QUEUE_MANAGEMENT_ROLES)
  async addToQueue(@Body() data: any) {
    return {
      message: "Patient ajouté à la file d'attente avec succès",
      data: {
        id: 1,
        patientId: data.patientId,
        priority: data.priority || 'NORMAL',
        addedAt: new Date().toISOString(),
      },
    };
  }
}
