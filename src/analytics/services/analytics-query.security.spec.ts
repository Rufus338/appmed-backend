import { BadRequestException } from '@nestjs/common';
import {
  AnalyticsQueryService,
  AnalyticsScope,
} from './analytics-query.service';
import {
  AnalyticsDimension,
  AnalyticsMetric,
} from '../dto/analytics-query.dto';

describe('AnalyticsQueryService — sécurité et intégrité', () => {
  let service: AnalyticsQueryService;
  let dataSource: any;

  const globalScope: AnalyticsScope = {
    tenantId: 7,
    allowedDepartmentIds: null,
  };

  beforeEach(() => {
    dataSource = { query: jest.fn().mockResolvedValue([]) };
    service = new AnalyticsQueryService(dataSource);
  });

  it('injecte le tenant côté serveur et ignore un tenantId client', async () => {
    const clientSpec = {
      metric: AnalyticsMetric.CONSULTATIONS,
      tenantId: 999,
      userId: 999,
    } as any;

    await service.getKpi(globalScope, clientSpec);

    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain('tenant_id = $1');
    expect(params).toContain(7);
    expect(params).not.toContain(999);
    expect(sql).not.toContain('999');
  });

  it('refuse une dimension inconnue (aucune interpolation)', async () => {
    await expect(
      service.getDistribution(globalScope, {
        dimension: "RAW; DROP TABLE patient" as any,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("applique 1 = 0 quand aucun département n'est autorisé", async () => {
    const scoped: AnalyticsScope = { tenantId: 7, allowedDepartmentIds: [] };

    await service.getKpi(scoped, { metric: AnalyticsMetric.CONSULTATIONS });

    const [sql] = dataSource.query.mock.calls[0];
    expect(sql).toContain('1 = 0');
  });

  it('intersecte les département demandés avec le périmètre autorisé', async () => {
    const scoped: AnalyticsScope = { tenantId: 7, allowedDepartmentIds: [3, 4] };

    await service.getKpi(scoped, {
      metric: AnalyticsMetric.CONSULTATIONS,
      departmentIds: [4, 99],
    });

    const [, params] = dataSource.query.mock.calls[0];
    const departmentParam = params.find(
      (value: unknown) => Array.isArray(value) && value.includes(4),
    );
    expect(departmentParam).toEqual([4]);
    expect(params).not.toContain(99);
  });

  it('masque les cellules sous le seuil k-anonymat', async () => {
    dataSource.query.mockResolvedValueOnce([
      { key: 'A', label: 'A', count: 3 },
      { key: 'B', label: 'B', count: 10 },
    ]);

    const result = await service.getDistribution(globalScope, {
      dimension: AnalyticsDimension.DIAGNOSIS,
      minCellSize: 5,
    });

    expect(result.suppressedCellCount).toBe(1);
    expect(result.rows[0]).toEqual({
      key: null,
      label: null,
      count: null,
      percentage: null,
      suppressed: true,
    });
    expect(result.rows[1]!.count).toBe(10);
    expect(result.rows[1]!.suppressed).toBe(false);
  });

  it('interdit un croisement entre deux vues de faits différentes', async () => {
    await expect(
      service.getCrosstab(globalScope, {
        dimension: AnalyticsDimension.DIAGNOSIS,
        dimensionB: AnalyticsDimension.DEPARTMENT,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exclut les diagnostics non exploitables par défaut', async () => {
    dataSource.query.mockResolvedValueOnce([]);

    await service.getDistribution(globalScope, {
      dimension: AnalyticsDimension.DIAGNOSIS,
    });

    const [sql] = dataSource.query.mock.calls[0];
    expect(sql).toContain('is_statistically_usable');
  });

  it('inclut les diagnostics non mappés si includeUnmapped', async () => {
    dataSource.query.mockResolvedValueOnce([]);

    await service.getDistribution(globalScope, {
      dimension: AnalyticsDimension.DIAGNOSIS,
      includeUnmapped: true,
    });

    const [sql] = dataSource.query.mock.calls[0];
    expect(sql).not.toContain('is_statistically_usable');
  });

  it('remonte une erreur SQL au lieu de retourner 0', async () => {
    dataSource.query.mockRejectedValueOnce(new Error('relation does not exist'));

    await expect(
      service.getKpi(globalScope, { metric: AnalyticsMetric.PATIENTS }),
    ).rejects.toThrow('relation does not exist');
  });

  it('rejette un tenant invalide', async () => {
    await expect(
      service.getKpi(
        { tenantId: 0, allowedDepartmentIds: null },
        { metric: AnalyticsMetric.PATIENTS },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
