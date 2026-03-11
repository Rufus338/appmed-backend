import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { NurseActionType, NurseActionStatus } from '../nurse-action.entity';

export class PatientBasicResponseDto {
  @ApiProperty() @Expose() id!: number;
  @ApiProperty() @Expose() firstName!: string;
  @ApiProperty() @Expose() lastName!: string;
}

export class StaffBasicResponseDto {
  @ApiProperty() @Expose() id!: number;
  @ApiProperty() @Expose() nom!: string;
  @ApiProperty() @Expose() prenom?: string;
  @ApiProperty() @Expose() role!: string;
}

export class NurseActionResponseDto {
  @ApiProperty() @Expose() id!: number;

  @ApiProperty({ type: PatientBasicResponseDto })
  @Type(() => PatientBasicResponseDto)
  @Expose()
  patient!: PatientBasicResponseDto;

  @ApiProperty({ type: StaffBasicResponseDto })
  @Type(() => StaffBasicResponseDto)
  @Expose()
  staff!: StaffBasicResponseDto;

  @ApiProperty({ enum: NurseActionType })
  @Expose()
  typeAction!: NurseActionType;

  @ApiProperty() @Expose() description!: string;

  @ApiProperty() @Expose() dateTime!: Date;

  @ApiProperty({ enum: NurseActionStatus })
  @Expose()
  statut!: NurseActionStatus;

  @ApiProperty() @Expose() remarques?: string;

  @ApiProperty() @Expose() complications?: string;

  @ApiProperty() @Expose() dureeMinutes?: number;

  @ApiProperty() @Expose() createdAt!: Date;

  @ApiProperty() @Expose() updatedAt!: Date;
}
