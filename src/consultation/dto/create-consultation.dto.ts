import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsInt, IsOptional, IsString, IsEnum, IsBoolean, IsObject, IsArray, ValidateNested, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { NiveauUrgence, AnalyseIA } from '../consultation.entity';
import { SignesVitauxDto } from './signes-vitaux.dto';
import { ExamenNeurologiqueDto } from './examen-neurologique.dto';
import { ExamenPsychiatriqueDto } from './examen-psychiatrique.dto';
import { ScoresCliniquesDto } from './scores-cliniques.dto';
import { DiagnosisInputDto } from '../../clinical-diagnosis/dto/diagnosis-input.dto';
import { ComplaintInputDto } from '../../clinical-complaint/dto/complaint-input.dto';

export class CreateConsultationDto {
  // ✅ ID du patient (numérique uniquement - les patients n'ont pas de publicId)
  @ApiProperty({ 
    example: 1, 
    description: 'ID du patient (numérique)'
  })
  @IsNotEmpty()
  @IsInt()
  patientId!: number;

  // ✅ Utilise uniquement le membership ID (UUID) du nouveau système
  @ApiProperty({ 
    example: '550e8400-e29b-41d4-a716-446655440000', 
    description: 'ID du membership du médecin (UUID)',
    type: String
  })
  @IsNotEmpty()
  @IsString()
  medecinMembershipId!: string;

  @ApiProperty({ example: 'Fièvre persistante', required: false })
  @IsOptional()
  @IsString()
  motifEtPlaintes?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  histoireMaladie?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  antecedents?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  complementAnamnese?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  etatGeneral?: string;

  @ApiProperty({ 
    required: false, 
    description: 'Structure JSON des signes vitaux structurés',
    example: {
      tensionArterielle: {
        systolique: 140,
        diastolique: 90,
        position: 'ASSIS',
        bras: 'DROIT'
      },
      frequenceCardiaque: {
        valeur: 80,
        rythme: 'REGULIER'
      },
      temperature: {
        valeur: 37.2,
        voie: 'AXILLAIRE'
      }
    }
  })
  @IsOptional()
  @IsObject()
  signesVitaux?: SignesVitauxDto;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  teteEtCou?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  thorax?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  abdomen?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  membreSuperieur?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  membreInferieur?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  autresParticularites?: string;

  @ApiProperty({ required: false, type: ScoresCliniquesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ScoresCliniquesDto)
  scoresCliniques?: ScoresCliniquesDto;

  @ApiProperty({ required: false, type: ExamenNeurologiqueDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ExamenNeurologiqueDto)
  examenNeurologiqueComplet?: ExamenNeurologiqueDto;

  @ApiProperty({ required: false, type: ExamenPsychiatriqueDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ExamenPsychiatriqueDto)
  examenPsychiatrique?: ExamenPsychiatriqueDto;

  @ApiProperty({ required: false, enum: NiveauUrgence })
  @IsOptional()
  @IsEnum(NiveauUrgence)
  niveauUrgence?: NiveauUrgence;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isValidated?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  motifConsultation?: string;

  @ApiProperty({ required: false, description: 'Prise en charge proposée' })
  @IsOptional()
  @IsString()
  priseEnCharge?: string; // ✅ RENOMMÉ : planTraitement → priseEnCharge

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  tempsConsultation?: number;







  @ApiProperty({ required: false, type: Object, description: 'Analyse IA' })
  @IsOptional()
  @IsObject()
  analyseIA?: AnalyseIA;

  @ApiProperty({ required: false, type: String, description: 'Hypothèse diagnostique' })
  @IsOptional()
  @IsString()
  hypotheseDiagnostique?: string; // ✅ RENOMMÉ : diagnosticsConfirmes → hypotheseDiagnostique

  // ❌ SUPPRIMÉ : analyseClinique
  // ❌ SUPPRIMÉ : examensSignificatifs
  // ❌ SUPPRIMÉ : facteursBiologiques

  @ApiProperty({ required: false, type: String, description: 'Suivi consultation' })
  @IsOptional()
  @IsString()
  suiviConsultation?: string;

  @ApiProperty({ required: false, type: String, description: 'Status' })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiProperty({ required: false, type: Number, description: 'Department ID for consultation' })
  @IsOptional()
  @IsNumber()
  departmentId?: number;

  @ApiProperty({ required: false, type: Number, description: 'Hospitalization department ID' })
  @IsOptional()
  @IsNumber()
  hospitalizationDepartmentId?: number;

  @ApiProperty({
    required: false,
    type: [DiagnosisInputDto],
    description:
      'Diagnostics structurés (optionnel). Le texte hypotheseDiagnostique reste la référence narrative.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosisInputDto)
  diagnoses?: DiagnosisInputDto[];

  @ApiProperty({
    required: false,
    type: [ComplaintInputDto],
    description:
      'Plaintes/symptômes/signes structurés (optionnel). Le texte motifEtPlaintes reste la référence narrative.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComplaintInputDto)
  plaintes?: ComplaintInputDto[];
}
