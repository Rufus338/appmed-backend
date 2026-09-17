import { AnalyticsQueryService, AnalyticsScope } from './analytics-query.service';
import { AnalyticsRollupService } from './analytics-rollup.service';
import {
  AnalyticsGranularity,
  AnalyticsMetric,
} from '../dto/analytics-query.dto';

/**
 * Preuve du repli/rollup : quand les rollups sont activés ET disponibles, le
 * moteur ne touche pas les vues ; sinon il calcule en direct.
 */
describe('AnalyticsQueryService × rollups (palier 2)', () => {
  let dataSource: any;
  let rollupService: any;

  const scope: AnalyticsScope = { tenantId: 7, allowedDepartmentIds: null };
  const window = { startDate: '2026-02-01', endDate: '2026-02-05' };

  beforeEach(() => {
    dataSource = { query: jest.fn().mockResolvedValue([{ value: 999 }]) };
    rollupService = {
      isEnabled: jest.fn().mockReturnValue(true),
      readSeries: jest.fn(),
    };
  });

  it('lit les rollups pour un KPI couvert et n’interroge pas les vues', async () => {
    rollupService.readSeries.mockResolvedValueOnce([
      { day: '2026-02-01', value: 12, sampleCount: 0 },
      { day: '2026-02-02', value: 8, sampleCount: 0 },
    ]);
    const service = new AnalyticsQueryService(
      dataSource,
      rollupService as unknown as AnalyticsRollupService,
    );

    const result = await service.getKpi(scope, {
      ...window,
      metric: AnalyticsMetric.CONSULTATIONS,
    });

    expect(result.metrics[0]!.value).toBe(20);
    expect(rollupService.readSeries).toHaveBeenCalled();
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('recompose une moyenne pondérée (jamais une moyenne de moyennes)', async () => {
    rollupService.readSeries.mockResolvedValueOnce([
      { day: '2026-02-01', value: 30, sampleCount: 3 }, // 10 j
      { day: '2026-02-02', value: 40, sampleCount: 1 }, // 40 j
    ]);
    const service = new AnalyticsQueryService(
      dataSource,
      rollupService as unknown as AnalyticsRollupService,
    );

    const result = await service.getKpi(scope, {
      ...window,
      metric: AnalyticsMetric.AVG_LOS,
    });

    // (30 + 40) / (3 + 1) = 17.5 et non (10 + 40) / 2 = 25.
    expect(result.metrics[0]!.value).toBe(17.5);
  });

  it('agrège les jours en mois pour une série temporelle', async () => {
    rollupService.readSeries.mockResolvedValueOnce([
      { day: '2026-02-01', value: 5, sampleCount: 0 },
      { day: '2026-02-15', value: 7, sampleCount: 0 },
      { day: '2026-03-02', value: 3, sampleCount: 0 },
    ]);
    const service = new AnalyticsQueryService(
      dataSource,
      rollupService as unknown as AnalyticsRollupService,
    );

    const result = await service.getTimeseries(scope, {
      startDate: '2026-02-01',
      endDate: '2026-03-31',
      metric: AnalyticsMetric.CONSULTATIONS,
      granularity: AnalyticsGranularity.MONTH,
    });

    expect(result.points).toEqual([
      { bucket: '2026-02-01', value: 12 },
      { bucket: '2026-03-01', value: 3 },
    ]);
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('retombe sur le calcul direct si aucun rollup n’existe pour la période', async () => {
    rollupService.readSeries.mockResolvedValueOnce(null);
    dataSource.query.mockResolvedValueOnce([{ value: 42 }]);
    const service = new AnalyticsQueryService(
      dataSource,
      rollupService as unknown as AnalyticsRollupService,
    );

    const result = await service.getKpi(scope, {
      ...window,
      metric: AnalyticsMetric.CONSULTATIONS,
    });

    expect(result.metrics[0]!.value).toBe(42);
    expect(dataSource.query).toHaveBeenCalled();
  });

  it('n’utilise jamais les rollups sans période bornée', async () => {
    const service = new AnalyticsQueryService(
      dataSource,
      rollupService as unknown as AnalyticsRollupService,
    );
    dataSource.query.mockResolvedValueOnce([{ value: 3 }]);

    await service.getKpi(scope, { metric: AnalyticsMetric.CONSULTATIONS });

    expect(rollupService.readSeries).not.toHaveBeenCalled();
    expect(dataSource.query).toHaveBeenCalled();
  });

  it('reste strictement en calcul direct quand les rollups sont désactivés', async () => {
    rollupService.isEnabled.mockReturnValue(false);
    dataSource.query.mockResolvedValueOnce([{ value: 5 }]);
    const service = new AnalyticsQueryService(
      dataSource,
      rollupService as unknown as AnalyticsRollupService,
    );

    const result = await service.getKpi(scope, {
      ...window,
      metric: AnalyticsMetric.CONSULTATIONS,
    });

    expect(result.metrics[0]!.value).toBe(5);
    expect(rollupService.readSeries).not.toHaveBeenCalled();
  });
});
