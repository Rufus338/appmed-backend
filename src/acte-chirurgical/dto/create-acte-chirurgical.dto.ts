import {
  IsNotEmpty,
  IsString,
  IsDateString,
  IsArray,
  IsOptional,
} from 'class-validator';

export class CreateActeChirurgicalDto {
  @IsNotEmpty()
  @IsDateString()
  dateOperation!: string;

  @IsNotEmpty()
  @IsString()
  indication!: string;

  @IsNotEmpty()
  @IsString()
  diagnosticPreOp!: string;

  @IsNotEmpty()
  @IsString()
  typeIntervention!: string;

  @IsNotEmpty()
  @IsString()
  deroulement!: string;

  @IsNotEmpty()
  @IsString()
  constats!: string;

  @IsNotEmpty()
  @IsString()
  actesPoses!: string;

  @IsNotEmpty()
  @IsString()
  surveillancePostOp!: string;

  @IsNotEmpty()
  @IsString()
  chirurgienPrincipal!: string;

  @IsArray()
  @IsString({ each: true })
  assistants!: string[];

  @IsNotEmpty()
  @IsString()
  anesthesiste!: string;

  @IsNotEmpty()
  patientId!: number;

  @IsOptional()
  consultationId?: number;
}
