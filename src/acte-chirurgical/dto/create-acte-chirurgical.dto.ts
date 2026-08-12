import {
  IsNotEmpty,
  IsString,
  IsDateString,
  IsArray,
  IsOptional,
  ArrayNotEmpty,
  IsInt,
  IsEnum,
  Min,
  Max,
  IsNumber,
} from 'class-validator';
import { CategorieActe } from '../catalogue-acte.entity';
import { StatutActe } from '../acte-chirurgical.entity';

export class CreateActeChirurgicalDto {
  // ============ CYCLE & CATALOGUE ============
  @IsOptional()
  @IsString()
  codeActe?: string;

  @IsOptional()
  @IsString()
  nomActe?: string;

  @IsOptional()
  @IsEnum(CategorieActe)
  categorie?: CategorieActe;

  @IsOptional()
  @IsEnum(StatutActe)
  statut?: StatutActe;

  @IsOptional()
  @IsString()
  salleBloc?: string;

  @IsOptional()
  @IsString()
  preparation?: string;

  // ============ OBSTÉTRIQUE / NÉONATOLOGIE ============
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  apgar1?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  apgar5?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  apgar10?: number;

  @IsOptional()
  @IsString()
  modeAccouchement?: string;

  @IsOptional()
  @IsString()
  delivrance?: string;

  @IsOptional()
  @IsNumber()
  poidsNaissance?: number;

  @IsOptional()
  @IsNumber()
  tailleNaissance?: number;

  @IsOptional()
  @IsNumber()
  perimetreCranien?: number;

  @IsOptional()
  @IsString()
  sexeNouveauNe?: string;

  @IsOptional()
  @IsString()
  lieuNaissance?: string;

  @IsOptional()
  @IsDateString()
  heureNaissance?: string;

  @IsOptional()
  @IsString()
  accoucheur?: string;

  @IsOptional()
  @IsString()
  actesPosesSalle?: string;

  @IsOptional()
  @IsString()
  suitesPostOp?: string;

  // ============ PROTOCOLE (existants) ============
  @IsNotEmpty()
  @IsDateString()
  dateOperation!: string;

  // ✅ Champs d'INTERVENTION : optionnels à la PROGRAMMATION (remplis à l'étape
  // Intervention). Le frontend les envoie vides à la programmation.
  @IsOptional()
  @IsString()
  indication?: string;

  @IsOptional()
  @IsString()
  diagnosticPreOp?: string;

  @IsOptional()
  @IsString()
  typeIntervention?: string;

  // ✅ Champs d'INTERVENTION : optionnels à la PROGRAMMATION (remplis à l'étape
  // Intervention / Post-op). Frontend peut envoyer "" au moment de la programmation.
  @IsOptional()
  @IsString()
  deroulement?: string;

  // ✅ Champs de résultats post-opératoires : optionnels à la PROGRAMMATION
  // (remplis après réalisation de l'acte). Frontend peut envoyer "".
  @IsOptional()
  @IsString()
  constats?: string;

  @IsOptional()
  @IsString()
  actesPoses?: string;

  @IsOptional()
  @IsString()
  surveillancePostOp?: string;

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

