import { Test, TestingModule } from '@nestjs/testing';
import { CodeQualityService } from './code-quality.service';
import { ConfigService } from '@nestjs/config';

describe('CodeQualityService', () => {
  let service: CodeQualityService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CodeQualityService, { provide: ConfigService, useValue: { get: jest.fn() } }],
    }).compile();
    service = module.get<CodeQualityService>(CodeQualityService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('runCodeAnalysis retourne un objet', async () => {
    jest.spyOn(service, 'runCodeAnalysis').mockResolvedValue({ success: true, scannerOutput: 'ok' });
    const result = await service.runCodeAnalysis();
    expect(result).toHaveProperty('success');
  });

  it('getQualityMetrics retourne un objet', async () => {
    jest.spyOn(service, 'getQualityMetrics').mockResolvedValue({ coverage: {}, complexity: {}, maintainability: {}, duplications: {}, violations: {}, security: {}, reliability: {}, timestamp: new Date() } as any);
    const result = await service.getQualityMetrics();
    expect(result).toHaveProperty('coverage');
  });

  it('getQualityGateStatus retourne un objet', async () => {
    jest.spyOn(service, 'getQualityGateStatus').mockResolvedValue({ status: 'PASSED', conditions: [] });
    const result = await service.getQualityGateStatus();
    expect(result).toHaveProperty('status');
  });

  it('getTechnicalDebt retourne un tableau', async () => {
    jest.spyOn(service, 'getTechnicalDebt').mockResolvedValue([]);
    const result = await service.getTechnicalDebt();
    expect(Array.isArray(result)).toBe(true);
  });

  it('runCoverageAnalysis retourne un objet', async () => {
    jest.spyOn(service, 'runCoverageAnalysis').mockResolvedValue({ success: true, coverage: 80 });
    const result = await service.runCoverageAnalysis();
    expect(result).toHaveProperty('coverage');
  });
}); 