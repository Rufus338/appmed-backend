import { IsString, IsOptional, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { MedicamentDto } from '../../ordonnance/dto/medicament.dto'; // ✅ Import partagé

export class ValiderConsultationDto {
  @IsString()
  priseEnCharge!: string;

  @IsOptional()
  @IsString()
  resume?: string;

  @IsOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  diagnosticsConfirmes?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  signesPositifs?: string[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MedicamentDto)
  ordonnance?: MedicamentDto[];
}
