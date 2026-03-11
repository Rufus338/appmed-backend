import { IsUUID, IsNotEmpty, IsOptional, IsNumber, Min } from 'class-validator';

/**
 * DTO for selecting a structure after multi-structure login
 *
 * Used in: POST /api/auth/select-structure
 *
 * SECURITY:
 * - Validates structureId belongs to authenticated identity
 * - Generates context-specific JWT with structureId
 * - Enables department-level scoping
 */
export class SelectStructureDto {
  @IsUUID(4, { message: 'Structure ID invalide' })
  @IsNotEmpty({ message: 'Structure ID requis' })
  structureId!: string;

  @IsUUID(4, { message: 'Membership ID invalide' })
  @IsNotEmpty({ message: 'Membership ID requis' })
  membershipId!: string;

  @IsOptional()
  @IsNumber()
  @Min(1, { message: 'Department ID invalide' })
  departmentId?: number;
}

/**
 * Response after successful structure selection
 */
export interface SelectStructureResponseDto {
  contextAccessToken: string;
  expiresIn: number;
  refreshToken?: string;
  structureInfo: {
    id: string;
    name: string;
    type: string;
    departments?: {
      id: number;
      name: string;
    }[];
  };
}
