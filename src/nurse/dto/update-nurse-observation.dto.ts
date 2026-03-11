import { PartialType } from '@nestjs/swagger';
import { CreateNurseObservationDto } from './create-nurse-observation.dto';

export class UpdateNurseObservationDto extends PartialType(
  CreateNurseObservationDto,
) {}
