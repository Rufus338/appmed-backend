import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PatientResearchConsentService } from './patient-research-consent.service';
import {
  ResearchConsentScope,
  ResearchConsentStatus,
} from '../enums/patient-research-consent.enums';

describe('PatientResearchConsentService', () => {
  let service: PatientResearchConsentService;
  let repo: any;
  let studyRepo: any;
  let patientRepo: any;

  const baseRow = (over: Partial<any> = {}) =>
    ({
      id: 'consent-1',
      tenantId: 7,
      patientId: 100,
      status: ResearchConsentStatus.GRANTED,
      scope: ResearchConsentScope.GENERAL_RESEARCH,
      studyId: null,
      consentVersion: 'v1',
      expiresAt: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      isEffective: jest.fn().mockReturnValue(true),
      ...over,
    }) as any;

  beforeEach(() => {
    repo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((data: any) => data),
      save: jest.fn(async (data: any) => data),
    };
    studyRepo = { findOne: jest.fn() };
    patientRepo = { findOne: jest.fn() };
    service = new PatientResearchConsentService(repo, studyRepo, patientRepo);
  });

  describe('record', () => {
    it('refuse un consentement d’étude sans studyId', async () => {
      await expect(
        service.record(7, 100, {
          status: ResearchConsentStatus.GRANTED,
          scope: ResearchConsentScope.SPECIFIC_STUDY,
          consentVersion: 'v1',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuse un studyId sur un consentement général', async () => {
      await expect(
        service.record(7, 100, {
          status: ResearchConsentStatus.GRANTED,
          scope: ResearchConsentScope.GENERAL_RESEARCH,
          studyId: 'study-1',
          consentVersion: 'v1',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuse un patient d’une autre structure (404, pas 403)', async () => {
      patientRepo.findOne.mockResolvedValueOnce({ id: 100, userId: 999 });

      await expect(
        service.record(7, 100, {
          status: ResearchConsentStatus.GRANTED,
          consentVersion: 'v1',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('refuse une étude d’une autre structure', async () => {
      patientRepo.findOne.mockResolvedValueOnce({ id: 100, userId: 7 });
      studyRepo.findOne.mockResolvedValueOnce({ id: 'study-1', tenantId: 999 });

      await expect(
        service.record(7, 100, {
          status: ResearchConsentStatus.GRANTED,
          scope: ResearchConsentScope.SPECIFIC_STUDY,
          studyId: 'study-1',
          consentVersion: 'v1',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('remplace le consentement actif en conservant l’historique', async () => {
      patientRepo.findOne.mockResolvedValueOnce({ id: 100, userId: 7 });
      const previous = baseRow({ id: 'old' });
      repo.findOne.mockResolvedValueOnce(previous);

      const created = await service.record(7, 100, {
        status: ResearchConsentStatus.REFUSED,
        consentVersion: 'v2',
      });

      expect(previous.status).toBe(ResearchConsentStatus.EXPIRED);
      expect(previous.expiresAt).toBeInstanceOf(Date);
      expect(created.supersedesConsentId).toBe('old');
      expect(created.status).toBe(ResearchConsentStatus.REFUSED);
      expect(created.refusedAt).toBeInstanceOf(Date);
      expect(created.grantedAt).toBeNull();
    });
  });

  describe('withdraw', () => {
    it('refuse un consentement d’une autre structure', async () => {
      repo.findOne.mockResolvedValueOnce(baseRow({ tenantId: 999 }));

      await expect(service.withdraw(7, 'consent-1', 'demande')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('marque le retrait avec motif et horodatage', async () => {
      repo.findOne.mockResolvedValueOnce(baseRow());

      const withdrawn = await service.withdraw(7, 'consent-1', 'retrait du patient');

      expect(withdrawn.status).toBe(ResearchConsentStatus.WITHDRAWN);
      expect(withdrawn.withdrawnAt).toBeInstanceOf(Date);
      expect(withdrawn.withdrawalReason).toBe('retrait du patient');
    });
  });

  describe('consentement effectif', () => {
    it('le consentement spécifique à l’étude prime sur le général', async () => {
      const general = baseRow({ id: 'general' });
      const specific = baseRow({
        id: 'specific',
        scope: ResearchConsentScope.SPECIFIC_STUDY,
        studyId: 'study-1',
      });
      repo.find.mockResolvedValueOnce([general, specific]);

      const consent = await service.getEffectiveConsent(7, 100, 'study-1');

      expect(consent?.id).toBe('specific');
    });

    it('autorise seulement un GRANTED effectif', async () => {
      repo.find.mockResolvedValueOnce([baseRow({ isEffective: () => true })]);
      await expect(service.isReuseAuthorized(7, 100, 'study-1')).resolves.toBe(true);

      repo.find.mockResolvedValueOnce([baseRow({ isEffective: () => false })]);
      await expect(service.isReuseAuthorized(7, 100, 'study-1')).resolves.toBe(false);
    });

    it('un refus bloque la réutilisation', async () => {
      repo.find.mockResolvedValueOnce([
        baseRow({ status: ResearchConsentStatus.REFUSED, isEffective: () => false }),
      ]);

      await expect(service.isReuseAuthorized(7, 100)).resolves.toBe(false);
    });

    it('aucun consentement => non autorisé', async () => {
      repo.find.mockResolvedValueOnce([]);
      await expect(service.isReuseAuthorized(7, 100)).resolves.toBe(false);
    });
  });

  describe('listConsentedPatientIds', () => {
    it('déduplique et exclut les consentements expirés', async () => {
      repo.find.mockResolvedValueOnce([
        {
          id: '1',
          patientId: 100,
          status: ResearchConsentStatus.GRANTED,
          expiresAt: null,
        },
        {
          id: '2',
          patientId: 100,
          status: ResearchConsentStatus.GRANTED,
          expiresAt: null,
        },
        {
          id: '3',
          patientId: 200,
          status: ResearchConsentStatus.GRANTED,
          expiresAt: new Date('2020-01-01T00:00:00Z'),
        },
      ]);

      const ids = await service.listConsentedPatientIds(7, 'study-1');

      expect(ids).toEqual([100]);
    });

    it('retourne une liste vide si personne n’a consenti', async () => {
      repo.find.mockResolvedValueOnce([]);
      await expect(service.listConsentedPatientIds(7, 'study-1')).resolves.toEqual([]);
    });
  });

  describe('getCoverage', () => {
    it('compte les statuts et dérive les expirations', async () => {
      repo.find.mockResolvedValueOnce([
        { id: '1', status: ResearchConsentStatus.GRANTED, expiresAt: null },
        {
          id: '2',
          status: ResearchConsentStatus.GRANTED,
          expiresAt: new Date('2020-01-01T00:00:00Z'),
        },
        { id: '3', status: ResearchConsentStatus.REFUSED, expiresAt: null },
        { id: '4', status: ResearchConsentStatus.WITHDRAWN, expiresAt: null },
        { id: '5', status: ResearchConsentStatus.EXPIRED, expiresAt: null },
      ]);

      const coverage = await service.getCoverage(7, 'study-1');

      expect(coverage).toMatchObject({
        tenantId: 7,
        studyId: 'study-1',
        granted: 1,
        refused: 1,
        withdrawn: 1,
        expired: 2,
      });
    });
  });

  describe('assertReuseAuthorized', () => {
    it('lève une erreur explicite sans consentement', () => {
      expect(() => service.assertReuseAuthorized(false)).toThrow();
      expect(() => service.assertReuseAuthorized(true)).not.toThrow();
    });
  });
});
