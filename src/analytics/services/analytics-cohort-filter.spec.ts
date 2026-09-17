import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { AnalyticsQueryService, AnalyticsScope } from './analytics-query.service';
import {
  AnalyticsMetric,
  AnalyticsQueryDto,
} from '../dto/analytics-query.dto';

/**
 * 🔒 Le filtre de cohorte (`patientIds`) est **interne** : il ne doit jamais être
 * pilotable par une requête HTTP, et il doit réellement filtrer en SQL.
 */
describe('Filtre de cohorte interne (consentement recherche)', () => {
  const scope: AnalyticsScope = { tenantId: 7, allowedDepartmentIds: null };

  it('rejette un `patientIds` fourni par le client (comme le ValidationPipe global)', async () => {
    const instance = plainToInstance(AnalyticsQueryDto, {
      metric: 'PATIENTS',
      patientIds: [1, 2, 3],
    });

    const errors = await validate(instance, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(errors.some((error) => error.property === 'patientIds')).toBe(true);
  });

  it('applique le filtre patients en SQL quand il est fourni en interne', async () => {
    const dataSource = { query: jest.fn().mockResolvedValue([{ value: 2 }]) };
    const service = new AnalyticsQueryService(dataSource as any);

    await service.getKpi(scope, {
      metric: AnalyticsMetric.PATIENTS,
      patientIds: [11, 22],
    });

    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain('patient_id = ANY(');
    expect(params).toContainEqual([11, 22]);
    expect(params[0]).toBe(7);
  });

  it('bypass les rollups dès qu’une cohorte est imposée (exactitude)', async () => {
    const dataSource = { query: jest.fn().mockResolvedValue([{ value: 1 }]) };
    const rollupService = {
      isEnabled: jest.fn().mockReturnValue(true),
      readSeries: jest.fn().mockResolvedValue([
        { day: '2026-02-01', value: 99, sampleCount: 0 },
      ]),
    };
    const service = new AnalyticsQueryService(
      dataSource as any,
      rollupService as any,
    );

    const result = await service.getKpi(scope, {
      metric: AnalyticsMetric.CONSULTATIONS,
      startDate: '2026-02-01',
      endDate: '2026-02-28',
      patientIds: [5],
    });

    expect(rollupService.readSeries).not.toHaveBeenCalled();
    expect(dataSource.query).toHaveBeenCalled();
    expect(result.metrics[0]!.value).toBe(1);
  });

  it('cohorte vide explicite (patient_id = -1) donne zéro sans erreur', async () => {
    const dataSource = { query: jest.fn().mockResolvedValue([{ value: 0 }]) };
    const service = new AnalyticsQueryService(dataSource as any);

    const result = await service.getKpi(scope, {
      metric: AnalyticsMetric.PATIENTS,
      patientIds: [-1],
    });

    const [sql] = dataSource.query.mock.calls[0];
    expect(sql).toContain('patient_id = ANY(');
    expect(result.metrics[0]!.value).toBe(0);
  });
});
