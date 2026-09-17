import { ClinicalDiagnosisBackfillService } from './clinical-diagnosis-backfill.service';
import { DiagnosisMappingStatus } from './enums/clinical-diagnosis.enums';

describe('ClinicalDiagnosisBackfillService', () => {
  let service: ClinicalDiagnosisBackfillService;
  let repo: any;
  let dataSource: any;
  let normalizer: any;

  const consultationRow = {
    id: 1,
    createdAt: '2026-01-01T10:00:00Z',
    origin: 'Paludisme',
    tenant_id: 7,
    patientId: 100,
    departmentId: null,
    medecinMembershipId: null,
  };

  beforeEach(() => {
    repo = {
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(),
    };
    dataSource = {
      query: jest.fn(),
    };
    normalizer = {
      resolve: jest.fn().mockResolvedValue({
        dictionaryId: 10,
        cim10Code: 'B54',
        label: 'Paludisme',
        normalizedKey: 'paludisme',
        mappingStatus: DiagnosisMappingStatus.AUTO_EXACT,
        confidence: 100,
        suggestions: [],
      }),
    };

    service = new ClinicalDiagnosisBackfillService(
      repo,
      dataSource,
      normalizer,
    );
  });

  it('dry-run : compte les correspondances sans jamais écrire', async () => {
    dataSource.query
      .mockResolvedValueOnce([consultationRow])
      .mockResolvedValueOnce([]);

    const report = await service.run({
      source: 'CONSULTATION',
      batchSize: 500,
      dryRun: true,
    });

    expect(report.scanned).toBe(1);
    expect(report.green).toBe(1);
    expect(report.created).toBe(0);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('apply : écrit des lignes BACKFILL rattachées au runId', async () => {
    dataSource.query
      .mockResolvedValueOnce([consultationRow])
      .mockResolvedValueOnce([]);

    const report = await service.run({
      source: 'CONSULTATION',
      batchSize: 500,
      dryRun: false,
    });

    expect(report.created).toBe(1);
    expect(repo.save).toHaveBeenCalledTimes(1);
    const saved = repo.save.mock.calls[0][0];
    expect(saved.sourceType).toBe('BACKFILL');
    expect(saved.backfillRunId).toBe(report.runId);
    expect(saved.origin).toBe('Paludisme');
    expect(saved.dictionaryId).toBe(10);
  });

  it('idempotence : ne recrée pas une identité déjà courante', async () => {
    dataSource.query
      .mockResolvedValueOnce([consultationRow])
      .mockResolvedValueOnce([]);
    repo.find.mockResolvedValueOnce([
      { dictionaryId: 10, normalizedKey: 'paludisme', role: 'PRINCIPAL' },
    ]);

    const report = await service.run({
      source: 'CONSULTATION',
      batchSize: 500,
      dryRun: false,
    });

    expect(report.created).toBe(0);
    expect(report.skipped).toBe(1);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('HOSPITALIZATION_ADMISSION_REASON : n’importe que les correspondances exactes', async () => {
    dataSource.query
      .mockResolvedValueOnce([
        {
          id: 9,
          occurred_at: '2026-02-01T00:00:00Z',
          origin: 'Fièvre depuis 3 jours',
          tenant_id: 7,
          patientId: 100,
          departmentId: 2,
          responsibleDoctorMembershipId: null,
        },
      ])
      .mockResolvedValueOnce([]);
    normalizer.resolve.mockResolvedValueOnce({
      dictionaryId: null,
      cim10Code: null,
      label: 'Fièvre depuis 3 jours',
      normalizedKey: 'fievre_depuis_3_jours',
      mappingStatus: DiagnosisMappingStatus.UNMAPPED,
      confidence: null,
      suggestions: [],
    });

    const report = await service.run({
      source: 'HOSPITALIZATION_ADMISSION_REASON',
      dryRun: false,
    });

    expect(report.scanned).toBe(1);
    expect(report.skipped).toBe(1);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('rollback : ne supprime que les lignes du lot (sourceType BACKFILL)', async () => {
    const execute = jest.fn().mockResolvedValue({ affected: 3 });
    const qb: any = {
      delete: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      execute,
    };
    repo.createQueryBuilder.mockReturnValue(qb);

    const result = await service.rollback('run-123');

    expect(result.deleted).toBe(3);
    expect(qb.where).toHaveBeenCalledWith(
      '"sourceType" = :sourceType',
      expect.objectContaining({ sourceType: 'BACKFILL' }),
    );
    expect(qb.andWhere).toHaveBeenCalledWith('"backfillRunId" = :runId', {
      runId: 'run-123',
    });
  });

  it('getRunSummary : compte les lignes créées par le lot', async () => {
    repo.count.mockResolvedValueOnce(12);

    const summary = await service.getRunSummary('run-123');

    expect(summary).toEqual({ runId: 'run-123', created: 12 });
    expect(repo.count).toHaveBeenCalledWith({
      where: { backfillRunId: 'run-123' },
    });
  });
});
