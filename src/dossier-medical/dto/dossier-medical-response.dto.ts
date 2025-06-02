import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { MedicamentDto } from '../../ordonnance/dto/medicament.dto';

export class DossierMedicalResponseDto {
  @ApiProperty()
  @Expose()
  id!: number;

  @ApiProperty()
  @Expose()
  patientId!: number;

  @ApiProperty()
  @Expose()
  userId!: number;

  @ApiProperty()
  @Expose()
  typeSource!: string;

  @ApiProperty()
  @Expose()
  source!: string;

  @ApiProperty()
  @Expose()
  resume!: string;

  @ApiProperty({ required: false })
  @Expose()
  priseEnCharge?: string;

  @ApiProperty({ required: false, type: [MedicamentDto] })
  @Expose()
  @Type(() => MedicamentDto)
  ordonnance?: MedicamentDto[];

  @ApiProperty({ required: false, type: [String] })
  @Expose()
  diagnosticsConfirmes?: string[];

  @ApiProperty({ required: false, type: [String] })
  @Expose()
  examensSignificatifs?: string[];

  @ApiProperty()
  @Expose()
  isArchived!: boolean;

  @ApiProperty()
  @Expose()
  createdAt!: Date;

  @ApiProperty()
  @Expose()
  updatedAt!: Date;
}
