import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DiagnosisDictionary } from '../diagnosis/diagnosis-dictionary.entity';
import {
  normaliserCleClinique,
  normaliserTexteRecherche,
} from '../common/utils/clinical-text.util';
import { DiagnosisMappingStatus } from './enums/clinical-diagnosis.enums';

export interface DiagnosisSuggestion {
  dictionaryId: number;
  label: string;
  cim10Code: string | null;
  score: number;
}

export interface DiagnosisResolution {
  dictionaryId: number | null;
  cim10Code: string | null;
  label: string;
  normalizedKey: string;
  mappingStatus: DiagnosisMappingStatus;
  confidence: number | null;
  suggestions: DiagnosisSuggestion[];
}

/**
 * 🧠 Normalisation déterministe d'un libellé diagnostique.
 *
 * Séquence (jamais bloquante, jamais destructive) :
 * 1. correspondance exacte sur `labelNormalise` → AUTO_EXACT (confiance 100) ;
 * 2. similarité trigram ≥ 0,55 → AUTO_FUZZY (en file de revue humaine) ;
 * 3. sinon UNMAPPED (texte conservé tel quel, regroupable par normalizedKey).
 *
 * L'IA pourra proposer des candidats plus tard, mais ne remplace jamais cette
 * correspondance : le mapping reste validé humainement avant d'entrer dans les
 * statistiques.
 */
@Injectable()
export class DiagnosisNormalizerService {
  private readonly logger = new Logger(DiagnosisNormalizerService.name);

  private static readonly FUZZY_THRESHOLD = 0.55;
  private static readonly FUZZY_LIMIT = 5;
  private static readonly MAX_NARRATIVE_LENGTH = 255;

  private static readonly EMPTY_TOKENS = new Set([
    'n a',
    'na',
    'n c',
    'nc',
    'neant',
    'aucun',
    'aucune',
    'inconnu',
    'non precise',
  ]);

  constructor(
    @InjectRepository(DiagnosisDictionary)
    private readonly dictionaryRepository: Repository<DiagnosisDictionary>,
  ) {}

  async resolve(tenantId: number, rawLabel: string): Promise<DiagnosisResolution> {
    const origin = (rawLabel ?? '').trim();
    const searchKey = normaliserTexteRecherche(origin);
    const normalizedKey = normaliserCleClinique(origin) || 'unknown';

    if (this.isNonInformative(origin, searchKey)) {
      return {
        dictionaryId: null,
        cim10Code: null,
        label: origin,
        normalizedKey: 'unknown',
        mappingStatus: DiagnosisMappingStatus.UNMAPPED,
        confidence: null,
        suggestions: [],
      };
    }

    // Texte narratif : jamais transformé en code de force.
    if (origin.length > DiagnosisNormalizerService.MAX_NARRATIVE_LENGTH) {
      return this.unmapped(origin, normalizedKey);
    }

    const exact = await this.findExact(tenantId, searchKey);

    if (exact.length === 1) {
      return this.mapped(
        exact[0]!,
        origin,
        normalizedKey,
        DiagnosisMappingStatus.AUTO_EXACT,
        100,
        [],
      );
    }

    if (exact.length > 1) {
      const best = this.pickBest(exact);
      return this.mapped(
        best,
        origin,
        normalizedKey,
        DiagnosisMappingStatus.AUTO_FUZZY,
        90,
        this.toSuggestions(exact, 90),
      );
    }

    const fuzzy = await this.findFuzzy(tenantId, searchKey);
    if (fuzzy.length > 0) {
      const top = fuzzy[0]!;
      return this.mapped(
        top.entry,
        origin,
        normalizedKey,
        DiagnosisMappingStatus.AUTO_FUZZY,
        top.score,
        fuzzy.map((item) => ({
          dictionaryId: item.entry.id,
          label: item.entry.label,
          cim10Code: item.entry.cim10Code ?? null,
          score: item.score,
        })),
      );
    }

    return this.unmapped(origin, normalizedKey);
  }

  /** Résout plusieurs libellés (ordre conservé). */
  async resolveMany(
    tenantId: number,
    labels: string[],
  ): Promise<DiagnosisResolution[]> {
    const results: DiagnosisResolution[] = [];
    for (const label of labels) {
      results.push(await this.resolve(tenantId, label));
    }
    return results;
  }

