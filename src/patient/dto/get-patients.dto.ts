import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { GetListDto } from '../../common/dto/get-list.dto';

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
}
