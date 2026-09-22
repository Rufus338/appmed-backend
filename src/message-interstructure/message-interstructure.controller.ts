// src/message-interstructure/message-interstructure.controller.ts

import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Param,
  Patch,
  Request,
  ParseIntPipe,
} from '@nestjs/common';
import { MessageInterStructureService } from './message-interstructure.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { AvisResponseDto } from './dto/avis-response.dto';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import { MembershipGuard } from '../staff/guards/membership.guard';
import { TenantIsolationGuard } from '../common/guards/tenant-isolation.guard';
import { DepartmentScopeGuard } from '../staff/guards/department-scope.guard';
import { TransferPermissionGuard } from './guards/transfer-permission.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  RequireTransferPermission,
  TransferAction,
} from './decorators/transfer-permissions.decorator';

@Controller('transfers')
@UseGuards(
  SecureAuthGuard,
  MembershipGuard,
  TenantIsolationGuard,
  DepartmentScopeGuard,
  TransferPermissionGuard,
)
export class MessageInterStructureController {
  constructor(
    private readonly service: MessageInterStructureService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequireTransferPermission(TransferAction.READ_MESSAGES)
  async findAll(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.findAll(userId);
  }

  @Post()
  @RequireTransferPermission(TransferAction.CREATE_MESSAGE)
  async create(
    @GetMembership() membership: StaffMembership,
    @Body() dto: CreateMessageDto,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.create(userId, dto);
  }

  @Get('incoming')
  @RequireTransferPermission(TransferAction.READ_MESSAGES)
  async getIncoming(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.getIncomingMessages(userId);
  }

  @Get('outgoing')
  @RequireTransferPermission(TransferAction.READ_MESSAGES)
  async getOutgoing(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.getOutgoingMessages(userId);
  }

  @Get('available-structures')
  @RequireTransferPermission(TransferAction.READ_MESSAGES)
  async getAvailableStructures(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.getAvailableStructures(userId);
  }

  @Get('my-patients')
  @RequireTransferPermission(TransferAction.READ_MESSAGES)
  async getMyPatients(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.getPatientsOfStructure(userId);
  }

  @Get('patient/:patientId/medical-summary')
  @RequireTransferPermission(TransferAction.CREATE_MESSAGE)
  async getMedicalSummary(
    @GetMembership() membership: StaffMembership,
    @Param('patientId', ParseIntPipe) patientId: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.service.generateMedicalSummary(patientId, userId);
  }

  @Post(':id/respond-avis')
  @RequireTransferPermission(TransferAction.RESPOND_AVIS)
  async respondToAvis(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AvisResponseDto,
  ) {
    return this.service.respondToAvis(id, membership.id, dto);
  }

  @Patch(':id/status')
  @RequireTransferPermission(TransferAction.UPDATE_STATUS)
  async updateStatus(
    @GetMembership() membership: StaffMembership,
    @Param('id') id: number,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.service.updateStatus(membership.id, +id, dto);
  }

  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   */
}
