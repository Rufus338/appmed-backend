import { PartialType } from '@nestjs/swagger';
import { CreateDiagnosisDictionaryDto } from './create-diagnosis-dictionary.dto';

export class UpdateDiagnosisDictionaryDto extends PartialType(
  CreateDiagnosisDictionaryDto,
) {}
