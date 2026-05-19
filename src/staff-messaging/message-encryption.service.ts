import { Injectable } from '@nestjs/common';
import {
  EncryptionContext,
  EncryptionService,
} from '../security/encryption/encryption.service';

interface MessageEncryptionContext {
  messageId: string;
  conversationId: string;
  structureId: string;
  senderMembershipId: string;
}

@Injectable()
export class StaffMessageEncryptionService {
  constructor(private readonly encryptionService: EncryptionService) {}

  encryptBody(body: string, context: MessageEncryptionContext): string {
    return (
      this.encryptionService.encrypt(body, this.buildContext(context)) ?? body
    );
  }

  decryptBody(
    encryptedBody: string | null | undefined,
    context: MessageEncryptionContext,
  ): string | null {
    if (!encryptedBody) {
      return null;
    }

    return (
      this.encryptionService.decrypt(
        encryptedBody,
        this.buildContext(context),
      ) ?? null
    );
  }

  private buildContext(context: MessageEncryptionContext): EncryptionContext {
    return {
      tenantId: context.structureId,
      entityName: 'staff_message',
      fieldName: 'body',
      purpose: 'staff-secure-messaging',
      subjectId: context.messageId,
      additionalAuthenticatedData: {
        conversationId: context.conversationId,
        structureId: context.structureId,
        senderMembershipId: context.senderMembershipId,
      },
    };
  }
}
