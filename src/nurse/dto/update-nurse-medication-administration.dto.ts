import { PartialType } from '@nestjs/swagger';
import { CreateNurseMedicationAdministrationDto } from './create-nurse-medication-administration.dto';

export class UpdateNurseMedicationAdministrationDto extends PartialType(
  CreateNurseMedicationAdministrationDto,
) {}
