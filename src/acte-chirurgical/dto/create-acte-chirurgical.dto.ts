import {
  IsNotEmpty,
  IsString,
  IsDateString,
  IsArray,
  IsOptional,
  ArrayNotEmpty,
  IsInt,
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

  @ArrayNotEmpty()
  @IsArray()
  @IsString({ each: true })
  assistantMembershipIds!: string[];

  @ArrayNotEmpty()
  @IsArray()
  @IsString({ each: true })
  anesthesisteMembershipIds!: string[];

  @IsNotEmpty()
  patientId!: number;

  @IsOptional()
  consultationId?: number;

  @IsOptional()
  @IsString()
  typeAnesthesie?: string;

  @IsOptional()
  @IsString()
  scoreAsa?: string;

  @IsOptional()
  @IsDateString()
  heureDebut?: string;

  @IsOptional()
  @IsDateString()
  heureFin?: string;

  @IsOptional()
  @IsInt()
  dureeMinutes?: number;

  @IsOptional()
  @IsString()
  diagnosticPostOp?: string;

  @IsOptional()
  @IsString()
  remarques?: string;
}
