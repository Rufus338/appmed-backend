import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsNotEmpty,
  IsUUID,
  Length,
  Min,
} from 'class-validator';
import { StaffRole, RoleScope } from '../entities/membership-role.entity';
import { ApiProperty } from '@nestjs/swagger';

/**
 * DTO pour assigner un rôle à un membership
 * Utilisé: POST /staff/memberships/:membershipId/roles
 *
 * CRITICAL: Enforces single active role per membership
 * Service will throw 409 CONFLICT if another active role exists
 */
export class AssignRoleDto {
  @ApiProperty({
    description: 'Membership ID',
    format: 'uuid',
  })
  @IsUUID(4)
  @IsNotEmpty()
  membershipId!: string;

  @ApiProperty({
    enum: StaffRole,
    description: 'Role to assign (ex: MEDECIN_CHEF_SERVICE)',
    example: 'MEDECIN_CHEF_SERVICE',
  })
  @IsEnum(StaffRole)
  @IsNotEmpty()
  role!: StaffRole;

  @ApiProperty({
    enum: RoleScope,
    description: 'Role scope (GLOBAL, DEPARTMENT, TEMPORARY, PROJECT)',
    example: 'GLOBAL',
    default: 'GLOBAL',
    required: false,
  })
  @IsOptional()
  @IsEnum(RoleScope)
  scope?: RoleScope = RoleScope.GLOBAL;

  @ApiProperty({
    description:
      'Department ID for department-scoped roles (required for DEPARTMENT/TEMPORARY/PROJECT scopes)',
    example: 12,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  departmentId?: number;

  @ApiProperty({
    description: 'Start validity date (ISO 8601, defaults to today)',
    example: '2026-02-24',
    required: false,
  })
  @IsOptional()
  validFrom?: Date;

  @ApiProperty({
    description: 'End validity date (ISO 8601, optional for no expiration)',
    example: '2027-12-31',
    required: false,
  })
  @IsOptional()
  validTo?: Date;

  @ApiProperty({
    description: 'Project name (required if scope=PROJECT)',
    example: 'COVID-19 Response',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Length(1, 200)
  projectName?: string;

  @ApiProperty({
    description: 'Reason for assignment',
    example: 'Promotion to department head',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Length(1, 255)
  assignmentReason?: string;
}

/**
 * DTO pour révoquer un rôle
 * Utilisé: POST /staff/roles/:roleId/revoke
 *
 * Soft deletes the role (maintains audit trail)
 */
export class RevokeRoleDto {
  @ApiProperty({
    description: 'Role ID to revoke',
    format: 'uuid',
  })
  @IsUUID(4)
  @IsNotEmpty()
  roleId!: string;

  @ApiProperty({
    description: 'Revocation reason',
    example: 'Transfer to another department',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Length(1, 255)
  revocationReason?: string;
}

/**
 * DTO pour obtenir les rôles d'un membership
 */
export class GetMembershipRolesDto {
  @IsUUID(4)
  @IsNotEmpty()
  membershipId!: string;

  @IsOptional()
  activeOnly?: boolean; // default: true
}
