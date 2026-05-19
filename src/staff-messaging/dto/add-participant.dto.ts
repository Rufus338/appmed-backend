import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { StaffConversationParticipantRole } from '../staff-conversation-participant.entity';

export class AddConversationParticipantDto {
  @IsUUID(4)
  membershipId!: string;

  @IsOptional()
  @IsEnum(StaffConversationParticipantRole)
  participantRole?: StaffConversationParticipantRole;
}
