import { PartialType } from '@nestjs/swagger';
import { CreateTreatmentProtocolDto } from './create-treatment-protocol.dto';

export class UpdateTreatmentProtocolDto extends PartialType(
  CreateTreatmentProtocolDto,
) {}
