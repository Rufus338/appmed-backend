import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsNotEmpty } from 'class-validator';
import { NurseActionResponseDto } from './nurse-action-response.dto';
import { NurseMedicationAdministrationResponseDto } from './nurse-medication-administration-response.dto';
import { NurseObservationResponseDto } from './nurse-observation-response.dto';

export class GetNurseCareSheetDto {
  @ApiProperty({
    description: 'ID du patient',
    example: 1,
  })
  @IsNotEmpty()
  @Type(() => Number)
  @IsInt()
  patientId!: number;

  @ApiProperty({
    description: 'Date pour la feuille de soins (format YYYY-MM-DD)',
    example: '2024-01-15',
  })
  @IsNotEmpty()
  @IsDateString()
  date!: string;
}

export class NurseCareSheetResponseDto {
  @ApiProperty() @Expose() patientId!: number;

  @ApiProperty() @Expose() patientName!: string;

  @ApiProperty() @Expose() date!: string;

  @ApiProperty({ type: [NurseActionResponseDto] })
  @Type(() => NurseActionResponseDto)
  @Expose()
  actions!: NurseActionResponseDto[];

  @ApiProperty({ type: [NurseMedicationAdministrationResponseDto] })
  @Type(() => NurseMedicationAdministrationResponseDto)
  @Expose()
  medicationAdministrations!: NurseMedicationAdministrationResponseDto[];

  @ApiProperty({ type: [NurseObservationResponseDto] })
  @Type(() => NurseObservationResponseDto)
  @Expose()
  observations!: NurseObservationResponseDto[];

  @ApiProperty() @Expose() totalActions!: number;

  @ApiProperty() @Expose() completedActions!: number;

  @ApiProperty() @Expose() pendingActions!: number;

  @ApiProperty() @Expose() totalMedications!: number;

  @ApiProperty() @Expose() administeredMedications!: number;

  @ApiProperty() @Expose() missedMedications!: number;
}
