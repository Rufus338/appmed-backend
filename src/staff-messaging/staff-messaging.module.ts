import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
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
import { SubscriptionModule } from '../subscription/subscription.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { StaffMessagingGuard } from '../subscription/guards/staff-messaging.guard';
import { User } from '../user/user.entity';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      Identity,
      StaffConversation,
      StaffConversationParticipant,
      StaffMessage,
      StaffMembership,
      User,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => ({
        secret:
          cs.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: {
          expiresIn: cs.get<string>('JWT_EXPIRATION') || '3600s',
        } as any,
      }),
      inject: [ConfigService],
    }),
    SecurityModule,
    NotificationModule,
    SubscriptionModule,
    forwardRef(() => DeploymentModule),
  ],
  controllers: [StaffMessagingController],
  providers: [
    StaffMessagingService,
    StaffMessagingGateway,
    StaffMessageEncryptionService,
    StaffMessagingGuard,
  ],
  exports: [StaffMessagingService, StaffMessagingGuard],
})
export class StaffMessagingModule {}
