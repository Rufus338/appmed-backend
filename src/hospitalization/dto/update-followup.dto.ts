import { PartialType } from '@nestjs/swagger';
import { CreateFollowUpDto } from './create-followup.dto';

export class UpdateFollowUpDto extends PartialType(CreateFollowUpDto) {}





