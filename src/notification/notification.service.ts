// src/notification/notification.service.ts

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { MessageInterStructure } from '../message-interstructure/message-interstructure.entity';
import { Staff, StaffRole } from '../staff/staff.entity';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Staff)
    private staffRepo: Repository<Staff>,
  ) {}

  async notifyTransferMessage(message: MessageInterStructure) {
    let staffToNotify: Staff[] = [];

    // Si un staff précis est ciblé
    if (message.receiverStaff) {
      staffToNotify = [message.receiverStaff];
    } else {
      // Notifier tous les ADMIN_LOCAL et MEDECIN de la structure destinataire
      staffToNotify = await this.staffRepo.find({
        where: {
          user: { id: message.receiverUser.id },
          role: In([StaffRole.ADMIN_LOCAL, StaffRole.MEDECIN]),
        },
      });
    }

    for (const staff of staffToNotify) {
      // Simuler notification (ex. : envoyer email, notification in-app, etc.)
      console.log(`Notification envoyée à : ${staff.nom} (${staff.role})`);
    }
  }

  async notifyStatusUpdate(message: MessageInterStructure) {
    // Ici, on pourrait notifier l'émetteur (senderUser), le staff destinataire, etc.
    console.log(
      `Statut du transfert mis à jour : ${message.status} (Transfert #${message.id})`,
    );
  }
}
