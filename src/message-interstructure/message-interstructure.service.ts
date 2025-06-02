// src/message-interstructure/message-interstructure.service.ts

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  MessageInterStructure,
  MessageStatus,
} from './message-interstructure.entity';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Staff } from '../staff/staff.entity';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { NotificationService } from '../notification/notification.service';

@Injectable()
export class MessageInterStructureService {
  constructor(
    @InjectRepository(MessageInterStructure)
    private messageRepo: Repository<MessageInterStructure>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @InjectRepository(Patient)
    private patientRepo: Repository<Patient>,
    @InjectRepository(Staff)
    private staffRepo: Repository<Staff>,
    private notificationService: NotificationService,
  ) {}

  async create(senderUserId: number, dto: CreateMessageDto) {
    const senderUser = await this.userRepo.findOne({
      where: { id: senderUserId },
    });
    const receiverUser = await this.userRepo.findOne({
      where: { id: dto.receiverUserId },
    });
    const patient = await this.patientRepo.findOne({
      where: { id: dto.patientId },
    });

    if (!senderUser || !receiverUser || !patient) {
      throw new NotFoundException('Données invalides');
    }

    let receiverStaff: Staff | null = null;
    if (dto.receiverStaffId) {
      receiverStaff = await this.staffRepo.findOne({
        where: { id: dto.receiverStaffId },
      });
    }

    const message = this.messageRepo.create({
      senderUser,
      receiverUser,
      patient,
      type: dto.type,
      subject: dto.subject,
      content: dto.content,
      ...(receiverStaff && { receiverStaff }), // Ajoute receiverStaff seulement s'il n'est pas null
      status: MessageStatus.PENDING,
    });

    await this.messageRepo.save(message);

    // Notifier staff cible (voir NotificationService ci-dessous)
    await this.notificationService.notifyTransferMessage(message);

    return message;
  }

  async getIncomingMessages(receiverUserId: number) {
    return this.messageRepo.find({
      where: { receiverUser: { id: receiverUserId } },
      relations: ['senderUser', 'receiverUser', 'patient', 'receiverStaff'],
      order: { createdAt: 'DESC' },
    });
  }

  async getOutgoingMessages(senderUserId: number) {
    return this.messageRepo.find({
      where: { senderUser: { id: senderUserId } },
      relations: ['senderUser', 'receiverUser', 'patient', 'receiverStaff'],
      order: { createdAt: 'DESC' },
    });
  }

  async updateStatus(
    staffUserId: number,
    messageId: number,
    dto: UpdateStatusDto,
  ) {
    const message = await this.messageRepo.findOne({
      where: { id: messageId },
      relations: ['receiverUser', 'receiverStaff'],
    });
    if (!message) throw new NotFoundException('Message introuvable');

    message.status = dto.status;
    if (dto.status === MessageStatus.ACCEPTED) {
      message.transferredAt = new Date();
    }
    await this.messageRepo.save(message);

    await this.notificationService.notifyStatusUpdate(message);

    return message;
  }
}
