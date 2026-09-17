import { AnalyticsQueryService, AnalyticsScope } from './analytics-query.service';

/**
 * Palier 3 : les vues matérialisées ne sont utilisées que si le flag est activé,
 * et le repli doit produire le même contrat de réponse.
 */
describe('AnalyticsQueryService × vues matérialisées (palier 3)', () => {
  let dataSource: any;
  let featureFlags: any;

  const scope: AnalyticsScope = { tenantId: 7, allowedDepartmentIds: null };

  const build = (mvEnabled: boolean) => {
    featureFlags = { isEnabled: jest.fn().mockReturnValue(mvEnabled) };
    return new AnalyticsQueryService(dataSource, undefined, undefined, featureFlags);
  };

  beforeEach(() => {
    dataSource = { query: jest.fn().mockResolvedValue([]) };
  });

  describe('department-month-heatmap', () => {
    it('lit la vue matérialisée quand le palier 3 est activé', async () => {
      dataSource.query.mockResolvedValueOnce([
        {
          department_id: 3,
          department_name: 'Médecine interne',
          month: '2026-02-01',
          encounter_type: 'CONSULTATION',
          encounter_count: 40,
          patient_count: 32,
          avg_los_days: '4.25',
        },
      ]);
      const service = build(true);

      const result = await service.getDepartmentMonthHeatmap(scope, {
        startDate: '2026-02-01',
        endDate: '2026-02-28',
      });

      expect(result.source).toBe('mv_activity_by_department');
      expect(result.rows[0]).toMatchObject({
        departmentId: 3,
        month: '2026-02-01',
        encounterCount: 40,
        avgLosDays: 4.25,
        suppressed: false,
      });

      const [sql, params] = dataSource.query.mock.calls[0];
      expect(sql).toContain('"analytics"."mv_activity_by_department"');
      expect(params[0]).toBe(7);
    });

    it('agrège depuis v_encounter quand le palier 3 est désactivé', async () => {
      dataSource.query.mockResolvedValueOnce([
        {
          department_id: 3,
          department_name: 'Médecine interne',
          month: '2026-02-01',
          encounter_type: 'CONSULTATION',
          encounter_count: 40,
          patient_count: 32,
          avg_los_days: '4.25',
        },
      ]);
      const service = build(false);

      const result = await service.getDepartmentMonthHeatmap(scope, {});

      expect(result.source).toBe('v_encounter');
      const [sql] = dataSource.query.mock.calls[0];
      expect(sql).toContain('analytics.v_encounter');
      expect(sql).not.toContain('mv_activity_by_department');
    });

    it('masque les cellules sous le seuil de confidentialité', async () => {
      dataSource.query.mockResolvedValueOnce([
        {
          department_id: 9,
          department_name: 'Service confidentiel',
          month: '2026-02-01',
          encounter_type: 'HOSPITALIZATION',
          encounter_count: 2,
          patient_count: 2,
          avg_los_days: '3.00',
        },
      ]);
      const service = build(true);

      const result = await service.getDepartmentMonthHeatmap(scope, {
        minCellSize: 5,
      });

      expect(result.rows[0]).toMatchObject({
        suppressed: true,
        encounterCount: null,
        patientCount: null,
        avgLosDays: null,
        departmentName: null,
      });
    });

    it('applique 1 = 0 quand aucun département n’est autorisé (vue matérialisée)', async () => {
      dataSource.query.mockResolvedValueOnce([]);
      const service = build(true);

      await service.getDepartmentMonthHeatmap(
        { tenantId: 7, allowedDepartmentIds: [] },
        {},
      );

      const [sql] = dataSource.query.mock.calls[0];
      expect(sql).toContain('1 = 0');
    });
  });

  describe('patients/recency', () => {
    it('calcule depuis mv_patient_dim quand le palier 3 est activé', async () => {
      dataSource.query
        .mockResolvedValueOnce([
          { total_patients: 120, new_patients: 45, recurrent_patients: 75 },
        ])
        .mockResolvedValueOnce([
          { age_band: '0-4', count: 10 },
          { age_band: '5-14', count: 3 },
        ]);
      const service = build(true);

      const result = await service.getPatientRecency(scope, {
        startDate: '2026-01-01',
        endDate: '2026-06-30',
      });

      expect(result.source).toBe('mv_patient_dim');
      expect(result.totalPatients).toBe(120);
      expect(result.newPatients).toBe(45);
      expect(result.recurrentPatients).toBe(75);
      // 10 >= 5 publié, 3 < 5 masqué.
      expect(result.byAgeBand[0]).toEqual({ key: '0-4', count: 10, suppressed: false });
      expect(result.byAgeBand[1]).toEqual({ key: '5-14', count: null, suppressed: true });

      const [sql, params] = dataSource.query.mock.calls[0];
      expect(sql).toContain('"analytics"."mv_patient_dim"');
      expect(params[0]).toBe(7);
    });

    it('calcule depuis v_encounter quand le palier 3 est désactivé', async () => {
      dataSource.query
        .mockResolvedValueOnce([
          { total_patients: 50, new_patients: 20, recurrent_patients: 30 },
        ])
        .mockResolvedValueOnce([{ age_band: '25-44', count: 12 }]);
      const service = build(false);

      const result = await service.getPatientRecency(scope, {
        startDate: '2026-02-01',
        endDate: '2026-02-28',
      });

      expect(result.source).toBe('v_encounter');
      expect(result.totalPatients).toBe(50);
      const [sql] = dataSource.query.mock.calls[0];
      expect(sql).toContain('analytics.v_encounter');
      expect(sql).toContain('WITH per_patient AS');
      expect(sql).not.toContain('mv_patient_dim');
    });

    it('transmet toujours le tenant en premier paramètre lié (les deux paliers)', async () => {
      dataSource.query
        .mockResolvedValueOnce([
          { total_patients: 10, new_patients: 4, recurrent_patients: 6 },
        ])
        .mockResolvedValueOnce([]);

      for (const enabled of [true, false]) {
        dataSource.query.mockClear();
        dataSource.query
          .mockResolvedValueOnce([
            { total_patients: 10, new_patients: 4, recurrent_patients: 6 },
          ])
          .mockResolvedValueOnce([]);
        const service = build(enabled);

        await service.getPatientRecency(scope, {});

        for (const call of dataSource.query.mock.calls) {
          expect(call[1][0]).toBe(7);
        }
      }
    });
  });
});