  private isNonInformative(origin: string, searchKey: string): boolean {
    if (!searchKey) {
      return true;
    }
    return DiagnosisNormalizerService.EMPTY_TOKENS.has(searchKey);
  }

  private async findExact(
    tenantId: number,
    searchKey: string,
  ): Promise<DiagnosisDictionary[]> {
    return this.dictionaryRepository
      .createQueryBuilder('d')
      .where('d.isActive = true')
      .andWhere('(d.userId IS NULL OR d.userId = :tenantId)', { tenantId })
      .andWhere('d.labelNormalise = :searchKey', { searchKey })
      .orderBy('d.usageCount', 'DESC')
      .addOrderBy('d.ordre', 'ASC')
      .take(10)
      .getMany();
  }

  private async findFuzzy(
    tenantId: number,
    searchKey: string,
  ): Promise<Array<{ entry: DiagnosisDictionary; score: number }>> {
    try {
      const rows: Array<DiagnosisDictionary & { score: string | number }> =
        await this.dictionaryRepository
          .createQueryBuilder('d')
          .addSelect('similarity(d.searchIndex, :searchKey)', 'score')
          .where('d.isActive = true')
          .andWhere('(d.userId IS NULL OR d.userId = :tenantId)', { tenantId })
          .andWhere('similarity(d.searchIndex, :searchKey) >= :threshold', {
            threshold: DiagnosisNormalizerService.FUZZY_THRESHOLD,
          })
          .orderBy('score', 'DESC')
          .addOrderBy('d.usageCount', 'DESC')
          .limit(DiagnosisNormalizerService.FUZZY_LIMIT)
          .getRawMany();

      return rows
        .map((row) => ({
          entry: row as unknown as DiagnosisDictionary,
          score: Math.round(Number(row.score ?? 0) * 100),
        }))
        .filter((item) => item.score >= 55);
    } catch (error) {
      // pg_trgm indisponible : repli déterminé sur une inclusion stricte.
      this.logger.warn(
        `Recherche floue indisponible, repli LIKE : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return this.findFuzzyFallback(tenantId, searchKey);
    }
  }

  private async findFuzzyFallback(
    tenantId: number,
    searchKey: string,
  ): Promise<Array<{ entry: DiagnosisDictionary; score: number }>> {
    const rows = await this.dictionaryRepository
      .createQueryBuilder('d')
      .where('d.isActive = true')
      .andWhere('(d.userId IS NULL OR d.userId = :tenantId)', { tenantId })
      .andWhere('d.searchIndex LIKE :like', { like: `%${searchKey}%` })
      .orderBy('d.usageCount', 'DESC')
      .addOrderBy('d.ordre', 'ASC')
      .take(DiagnosisNormalizerService.FUZZY_LIMIT)
      .getMany();

    return rows.map((entry) => ({ entry, score: 60 }));
  }

  private pickBest(entries: DiagnosisDictionary[]): DiagnosisDictionary {
    return [...entries].sort((a, b) => (b.usageCount ?? 0) - (a.usageCount ?? 0))[0]!;
  }

  private toSuggestions(
    entries: DiagnosisDictionary[],
    score: number,
  ): DiagnosisSuggestion[] {
    return entries.map((entry) => ({
      dictionaryId: entry.id,
      label: entry.label,
      cim10Code: entry.cim10Code ?? null,
      score,
    }));
  }

  private mapped(
    entry: DiagnosisDictionary,
    origin: string,
    normalizedKey: string,
    mappingStatus: DiagnosisMappingStatus,
    confidence: number,
    suggestions: DiagnosisSuggestion[],
  ): DiagnosisResolution {
    return {
      dictionaryId: entry.id,
      cim10Code: entry.cim10Code ?? null,
      label: entry.label ?? origin,
      normalizedKey: entry.labelNormalise
        ? normaliserCleClinique(entry.labelNormalise)
        : normalizedKey,
      mappingStatus,
      confidence,
      suggestions,
    };
  }

  private unmapped(origin: string, normalizedKey: string): DiagnosisResolution {
    return {
      dictionaryId: null,
      cim10Code: null,
      label: origin,
      normalizedKey,
      mappingStatus: DiagnosisMappingStatus.UNMAPPED,
      confidence: null,
      suggestions: [],
    };
  }
}
