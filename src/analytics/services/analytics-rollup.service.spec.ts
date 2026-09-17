import { BadRequestException } from '@nestjs/common';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsRollupDimensionType } from '../entities/analytics-daily-metric.entity';
import { AnalyticsMetric } from '../dto/analytics-query.dto';

describe('AnalyticsRollupService — palier 2', () => {
  let service: AnalyticsRollupService;
  let dataSource: any;
  let featureFlags: any;

  beforeEach(() => {
    dataSource = { query: jest.fn().mockResolvedValue([]) };
    featureFlags = { isEnabled: jest.fn().mockReturnValue(false) };
    service = new AnalyticsRollupService(dataSource, featureFlags);
  });

  it('est désactivé par défaut (aucun rollup implicite)', () => {
    expect(service.isEnabled()).toBe(false);

    featureFlags.isEnabled.mockReturnValue(true);
    expect(service.isEnabled()).toBe(true);
  });

  it('exige une fenêtre explicite (jamais tout l’historique par accident)', async () => {
    await expect(
      service.rebuild({ from: '', to: '2026-02-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.rebuild({ from: '2026-02-01', to: '2026-02-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('purge la fenêtre du tenant puis écrit des lignes scopées', async () => {
    dataSource.query
      .mockResolvedValueOnce(undefined) // DELETE
      .mockResolvedValueOnce([
        { day: '2026-02-01', value: '5', sample_count: '0', dimension_key: null },
      ]) // compute
      .mockResolvedValueOnce(undefined); // INSERT ... ON CONFLICT

    const result = await service.rebuild({
      tenantId: 7,
      from: '2026-02-01',
      to: '2026-02-02',
      metrics: [AnalyticsMetric.CONSULTATIONS],
      dimensionTypes: [AnalyticsRollupDimensionType.ALL],
    });

    expect(result.rowsWritten).toBe(1);
    expect(result.tenants).toBe(1);

    const [deleteSql, deleteParams] = dataSource.query.mock.calls[0];
    expect(deleteSql).toContain('DELETE FROM "analytics"."analytics_daily_metric"');
    expect(deleteParams[0]).toBe(7);

    // Bucket journalier stable quel que soit le fuseau de la session PostgreSQL.
    const [computeSql] = dataSource.query.mock.calls[1];
    expect(computeSql).toContain("AT TIME ZONE 'UTC'");

    const [insertSql, insertParams] = dataSource.query.mock.calls[2];
    expect(insertSql).toContain('ON CONFLICT');
    expect(insertParams[0]).toBe(7);
    expect(insertSql).not.toContain('999');
  });

  it('n’écrit rien quand la période ne contient aucune donnée', async () => {
    dataSource.query
      .mockResolvedValueOnce(undefined) // DELETE
      .mockResolvedValueOnce([]); // compute → vide

    const result = await service.rebuild({
      tenantId: 7,
      from: '2026-02-01',
      to: '2026-02-02',
      metrics: [AnalyticsMetric.CONSULTATIONS],
    });

    expect(result.rowsWritten).toBe(0);
    expect(dataSource.query).toHaveBeenCalledTimes(2);
  });

  it('readSeries renvoie null si aucun rollup n’existe (repli direct)', async () => {
    dataSource.query.mockResolvedValueOnce([]);

    const series = await service.readSeries(
      { tenantId: 7, allowedDepartmentIds: null },
      AnalyticsMetric.CONSULTATIONS,
      new Date('2026-02-01'),
      new Date('2026-02-10'),
    );

    expect(series).toBeNull();
  });

  it('readSeries renvoie les valeurs agrégées avec le tenant en premier paramètre', async () => {
    dataSource.query.mockResolvedValueOnce([
      { day: '2026-02-01', value: '12', sample_count: '0' },
      { day: '2026-02-02', value: '8', sample_count: '0' },
    ]);

    const series = await service.readSeries(
      { tenantId: 7, allowedDepartmentIds: null },
      AnalyticsMetric.CONSULTATIONS,
      new Date('2026-02-01'),
      new Date('2026-02-10'),
    );

    expect(series).toEqual([
      { day: '2026-02-01', value: 12, sampleCount: 0 },
      { day: '2026-02-02', value: 8, sampleCount: 0 },
    ]);
    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain('"tenant_id" = $1');
    expect(params[0]).toBe(7);
  });

  it('readSeries renvoie un tableau vide (autoritaire) si aucun département autorisé', async () => {
    const series = await service.readSeries(
      { tenantId: 7, allowedDepartmentIds: [] },
      AnalyticsMetric.CONSULTATIONS,
      new Date('2026-02-01'),
      new Date('2026-02-10'),
    );

    expect(series).toEqual([]);
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('refreshMaterializedViews tente CONCURRENTLY et tolère un échec', async () => {
    dataSource.query
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('unique index required'));

    const result = await service.refreshMaterializedViews(true);

    expect(result.refreshed).toEqual(['mv_patient_dim']);
    expect(dataSource.query.mock.calls[0][0]).toContain('CONCURRENTLY');
  });

  it('getStatus retourne l’état et les bornes des rollups du tenant', async () => {
    dataSource.query.mockResolvedValueOnce([
      {
        metric_code: 'CONSULTATIONS',
        dimension_type: 'ALL',
        rows: '31',
        min_date: '2026-01-01',
        max_date: '2026-01-31',
        last_computed_at: '2026-02-01T02:30:00Z',
      },
    ]);

    const status = await service.getStatus({
      tenantId: 7,
      allowedDepartmentIds: null,
    });

    expect(status.enabled).toBe(false);
    expect(status.metrics[0]).toEqual({
      metricCode: 'CONSULTATIONS',
      dimensionType: 'ALL',
      rows: 31,
      minDate: '2026-01-01',
      maxDate: '2026-01-31',
      lastComputedAt: '2026-02-01T02:30:00Z',
    });
  });
});
