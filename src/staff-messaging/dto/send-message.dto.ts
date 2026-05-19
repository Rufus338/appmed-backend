import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { StaffMessageType } from '../staff-message.entity';

export class SendMessageDto {
  @IsString()
  @Length(1, 5000)
  body!: string;

  @IsOptional()
  @IsEnum(StaffMessageType)
  type?: StaffMessageType;

  @IsOptional()
  @IsUUID(4)
  replyToMessageId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(4, { each: true })
  mentions?: string[];
}
