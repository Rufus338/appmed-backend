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
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** Métriques de niveau 1 supportées. */
export enum AnalyticsMetric {
  PATIENTS = 'PATIENTS',
  CONSULTATIONS = 'CONSULTATIONS',
  HOSPITALIZATIONS = 'HOSPITALIZATIONS',
  EXAMS = 'EXAMS',
  PRESCRIPTIONS = 'PRESCRIPTIONS',
  DISPENSATIONS = 'DISPENSATIONS',
  AVG_LOS = 'AVG_LOS',
}

/** Dimensions de répartition supportées (whitelist stricte côté moteur). */
export enum AnalyticsDimension {
  DIAGNOSIS = 'DIAGNOSIS',
  CIM10 = 'CIM10',
  AGE_BAND = 'AGE_BAND',
  GENDER = 'GENDER',
  DEPARTMENT = 'DEPARTMENT',
  ENCOUNTER_TYPE = 'ENCOUNTER_TYPE',
  EXAM_NATURE = 'EXAM_NATURE',
  DCI = 'DCI',
  MEDICAMENT = 'MEDICAMENT',
}

export enum AnalyticsGranularity {
  DAY = 'DAY',
  WEEK = 'WEEK',
  MONTH = 'MONTH',
  QUARTER = 'QUARTER',
  YEAR = 'YEAR',
}

/** Dimensions compatibles en axe B d'un croisement diagnostic. */
export const CROSSTAB_SECOND_DIMENSIONS: AnalyticsDimension[] = [
  AnalyticsDimension.AGE_BAND,
  AnalyticsDimension.GENDER,
  AnalyticsDimension.ENCOUNTER_TYPE,
];

function toArray(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).filter(Boolean);
  }
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function toNumberArray(value: unknown): number[] | undefined {
  const values = toArray(value);
  if (!values) {
    return undefined;
  }
  const numbers = values.map((item) => Number(item)).filter((n) => !Number.isNaN(n));
  return numbers.length > 0 ? numbers : undefined;
}

/**
 * `AnalyticsQuerySpec` — filtre unique, sérialisable et hashable pour le cache.
 *
 * ⚠️ `tenantId`, `userId` et `structureId` sont **volontairement absents** : le
 * tenant est résolu côté serveur (JWT/membership) et jamais accepté du client.
 */
export class AnalyticsQueryDto {
  @ApiPropertyOptional({ description: 'Début de période (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Fin de période (ISO 8601)' })
  @IsOptional()
  @IsISO8601()
  endDate?: string;

  @ApiPropertyOptional({ enum: AnalyticsGranularity, default: AnalyticsGranularity.MONTH })
  @IsOptional()
  @IsEnum(AnalyticsGranularity)
  granularity?: AnalyticsGranularity;

  @ApiPropertyOptional({ enum: AnalyticsMetric })
  @IsOptional()
  @IsEnum(AnalyticsMetric)
  metric?: AnalyticsMetric;

  @ApiPropertyOptional({ enum: AnalyticsDimension })
  @IsOptional()
  @IsEnum(AnalyticsDimension)
  dimension?: AnalyticsDimension;

  @ApiPropertyOptional({ enum: CROSSTAB_SECOND_DIMENSIONS })
  @IsOptional()
  @IsIn(CROSSTAB_SECOND_DIMENSIONS)
  dimensionB?: AnalyticsDimension;

  @ApiPropertyOptional({ type: [String], description: 'Sexes (male, female, other)' })
  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  @IsString({ each: true })
  genders?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ageMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(130)
  ageMax?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  @IsString({ each: true })
  encounterTypes?: string[];

  @ApiPropertyOptional({ type: [Number], description: 'Services (intersectés au périmètre ABAC)' })
  @IsOptional()
  @Transform(({ value }) => toNumberArray(value))
  @IsArray()
  @IsInt({ each: true })
  departmentIds?: number[];

  @ApiPropertyOptional({ type: [String], description: 'Codes CIM-10' })
  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  @IsString({ each: true })
  diagnosisCodes?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  @IsString({ each: true })
  examNatures?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(({ value }) => toArray(value))
  @IsArray()
  @IsString({ each: true })
  dci?: string[];

  /**
   * 🔒 INTERNE UNIQUEMENT — restriction de cohorte (patients consentis en recherche).
   *
   * Volontairement **sans décorateur de validation** : le `ValidationPipe` global
   * (`whitelist` + `forbidNonWhitelisted`) rejette donc toute requête HTTP qui
   * tenterait de fournir ce champ. Il n'est renseigné que par le module Recherche,
   * après résolution des consentements côté serveur. Le contrôleur analytique le
   * supprime de toute façon explicitement (défense en profondeur).
   */
  patientIds?: number[];

  @ApiPropertyOptional({
    description: 'Inclure les diagnostics non mappés',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeUnmapped?: boolean;

  @ApiPropertyOptional({ description: 'Seuil k-anonymat (>= 5)', default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(50)
  minCellSize?: number;

  @ApiPropertyOptional({ description: 'Nombre max de lignes renvoyées', default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
