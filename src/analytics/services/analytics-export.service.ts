import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  AnalyticsQueryService,
  AnalyticsScope,
} from './analytics-query.service';
import {
  AnalyticsExportDto,
  AnalyticsExportKind,
} from '../dto/analytics-export.dto';
import { AnalyticsDimension, AnalyticsQueryDto } from '../dto/analytics-query.dto';

export type AnalyticsExportStatus = 'COMPLETED' | 'FAILED';

export interface AnalyticsExportJob {
  id: string;
  tenantId: number;
  kind: AnalyticsExportKind;
  status: AnalyticsExportStatus;
  filename: string;
  createdAt: string;
  expiresAt: string;
  rowCount: number;
  suppressedCellCount: number;
  error?: string;
}

interface StoredJob extends AnalyticsExportJob {
  content: string;
}

/**
 * 📤 Export analytique CSV (MVP synchrone, contrat compatible Bull).
 *
 * Garanties :
 * - les jobs sont stockés avec leur `tenantId` et un accès inter-tenant renvoie
 *   `404` (pas de fuite d'existence) ;
 * - jamais de colonne identifiante directe (nom, prénom, téléphone, adresse) ;
 * - k-anonymat appliqué par le moteur avant écriture ;
 * - une erreur d'export devient un statut `FAILED` tracé, jamais un fichier vide
 *   silencieux ;
 * - les fichiers expirent (TTL) pour borner la rétention.
 */
@Injectable()
export class AnalyticsExportService {
  private readonly logger = new Logger(AnalyticsExportService.name);
  private readonly jobs = new Map<string, StoredJob>();

  private static readonly TTL_MS = 30 * 60 * 1000;
  private static readonly MAX_JOBS = 500;

  constructor(private readonly queryService: AnalyticsQueryService) {}

  async createExport(
    scope: AnalyticsScope,
    dto: AnalyticsExportDto,
  ): Promise<AnalyticsExportJob> {
    const kind = dto.kind ?? AnalyticsExportKind.DISTRIBUTION;
    const id = randomUUID();
    const now = new Date();

    try {
      const { header, rows, suppressedCellCount } = await this.buildRows(
        scope,
        dto,
        kind,
      );

      if (this.jobs.size >= AnalyticsExportService.MAX_JOBS) {
        this.evictOldest();
      }

      const content = this.toCsv(header, rows);
      const job: StoredJob = {
        id,
        tenantId: scope.tenantId,
        kind,
        status: 'COMPLETED',
        filename: `analytics-${kind.toLowerCase()}-${now.toISOString().slice(0, 10)}.csv`,
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + AnalyticsExportService.TTL_MS).toISOString(),
        rowCount: rows.length,
        suppressedCellCount,
        content,
      };
      this.jobs.set(id, job);
      return this.publicView(job);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Export analytique échoué (tenant ${scope.tenantId}) : ${message}`);
      const job: StoredJob = {
        id,
        tenantId: scope.tenantId,
        kind,
        status: 'FAILED',
        filename: '',
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + AnalyticsExportService.TTL_MS).toISOString(),
        rowCount: 0,
        suppressedCellCount: 0,
        content: '',
        error: message,
      };
      this.jobs.set(id, job);
      return this.publicView(job);
    }
  }

  getJob(scope: AnalyticsScope, jobId: string): AnalyticsExportJob {
    return this.publicView(this.requireOwnedJob(scope, jobId));
  }

  download(scope: AnalyticsScope, jobId: string): {
    filename: string;
    content: string;
  } {
    const job = this.requireOwnedJob(scope, jobId);
    if (job.status !== 'COMPLETED') {
      throw new NotFoundException('Export non disponible');
    }
    return { filename: job.filename, content: job.content };
  }

  /** Un job d'un autre hôpital est indiscernable d'un job inexistant. */
  private requireOwnedJob(scope: AnalyticsScope, jobId: string): StoredJob {
    const job = this.jobs.get(jobId);
    if (!job || job.tenantId !== scope.tenantId) {
      throw new NotFoundException('Export introuvable');
    }
    if (new Date(job.expiresAt).getTime() <= Date.now()) {
      this.jobs.delete(jobId);
      throw new NotFoundException('Export expiré');
    }
    return job;
  }

  private async buildRows(
    scope: AnalyticsScope,
    dto: AnalyticsExportDto,
    kind: AnalyticsExportKind,
  ): Promise<{ header: string[]; rows: string[][]; suppressedCellCount: number }> {
    const query: AnalyticsQueryDto = { ...dto };

    switch (kind) {
      case AnalyticsExportKind.KPI: {
        const result = await this.queryService.getKpi(scope, query);
        return {
          header: ['indicateur', 'valeur'],
          rows: result.metrics.map((metric) => [
            metric.metric,
            metric.value === null ? '' : String(metric.value),
          ]),
          suppressedCellCount: 0,
        };
      }
      case AnalyticsExportKind.CROSSTAB: {
        const result = await this.queryService.getCrosstab(scope, {
          ...query,
          dimension: query.dimension ?? AnalyticsDimension.DIAGNOSIS,
          dimensionB: query.dimensionB ?? AnalyticsDimension.AGE_BAND,
        });
        const rows: string[][] = [];
        for (const cell of result.cells) {
          if (cell.suppressed) {
            continue;
          }
          rows.push([cell.row, cell.column, String(cell.count)]);
        }
        return {
          header: ['ligne', 'colonne', 'effectif'],
          rows,
          suppressedCellCount: result.suppressedCellCount,
        };
      }
      case AnalyticsExportKind.TIMESERIES: {
        const result = await this.queryService.getTimeseries(scope, query);
        return {
          header: ['periode', 'valeur'],
          rows: result.points.map((point) => [
            point.bucket,
            point.value === null ? '' : String(point.value),
          ]),
          suppressedCellCount: 0,
        };
      }
      case AnalyticsExportKind.DISTRIBUTION:
      default: {
        const result = await this.queryService.getDistribution(scope, {
          ...query,
          dimension: query.dimension ?? AnalyticsDimension.DIAGNOSIS,
        });
        const rows: string[][] = [];
        for (const row of result.rows) {
          if (row.suppressed) {
            continue;
          }
          rows.push([
            row.label ?? row.key ?? '',
            String(row.count ?? ''),
            row.percentage === null ? '' : String(row.percentage),
          ]);
        }
        return {
          header: ['categorie', 'effectif', 'pourcentage'],
          rows,
          suppressedCellCount: result.suppressedCellCount,
        };
      }
    }
  }

  private toCsv(header: string[], rows: string[][]): string {
    const lines = [header, ...rows].map((row) =>
      row.map((value) => this.escapeCsv(value)).join(';'),
    );
    // BOM UTF-8 : ouverture correcte dans Excel.
    return `\uFEFF${lines.join('\r\n')}\r\n`;
  }

  private escapeCsv(value: string): string {
    const raw = value ?? '';
    if (/[";\r\n]/.test(raw)) {
      return `"${raw.replace(/"/g, '""')}"`;
    }
    return raw;
  }

  private publicView(job: StoredJob): AnalyticsExportJob {
    const { content: _content, ...rest } = job;
    return rest;
  }

  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldest = Number.POSITIVE_INFINITY;
    for (const [key, job] of this.jobs.entries()) {
      const created = new Date(job.createdAt).getTime();
      if (created < oldest) {
        oldest = created;
        oldestKey = key;
      }
    }
    if (oldestKey) {
      this.jobs.delete(oldestKey);
    }
  }
}
