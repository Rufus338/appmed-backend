import { Expose, Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { MedicationAdministrationStatus } from '../nurse-medication-administration.entity';

export class OrdonnanceBasicResponseDto {
  @ApiProperty() @Expose() id!: number;
  @ApiProperty() @Expose() medicaments!: any[];
}

export class NurseMedicationAdministrationResponseDto {
  @ApiProperty() @Expose() id!: number;

  @ApiProperty({ type: OrdonnanceBasicResponseDto })
  @Type(() => OrdonnanceBasicResponseDto)
  @Expose()
  ordonnance!: OrdonnanceBasicResponseDto;

  @ApiProperty({ type: () => Object })
  @Expose()
  patient!: {
    id: number;
    firstName: string;
    lastName: string;
  };

  @ApiProperty() @Expose() medicationName!: string;

  @ApiProperty({ type: () => Object })
  @Expose()
  nurse!: {
    id: number;
    nom: string;
    prenom?: string;
    role: string;
  };

  @ApiProperty() @Expose() doseDonnee!: string;

  @ApiProperty() @Expose() heureAdministration!: Date;

  @ApiProperty() @Expose() heurePrescrite?: Date;

  @ApiProperty({ enum: MedicationAdministrationStatus })
  @Expose()
  statut!: MedicationAdministrationStatus;

  @ApiProperty() @Expose() remarque?: string;

  @ApiProperty() @Expose() voieAdministration?: string;

  @ApiProperty() @Expose() lotMedicament?: string;

  @ApiProperty() @Expose() datePeremption?: Date;

  @ApiProperty() @Expose() raisonsRefus?: string;

  @ApiProperty() @Expose() effetsSecondaires?: string;

  @ApiProperty() @Expose() createdAt!: Date;

  @ApiProperty() @Expose() updatedAt!: Date;
}
