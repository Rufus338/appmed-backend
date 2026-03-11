import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * DTO pour révoquer un rôle d'un membership
 * Utilisé: DELETE /staff/memberships/:membershipId/roles/:roleId
 */
export class RevokeRoleDto {
  @ApiProperty({
    description:
      'Raison de la révocation (licenciement, changement de poste, etc.)',
    example: 'Changement de poste',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'La raison ne doit pas dépasser 500 caractères' })
  reason?: string;
}
