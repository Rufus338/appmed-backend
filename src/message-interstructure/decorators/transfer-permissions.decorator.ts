// src/message-interstructure/decorators/transfer-permissions.decorator.ts

import { SetMetadata } from '@nestjs/common';
import { StaffRole } from '../../staff/entities/membership-role.entity';

export const TRANSFER_PERMISSIONS_KEY = 'transfer_permissions';

// Définir les permissions pour les actions de transfert
export enum TransferAction {
  CREATE_MESSAGE = 'CREATE_MESSAGE',       // Créer un message (TRANSFERT ou AVIS)
  RESPOND_AVIS = 'RESPOND_AVIS',          // Répondre à un AVIS
  UPDATE_STATUS = 'UPDATE_STATUS',         // Accepter/Refuser
  READ_MESSAGES = 'READ_MESSAGES',         // Lire les messages
}

// Mapping des actions aux rôles autorisés (utilise les nouveaux rôles)
export const TRANSFER_PERMISSIONS = {
  [TransferAction.CREATE_MESSAGE]: [
    StaffRole.ADMIN_HOPITAL,
    StaffRole.MEDECIN_DIRECTEUR,
    StaffRole.MEDECIN_CHEF_SERVICE,
    StaffRole.MEDECIN_SUPERVISEUR,
    StaffRole.MEDECIN_SIMPLE,
  ],
  [TransferAction.RESPOND_AVIS]: [
    StaffRole.ADMIN_HOPITAL,
    StaffRole.MEDECIN_DIRECTEUR,
    StaffRole.MEDECIN_CHEF_SERVICE,
    StaffRole.MEDECIN_SUPERVISEUR,
    StaffRole.MEDECIN_SIMPLE,
  ],
  [TransferAction.UPDATE_STATUS]: [
    StaffRole.ADMIN_HOPITAL,
    StaffRole.MEDECIN_DIRECTEUR,
    StaffRole.MEDECIN_CHEF_SERVICE,
    StaffRole.MEDECIN_SUPERVISEUR,
    StaffRole.MEDECIN_SIMPLE,
  ],
  [TransferAction.READ_MESSAGES]: [
    StaffRole.ADMIN_HOPITAL,
    StaffRole.MEDECIN_DIRECTEUR,
    StaffRole.MEDECIN_CHEF_SERVICE,
    StaffRole.MEDECIN_SUPERVISEUR,
    StaffRole.MEDECIN_SIMPLE,
    StaffRole.INFIRMIER_CHEF,
    StaffRole.INFIRMIER_SUPERVISEUR,
    StaffRole.INFIRMIER_SIMPLE,
    StaffRole.SECRETAIRE,
  ],
};

export const RequireTransferPermission = (action: TransferAction) =>
  SetMetadata(TRANSFER_PERMISSIONS_KEY, action);


