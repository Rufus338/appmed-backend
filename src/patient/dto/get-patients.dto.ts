import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsBoolean,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { GetListDto } from '../../common/dto/get-list.dto';
import { Gender } from '../patient.entity';

// export enum PatientInsuranceStatus { // Décommentez et adaptez si un filtre spécifique est nécessaire
//   ACTIVE = 'active',
//   INACTIVE = 'inactive',
//   PENDING = 'pending',
// }

/**
 * DTO pour les requêtes de liste paginée de patients.
 * Hérite des propriétés de pagination communes de GetListDto (`page`, `limit`, `search`, `startDate`, `endDate`, `sort`).
 * Peut être étendu avec des filtres spécifiques aux patients.
 */
export class GetPatientsDto extends GetListDto {
  // @ApiPropertyOptional({
  //   description: 'Filtrer par statut d\'assurance du patient',
  //   enum: PatientInsuranceStatus,
  //   example: PatientInsuranceStatus.ACTIVE,
  // })
  // @IsOptional()
  // @IsEnum(PatientInsuranceStatus)
  // insuranceStatus?: PatientInsuranceStatus;

  @ApiPropertyOptional({
    description: 'Inclure les consultations associées',
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  includeConsultations?: boolean;

  @ApiPropertyOptional({
    description: 'Inclure les patients archivés',
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({
    description: 'Filtrer par genre',
    enum: Gender,
    example: Gender.MALE,
  })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({
    description: 'Filtrer par sexe (M, F, ou autre)',
    example: 'M',
  })
  @IsOptional()
  @IsString()
  sex?: string;

  @ApiPropertyOptional({
    description: 'Filtrer par archivage (true pour archivés, false pour actifs)',
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  archived?: boolean;

  @ApiPropertyOptional({
    description: 'Âge minimum pour le filtre',
    example: 18,
    minimum: 0,
    maximum: 150,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(150)
  ageMin?: number;

  @ApiPropertyOptional({
    description: 'Âge maximum pour le filtre',
    example: 65,
    minimum: 0,
    maximum: 150,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(150)
  ageMax?: number;
}
