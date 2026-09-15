import { PartialType } from '@nestjs/swagger';
import { CreateCataloguePlainteDto } from './create-catalogue-plainte.dto';

export class UpdateCataloguePlainteDto extends PartialType(
  CreateCataloguePlainteDto,
) {}
