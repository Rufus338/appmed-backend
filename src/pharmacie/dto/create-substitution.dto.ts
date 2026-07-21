import { IsInt, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { TypeSubstitution } from '../substitution.entity';

export class CreateSubstitutionDto {
  @IsNotEmpty()
  @IsInt()
  medicamentSourceId!: number;

  @IsNotEmpty()
  @IsInt()
  medicamentCibleId!: number;

  @IsOptional()
  @IsEnum(TypeSubstitution)
  type?: TypeSubstitution;

  @IsOptional()
  @IsInt()
  priorite?: number;
}
