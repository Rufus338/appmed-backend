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
} from '@nestjs/common';
import { MessageInterStructureService } from './message-interstructure.service';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { StaffGuard } from '../staff/staff.guard';

@Controller('transfers')
@UseGuards(StaffGuard)
export class MessageInterStructureController {
  constructor(private readonly service: MessageInterStructureService) {}

  @Post()
  async create(@Request() req, @Body() dto: CreateMessageDto) {
    return this.service.create(req.user.userId, dto);
  }

  @Get('incoming')
  async getIncoming(@Request() req) {
    return this.service.getIncomingMessages(req.user.userId);
  }

  @Get('outgoing')
  async getOutgoing(@Request() req) {
    return this.service.getOutgoingMessages(req.user.userId);
  }

  @Patch(':id/status')
  async updateStatus(
    @Request() req,
    @Param('id') id: number,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.service.updateStatus(req.staff.id, +id, dto);
  }
}
