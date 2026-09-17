import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ResearchStudyService, ResearchScope } from './research-study.service';
import { ResearchStudyStatus } from '../enums/research.enums';

describe('ResearchStudyService — workflow et isolation', () => {
  let service: ResearchStudyService;
  let studyRepo: any;
  let runRepo: any;
  let exportRepo: any;
  let accessRepo: any;
  let pseudonymization: any;
  let analyticsQueryService: any;
  let analyticsExportService: any;
  let auditService: any;

  const scope: ResearchScope = {
    tenantId: 7,
    membershipId: 'mem-creator',
    allowedDepartmentIds: null,
  };

  const study = (over: Partial<any> = {}) =>
    ({
      id: 'study-1',
      tenantId: 7,
      title: 'Paludisme et grossesse',
      objective: 'Décrire les issues obstétricales',
      spec: { dimension: 'DIAGNOSIS' },
      status: ResearchStudyStatus.DRAFT,
      createdByMembershipId: 'mem-creator',
      containsDirectIdentifiers: false,
      ...over,
    }) as any;

  beforeEach(() => {
    studyRepo = {
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn().mockResolvedValue(null),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    runRepo = {
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      find: jest.fn().mockResolvedValue([]),
    };
    exportRepo = {
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    };
    accessRepo = {
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    };
    pseudonymization = {
      assertNoDirectIdentifiers: jest.fn(),
      containsDirectIdentifiers: jest.fn().mockReturnValue(false),
      hashSpec: jest.fn().mockReturnValue('hash-1'),
      getSaltVersion: jest.fn().mockReturnValue('v1'),
    };
    analyticsQueryService = {
      getKpi: jest.fn().mockResolvedValue({
        metrics: [{ metric: 'PATIENTS', value: 42 }],
        period: { startDate: null, endDate: null },
      }),
      getDistribution: jest.fn().mockResolvedValue({ rows: [] }),
    };
    analyticsExportService = {
      createExport: jest.fn().mockResolvedValue({
        id: 'job-1',
        status: 'COMPLETED',
        rowCount: 3,
        suppressedCellCount: 1,
      }),
      download: jest.fn().mockReturnValue({ filename: 'f.csv', content: 'a;b\n' }),
    };
    auditService = { logAsync: jest.fn().mockResolvedValue(undefined) };

    service = new ResearchStudyService(
      studyRepo,
      runRepo,
      exportRepo,
      accessRepo,
      pseudonymization,
      analyticsQueryService,
      analyticsExportService,
      auditService,
    );
  });

  it('refuse une spec contenant un identifiant direct', async () => {
    pseudonymization.assertNoDirectIdentifiers.mockImplementationOnce(() => {
      throw new BadRequestException('champs interdits');
    });

    await expect(
      service.create(
        { title: 'T', objective: 'Objectif long', spec: { nom: 'Doe' } } as any,
        scope,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('force containsDirectIdentifiers à false et rattache l’hôpital appelant', async () => {
    const created = await service.create(
      { title: 'T', objective: 'Objectif long', spec: { dimension: 'DIAGNOSIS' } } as any,
      scope,
    );

    expect(created.tenantId).toBe(7);
    expect(created.containsDirectIdentifiers).toBe(false);
    expect(created.status).toBe(ResearchStudyStatus.DRAFT);
  });

  it('renvoie 404 pour une étude d’un autre hôpital', async () => {
    studyRepo.findOne.mockResolvedValueOnce(study({ tenantId: 999 }));

    await expect(service.findOne('study-1', scope)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('interdit au créateur d’approuver sa propre étude', async () => {
    studyRepo.findOne.mockResolvedValueOnce(
      study({ status: ResearchStudyStatus.SUBMITTED }),
    );

    await expect(service.approve('study-1', scope)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('autorise un approbateur différent', async () => {
    studyRepo.findOne.mockResolvedValueOnce(
      study({ status: ResearchStudyStatus.SUBMITTED, createdByMembershipId: 'mem-other' }),
    );

    const approved = await service.approve('study-1', scope);

    expect(approved.status).toBe(ResearchStudyStatus.APPROVED);
    expect(approved.approvedByMembershipId).toBe('mem-creator');
  });

  it('refuse une transition interdite', async () => {
    studyRepo.findOne.mockResolvedValueOnce(
      study({ status: ResearchStudyStatus.DRAFT }),
    );

    await expect(service.activate('study-1', scope)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('exécute l’étude approuvée et enregistre la taille de cohorte', async () => {
    studyRepo.findOne.mockResolvedValueOnce(
      study({ status: ResearchStudyStatus.APPROVED }),
    );

    const run = await service.run('study-1', scope);

    expect(run.status).toBe('COMPLETED');
    expect(run.cohortSize).toBe(42);
    expect(run.specHash).toBe('hash-1');
    expect(analyticsQueryService.getKpi).toHaveBeenCalled();
  });

  it('marque le run FAILED en cas d’erreur SQL, sans résultat vide', async () => {
    studyRepo.findOne.mockResolvedValueOnce(
      study({ status: ResearchStudyStatus.APPROVED }),
    );
    analyticsQueryService.getKpi.mockRejectedValueOnce(
      new Error('relation "analytics.v_encounter" does not exist'),
    );

    const run = await service.run('study-1', scope);

    expect(run.status).toBe('FAILED');
    expect(run.error).toContain('does not exist');
    expect(run.result).toBeUndefined();
  });

  it('refuse l’export pseudonymisé au niveau patient (non disponible au MVP)', async () => {
    studyRepo.findOne.mockResolvedValueOnce(study());

    await expect(
      service.createExport('study-1', { level: 'PSEUDONYMIZED' } as any, scope),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('génère un export agrégé contenant le contenu k-anonymisé', async () => {
    studyRepo.findOne.mockResolvedValueOnce(study());

    const exportRow = await service.createExport(
      'study-1',
      { level: 'AGGREGATED_ONLY', minCellSize: 5 } as any,
      scope,
    );

    expect(exportRow.status).toBe('COMPLETED');
    expect(exportRow.rowCount).toBe(3);
    expect(analyticsExportService.createExport).toHaveBeenCalledWith(
      scope,
      expect.objectContaining({ minCellSize: 5 }),
    );
  });

  it('vérifie l’intégrité d’une chaîne d’accès vide', async () => {
    const result = await service.verifyAccessChain(7);
    expect(result.valid).toBe(true);
  });
});
