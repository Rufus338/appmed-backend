import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import {
  AuditAction,
  AuditLog,
  AuditResourceType,
} from '../../audit/audit.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { EncryptionService } from './encryption.service';
import { PhiEncryptionSubscriber } from './phi-encryption.subscriber';

describe('PhiEncryptionSubscriber', () => {
  let dataSource: DataSource;
  let encryptionService: EncryptionService;
  let subscriber: PhiEncryptionSubscriber;

  const buildSubscriber = (encryptionEnabled: boolean) => {
    dataSource = { subscribers: [] } as unknown as DataSource;

    const configService = {
      get: (key: string, defaultValue?: unknown) => {
        const config: Record<string, unknown> = {
          NODE_ENV: 'test',
          ENCRYPTION_KEY: 'test-key-32-chars-long-for-aes-and-rotation-ready',
          ENCRYPTION_SALT: 'test-salt-32-chars-long-for-kdf-rotation-ready',
          ENCRYPTION_KEY_VERSION: 'test-v2',
          // Le chiffrement au repos est opt-in : les tests qui l'exercent
          // doivent l'activer explicitement.
          PHI_ENCRYPTION_ENABLED: encryptionEnabled ? 'true' : 'false',
        };

        return config[key] ?? defaultValue;
      },
    } as ConfigService;

    encryptionService = new EncryptionService(configService);
    return new PhiEncryptionSubscriber(
      dataSource,
      encryptionService,
      configService,
    );
  };

  beforeEach(() => {
    subscriber = buildSubscriber(true);
  });

  it('should auto-register itself on the DataSource', () => {
    expect(dataSource.subscribers).toContain(subscriber);
  });

  it('n’écrit pas de chiffré quand le chiffrement est désactivé (défaut)', () => {
    const plain = buildSubscriber(false);
    const consultation = new Consultation();
    consultation.id = 12;
    consultation.userId = 42;
    consultation.createdByMembershipId = 'membership-1';
    consultation.motifEtPlaintes = 'Fièvre depuis 3 jours';

    plain.beforeInsert({ entity: consultation } as never);

    expect(consultation.motifEtPlaintes).toBe('Fièvre depuis 3 jours');
  });

  it('should encrypt and decrypt consultation PHI fields transparently', () => {
    const consultation = new Consultation();
    consultation.id = 12;
    consultation.userId = 42;
    consultation.createdByMembershipId = 'membership-1';
    consultation.motifEtPlaintes = 'douleurs thoraciques';
    consultation.histoireMaladie = 'évolution depuis 48h';

    subscriber.beforeInsert({ entity: consultation } as any);

    expect(typeof consultation.motifEtPlaintes).toBe('string');
    expect(encryptionService.isEncrypted(consultation.motifEtPlaintes)).toBe(
      true,
    );
    expect(encryptionService.isEncrypted(consultation.histoireMaladie)).toBe(
      true,
    );

    subscriber.afterLoad(consultation);

    expect(consultation.motifEtPlaintes).toBe('douleurs thoraciques');
    expect(consultation.histoireMaladie).toBe('évolution depuis 48h');
  });

  it('should decrypt consultation PHI after insert-time fields gain persistent values', () => {
    const consultation = new Consultation();
    consultation.userId = 42;
    consultation.createdByMembershipId = 'membership-1';
    consultation.status = 'REGISTERED';
    consultation.motifEtPlaintes = 'douleurs abdominales';

    subscriber.beforeInsert({ entity: consultation } as any);

    expect(typeof consultation.motifEtPlaintes).toBe('string');
    expect(encryptionService.isEncrypted(consultation.motifEtPlaintes)).toBe(
      true,
    );

    consultation.id = 77;
    consultation.status = 'COMPLETED';
    consultation.departmentId = 9;

    subscriber.afterLoad(consultation);

    expect(consultation.motifEtPlaintes).toBe('douleurs abdominales');
  });

  it('should encrypt and decrypt audit metadata payloads', () => {
    const auditLog = new AuditLog();
    auditLog.userId = 99;
    auditLog.membershipId = 'membership-audit';
    auditLog.action = AuditAction.BREAK_GLASS_ACTIVATED;
    auditLog.resourceType = AuditResourceType.SECURITY;
    auditLog.metadata = {
      justification: 'urgence vitale',
      patientId: 'patient-7',
    };

    subscriber.beforeInsert({ entity: auditLog } as any);

    expect(typeof auditLog.metadata).toBe('string');
    expect(encryptionService.isEncrypted(auditLog.metadata)).toBe(true);

    auditLog.id = 3;
    subscriber.afterLoad(auditLog);

    expect(auditLog.metadata).toEqual({
      justification: 'urgence vitale',
      patientId: 'patient-7',
    });
  });
});
