import { NotFoundException } from '@nestjs/common';
import { AnalyticsExportService } from './analytics-export.service';
import { AnalyticsScope } from './analytics-query.service';
import { AnalyticsExportKind } from '../dto/analytics-export.dto';

describe('AnalyticsExportService — k-anonymat et isolation', () => {
  let service: AnalyticsExportService;
  let queryService: any;

  const scope: AnalyticsScope = { tenantId: 7, allowedDepartmentIds: null };

  beforeEach(() => {
    queryService = {
      getDistribution: jest.fn().mockResolvedValue({
        dimension: 'DIAGNOSIS',
        rows: [
          { key: 'secret', label: 'Cellule rare', count: 2, percentage: 2, suppressed: true },
          { key: 'B54', label: 'Paludisme', count: 98, percentage: 98, suppressed: false },
        ],
        total: 100,
        minCellSize: 5,
        suppressedCellCount: 1,
      }),
      getKpi: jest.fn().mockResolvedValue({
        metrics: [{ metric: 'PATIENTS', value: 100 }],
        period: { startDate: null, endDate: null },
      }),
      getCrosstab: jest.fn().mockResolvedValue({
        dimensionA: 'DIAGNOSIS',
        dimensionB: 'AGE_BAND',
        rows: ['B54'],
        columns: ['0-4'],
        cells: [
          { row: 'B54', column: '0-4', count: 3, suppressed: true },
          { row: 'B54', column: '5-14', count: 12, suppressed: false },
        ],
        minCellSize: 5,
        suppressedCellCount: 1,
      }),
      getTimeseries: jest.fn().mockResolvedValue({
        metric: 'CONSULTATIONS',
        granularity: 'MONTH',
        points: [{ bucket: '2026-01-01T00:00:00.000Z', value: 10 }],
      }),
    };
    service = new AnalyticsExportService(queryService);
  });

  it('exclut les cellules masquées du CSV', async () => {
    const job = await service.createExport(scope, {
      kind: AnalyticsExportKind.DISTRIBUTION,
      minCellSize: 5,
    } as any);

    expect(job.status).toBe('COMPLETED');
    expect(job.rowCount).toBe(1);
    expect(job.suppressedCellCount).toBe(1);

    const { content } = service.download(scope, job.id);
    expect(content.startsWith('\uFEFF')).toBe(true);
    expect(content).toContain('Paludisme');
    expect(content).not.toContain('Cellule rare');
  });

  it('exclut les cellules masquées d’un croisement', async () => {
    const job = await service.createExport(scope, {
      kind: AnalyticsExportKind.CROSSTAB,
    } as any);

    const { content } = service.download(scope, job.id);
    expect(content).toContain('5-14');
    expect(content).not.toContain('0-4');
  });

  it('interdit l’accès au job d’un autre hôpital', async () => {
    const job = await service.createExport(scope, {
      kind: AnalyticsExportKind.KPI,
    } as any);

    expect(() =>
      service.getJob({ tenantId: 8, allowedDepartmentIds: null }, job.id),
    ).toThrow(NotFoundException);
  });

  it('échappe les séparateurs et guillemets du CSV', async () => {
    queryService.getDistribution.mockResolvedValueOnce({
      dimension: 'DIAGNOSIS',
      rows: [
        {
          key: 'x',
          label: 'Diagnostic "rare"; suite',
          count: 10,
          percentage: 100,
          suppressed: false,
        },
      ],
      total: 10,
      minCellSize: 5,
      suppressedCellCount: 0,
    });

    const job = await service.createExport(scope, {
      kind: AnalyticsExportKind.DISTRIBUTION,
    } as any);

    const { content } = service.download(scope, job.id);
    expect(content).toContain('"Diagnostic ""rare""; suite"');
  });

  it('marque l’export FAILED si la requête échoue (jamais un fichier vide silencieux)', async () => {
    queryService.getDistribution.mockRejectedValueOnce(
      new Error('timeout'),
    );

    const job = await service.createExport(scope, {
      kind: AnalyticsExportKind.DISTRIBUTION,
    } as any);

    expect(job.status).toBe('FAILED');
    expect(job.error).toContain('timeout');
    expect(() => service.download(scope, job.id)).toThrow(NotFoundException);
  });
});
