import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { ObservationParameterType, ObservationSeverity } from '../nurse-observation.entity';

export class NurseObservationResponseDto {
  @ApiProperty() @Expose() id!: number;

  @ApiProperty({ type: () => Object })
  @Expose()
  patient!: {
    id: number;
    firstName: string;
    lastName: string;
  };

  @ApiProperty({ type: () => Object })
  @Expose()
  nurse!: {
    membershipId: string;
    fullName?: string;
    email?: string;
  };

  @ApiProperty({ enum: ObservationParameterType })
  @Expose()
  parametre!: ObservationParameterType;

  @ApiProperty() @Expose() valeur!: string;

  @ApiProperty() @Expose() unite?: string;

  @ApiProperty() @Expose() dateTime!: Date;

  @ApiProperty() @Expose() methodeMessure?: string;

  @ApiProperty() @Expose() commentaires?: string;

  @ApiProperty() @Expose() isAbnormal!: boolean;

  @ApiProperty({ enum: ObservationSeverity })
  @Expose()
  severity!: ObservationSeverity;

  @ApiProperty() @Expose() valeurReference?: string;

  @ApiProperty() @Expose() actionsEntreprises?: string;

  @ApiProperty() @Expose() createdAt!: Date;

  @ApiProperty() @Expose() updatedAt!: Date;
}

