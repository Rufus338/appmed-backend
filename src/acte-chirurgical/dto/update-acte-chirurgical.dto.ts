import { PartialType } from '@nestjs/mapped-types';
import { CreateActeChirurgicalDto } from './create-acte-chirurgical.dto';

export class UpdateActeChirurgicalDto extends PartialType(
  CreateActeChirurgicalDto,
) {}
