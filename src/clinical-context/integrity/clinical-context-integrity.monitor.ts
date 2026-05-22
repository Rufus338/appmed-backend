import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { AuditService } from '../../audit/audit.service';

@Injectable()
export class ClinicalContextIntegrityMonitor {
  private readonly logger = new Logger(ClinicalContextIntegrityMonitor.name);

  constructor(private readonly auditService: AuditService) {}

  recordShadowWriteFailure(params: {
    tenantId?: number;
    membershipId?: string;
    patientId?: number;
    sourceType?: string;
    sourceId?: string;
    error: unknown;
    metadata?: Record<string, any>;
  }): void {
    const errorMessage =
      params.error instanceof Error
        ? params.error.message
        : String(params.error);

    this.logger.error(
      `Clinical shadow write failed (patient=${params.patientId ?? 'n/a'}, source=${params.sourceType ?? 'n/a'}:${params.sourceId ?? 'n/a'})`,
      params.error instanceof Error ? params.error.stack : errorMessage,
    );

    void this.auditService
      .logAsync({
        action: AuditAction.SHADOW_WRITE,
        resourceType: AuditResourceType.CLINICAL_CONTEXT,
        resourceId:
          params.patientId !== undefined
            ? `patient:${params.patientId}`
            : 'patient:unknown',
        membershipId: params.membershipId,
        userId: params.tenantId,
        endpoint: '/system/clinical-context/shadow-write',
        httpMethod: 'SYSTEM',
        success: false,
        errorMessage,
        metadata: {
          kind: 'SHADOW_WRITE_FAILURE',
          patientId: params.patientId,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          ...(params.metadata ?? {}),
        },
      })
      .catch(() => undefined);
  }

  recordPayloadAnomaly(params: {
    tenantId?: number;
    membershipId?: string;
    patientId?: number;
    sourceType?: string;
    sourceId?: string;
    reason: string;
    metadata?: Record<string, any>;
  }): void {
    this.logger.warn(
      `Clinical payload anomaly detected for patient=${params.patientId ?? 'n/a'} reason=${params.reason}`,
    );

    void this.auditService
      .logAsync({
        action: AuditAction.INTEGRITY_CHECK,
        resourceType: AuditResourceType.CLINICAL_CONTEXT,
        resourceId:
          params.patientId !== undefined
            ? `patient:${params.patientId}`
            : 'patient:unknown',
        membershipId: params.membershipId,
        userId: params.tenantId,
        endpoint: '/system/clinical-context/integrity',
        httpMethod: 'SYSTEM',
        success: false,
        errorMessage: params.reason,
        metadata: {
          kind: 'PAYLOAD_ANOMALY',
          patientId: params.patientId,
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          ...(params.metadata ?? {}),
        },
      })
      .catch(() => undefined);
  }
}
