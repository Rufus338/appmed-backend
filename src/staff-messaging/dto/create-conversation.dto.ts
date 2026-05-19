import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { StaffConversationType } from '../staff-conversation.entity';

export class CreateConversationDto {
  @IsEnum(StaffConversationType)
  type!: StaffConversationType;

  @IsOptional()
  @IsString()
  @Length(1, 180)
  title?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(50)
  @IsUUID(4, { each: true })
  participantMembershipIds?: string[];

  @IsOptional()
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @IsInt()
  patientId?: number;

  @IsOptional()
  @IsString()
  @Length(1, 5000)
  initialMessage?: string;
}
