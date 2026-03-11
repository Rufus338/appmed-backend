// src/quality/quality.module.ts

import { Module } from '@nestjs/common';
import { CodeQualityService } from './code-quality.service';

/**
 * Module de qualité du code
 * Fournit des services pour analyser et améliorer la qualité du code
 */
@Module({
  providers: [CodeQualityService],
  exports: [CodeQualityService],
})
export class QualityModule {} 