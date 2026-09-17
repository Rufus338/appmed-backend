import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { DiagnosisClinicalStatus } from '../enums/clinical-diagnosis.enums';

export class UpdateDiagnosisStatusDto {
  @ApiProperty({ enum: DiagnosisClinicalStatus })
  @IsEnum(DiagnosisClinicalStatus)
  clinicalStatus!: DiagnosisClinicalStatus;
}
