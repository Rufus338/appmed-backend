import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Contexte de recherche : chaque contexte correspond à une rencontre réelle. */
export enum SearchContext {
  CONSULTATION = 'CONSULTATION',
  HOSPITALIZATION = 'HOSPITALIZATION',
  HOSPITALIZATION_FOLLOWUP = 'HOSPITALIZATION_FOLLOWUP',
  EXAM = 'EXAM',
  PRESCRIPTION = 'PRESCRIPTION',
}

export const SEARCH_CONTEXTS: Array<{ value: SearchContext; label: string }> = [
  { value: SearchContext.CONSULTATION, label: 'Consultations' },
  { value: SearchContext.HOSPITALIZATION, label: 'Hospitalisations' },
  {
    value: SearchContext.HOSPITALIZATION_FOLLOWUP,
    label: 'Suivis d’hospitalisation',
  },
  { value: SearchContext.EXAM, label: 'Examens' },
  { value: SearchContext.PRESCRIPTION, label: 'Ordonnances' },
];

/** Mode de combinaison des groupes de critères. */
export enum SearchMatchMode {
  /** Tous les groupes renseignés doivent correspondre (ET). */
  ALL = 'ALL',
  /** Au moins un groupe doit correspondre (OU). */
  ANY = 'ANY',
}

/** Bandes d'âge proposées (alignées sur les vues analytiques). */
export const SEARCH_AGE_BANDS = [
  '0-4',
  '5-14',
  '15-24',
  '25-44',
  '45-64',
  '65-79',
  '80+',
] as const;

/** Presets d'âge lisibles pour l'interface. */
export const SEARCH_AGE_PRESETS: Record<
  string,
  { min: number; max: number; label: string }
> = {
  INFANT: { min: 0, max: 0, label: 'Moins de 1 an' },
  CHILD: { min: 1, max: 5, label: '1 à 5 ans' },
  SCHOOL: { min: 6, max: 12, label: '6 à 12 ans' },
  TEEN: { min: 13, max: 18, label: '13 à 18 ans' },
  ADULT: { min: 19, max: 64, label: 'Adulte (19 à 64 ans)' },
  SENIOR: { min: 65, max: 130, label: 'Personne âgée (65 ans et +)' },
};

export const SEARCH_AGE_PRESET_KEYS = Object.keys(SEARCH_AGE_PRESETS);

function toStringArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function toNumberArray(value: unknown): number[] | undefined {
  const values = toStringArray(value);
  if (!values) {
    return undefined;
  }
  const numbers = values.map(Number).filter((n) => Number.isFinite(n));
  return numbers.length > 0 ? numbers : undefined;
}

/**
 * 🔎 Critères de recherche médicale multicritère.
 *
 * ⚠️ `tenantId` / `userId` / `structureId` sont volontairement ABSENTS :
 * le périmètre est résolu côté serveur depuis le JWT.
 *
 * Les critères textuels (`text`, `complaints`, `diagnoses`, `management`) portent
 * sur des champs **chiffrés au niveau champ** : ils sont appliqués côté serveur
 * après déchiffrement, jamais en SQL sur le chiffré.
 */
export class MedicalSearchDto {
  @ApiPropertyOptional({ enum: SearchContext, default: SearchContext.CONSULTATION })
  @IsOptional()
  @IsEnum(SearchContext)
  context?: SearchContext;

  @ApiPropertyOptional({ description: 'Recherche libre (plainte, diagnostic, prise en charge)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  text?: string;

  @ApiPropertyOptional({ type: [String], description: 'Plaintes / motifs' })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  complaints?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Diagnostics / hypothèses diagnostiques' })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  diagnoses?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Prise(s) en charge' })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  management?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Médicaments / DCI' })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  medications?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Codes CIM-10 (diagnostics normalisés)' })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  cim10Codes?: string[];

  @ApiPropertyOptional({ type: [String], description: "Natures d'examen demandées" })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  examNatures?: string[];

  @ApiPropertyOptional({ enum: SearchMatchMode, default: SearchMatchMode.ALL })
  @IsOptional()
  @IsEnum(SearchMatchMode)
  matchMode?: SearchMatchMode;

  @ApiPropertyOptional({ type: [String], description: "Sexes (male, female, other)" })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  genders?: string[];

  @ApiPropertyOptional({ type: [String], enum: SEARCH_AGE_BANDS })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsIn(SEARCH_AGE_BANDS as unknown as string[], { each: true })
  ageBands?: string[];

  @ApiPropertyOptional({ type: [String], enum: SEARCH_AGE_PRESET_KEYS })
  @IsOptional()
  @Transform(({ value }) => toStringArray(value))
  @IsArray()
  @IsString({ each: true })
  agePresets?: string[];

  @ApiPropertyOptional({ description: 'Âge minimum en années' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ageMin?: number;

  @ApiPropertyOptional({ description: "Âge maximum en années" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(130)
  ageMax?: number;

  @ApiPropertyOptional({ description: 'Début de période (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Fin de période (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  endDate?: string;

  @ApiPropertyOptional({ type: [Number], description: 'Services (intersectés au périmètre autorisé)' })
  @IsOptional()
  @Transform(({ value }) => toNumberArray(value))
  @IsArray()
  @IsInt({ each: true })
  departmentIds?: number[];

  @ApiPropertyOptional({ description: 'Uniquement les consultations validées', default: false })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  validatedOnly?: boolean;

  @ApiPropertyOptional({ description: 'Seuil de confidentialité (>= 5)', default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(50)
  minCellSize?: number;

  @ApiPropertyOptional({ description: 'Nombre de lignes des tops', default: 15 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  topLimit?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
