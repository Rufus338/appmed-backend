import {
  IsString,
  IsOptional,
  IsEnum,
  IsNotEmpty,
  IsBoolean,
  Min,
  ArrayUnique,
  IsArray,
  IsInt,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { DepartmentType, DepartmentName } from '../department.entity';

export class CreateDepartmentDto {
  @ApiProperty({ enum: DepartmentName, example: DepartmentName.MEDECINE_INTERNE })
  @IsEnum(DepartmentName)
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'MED_INT' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ enum: DepartmentType, default: DepartmentType.BOTH })
  @IsEnum(DepartmentType)
  @IsOptional()
  type?: DepartmentType;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ default: 0, minimum: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  capacity?: number;

  @ApiProperty({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiProperty({
    type: [String],
    required: false,
    description:
      'Liste des IDs de StaffMembership (UUID) à associer au département',
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @ArrayUnique()
  @IsOptional()
  staffMembershipIds?: string[];
} 