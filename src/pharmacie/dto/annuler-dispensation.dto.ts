import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AnnulerDispensationDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  motif?: string;
}
