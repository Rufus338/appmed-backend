import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { NotificationModule } from '../notification/notification.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffMessagingController } from './staff-messaging.controller';
import { StaffConversationParticipant } from './staff-conversation-participant.entity';
import { StaffConversation } from './staff-conversation.entity';
import { StaffMessageEncryptionService } from './message-encryption.service';
import { StaffMessage } from './staff-message.entity';
import { StaffMessagingGateway } from './staff-messaging.gateway';
import { StaffMessagingService } from './staff-messaging.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Identity,
      StaffConversation,
      StaffConversationParticipant,
      StaffMessage,
      StaffMembership,
    ]),
    JwtModule,
    SecurityModule,
    NotificationModule,
  ],
  controllers: [StaffMessagingController],
  providers: [
    StaffMessagingService,
    StaffMessagingGateway,
    StaffMessageEncryptionService,
  ],
  exports: [StaffMessagingService],
})
export class StaffMessagingModule {}
