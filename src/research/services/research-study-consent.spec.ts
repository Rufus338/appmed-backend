import { BadRequestException } from '@nestjs/common';
import { ResearchStudyService, ResearchScope } from './research-study.service';
import { ResearchStudyStatus } from '../enums/research.enums';

/**
 * Application effective du consentement : la cohorte de recherche ne doit
 * JAMAIS se replier silencieusement sur « tous les patients ».
 */
describe('ResearchStudyService × consentement patient', () => {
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
    membershipId: 'mem-1',
    allowedDepartmentIds: null,
  };

  const study = {
    id: 'study-1',
    tenantId: 7,
    title: 'Cohorte diabète',
    objective: 'Décrire la cohorte',
    spec: { metric: 'PATIENTS', dimension: 'GENDER' },
    status: ResearchStudyStatus.APPROVED,
    createdByMembershipId: 'mem-1',
    containsDirectIdentifiers: false,
    expiresAt: null,
  } as any;

  const build = (options: {
    consentRequired: boolean;
    consentedIds?: number[];
    withConsentService?: boolean;
  }) => {
    studyRepo = {
      findOne: jest.fn().mockResolvedValue(study),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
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
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };
    accessRepo = {
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
    };
    pseudonymization = {
      assertNoDirectIdentifiers: jest.fn(),
      hashSpec: jest.fn().mockReturnValue('hash'),
      getSaltVersion: jest.fn().mockReturnValue('v1'),
    };
    analyticsQueryService = {
      getKpi: jest.fn().mockResolvedValue({
        metrics: [{ metric: 'PATIENTS', value: options.consentedIds?.length ?? 0 }],
        period: { startDate: null, endDate: null },
      }),
      getDistribution: jest.fn().mockResolvedValue({ rows: [] }),
    };
    analyticsExportService = {
      createExport: jest.fn().mockResolvedValue({
        id: 'job-1',
        status: 'COMPLETED',
        rowCount: 1,
        suppressedCellCount: 0,
      }),
      download: jest.fn().mockReturnValue({ filename: 'f.csv', content: '' }),
    };
    auditService = { logAsync: jest.fn() };

    const consentService = options.withConsentService === false
      ? undefined
      : {
          listConsentedPatientIds: jest
            .fn()
            .mockResolvedValue(options.consentedIds ?? []),
        };

    service = new ResearchStudyService(
      studyRepo,
      runRepo,
      exportRepo,
      accessRepo,
      pseudonymization,
      analyticsQueryService,
      analyticsExportService,
      auditService,
      consentService as any,
      { isEnabled: jest.fn().mockReturnValue(options.consentRequired) } as any,
    );
  };

  it('flag off : comportement historique, aucun filtre patient', async () => {
    build({ consentRequired: false });

    await service.run('study-1', scope);

    const [, spec] = analyticsQueryService.getKpi.mock.calls[0];
    expect(spec.patientIds).toBeUndefined();
  });

  it('flag on : la cohorte est restreinte aux patients consentis', async () => {
    build({ consentRequired: true, consentedIds: [10, 20, 30] });

    const run = await service.run('study-1', scope);

    const [, spec] = analyticsQueryService.getKpi.mock.calls[0];
    expect(spec.patientIds).toEqual([10, 20, 30]);
    expect((run.result as any).consent).toEqual({
      required: true,
      consentedPatients: 3,
    });
    expect(run.cohortSize).toBe(3);
  });

  it('flag on sans aucun consentement : cohorte VIDE, jamais tous les patients', async () => {
    build({ consentRequired: true, consentedIds: [] });

    const run = await service.run('study-1', scope);

    const [, spec] = analyticsQueryService.getKpi.mock.calls[0];
    expect(spec.patientIds).toEqual([-1]);
    expect((run.result as any).consent.consentedPatients).toBe(0);
  });

  it('flag on : l’export est lui aussi restreint', async () => {
    build({ consentRequired: true, consentedIds: [5, 6] });

    await service.createExport('study-1', { level: 'AGGREGATED_ONLY' } as any, scope);

    const [, spec] = analyticsExportService.createExport.mock.calls[0];
    expect(spec.patientIds).toEqual([5, 6]);
  });

  it('flag on sans service de consentement : erreur explicite (jamais silencieux)', async () => {
    build({ consentRequired: true, withConsentService: false });

    await expect(service.run('study-1', scope)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
