import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

export class ValidationOrdonnanceDto {
  @IsNotEmpty()
  @IsBoolean()
  validee!: boolean;

  @IsOptional()
  @IsString()
  commentaire?: string;
}
