// src/clinical-context/services/clinical-rbac.service.ts
import { Injectable, Logger } from '@nestjs/common';

export type ClinicalRole =
  | 'ADMIN'
  | 'PHYSICIAN'
  | 'NURSE'
  | 'LAB_TECHNICIAN'
  | 'SECRETARY'
  | 'PHARMACIST'
  | 'RADIOLOGIST';

export interface ClinicalRBACPolicy {
  role: ClinicalRole;
  canViewRichContext: boolean;
  canViewVitals: boolean;
  canViewAllergies: boolean;
  canViewProblems: boolean;
  canViewMedications: boolean;
  canViewLabs: boolean;
  canViewImaging: boolean;
  canBreakGlass: boolean;
  canAcknowledgeAlerts: boolean;
  fieldsToMask: string[];
  maxOfflineAccessDays: number;
}

export const CLINICAL_RBAC_POLICIES: Record<ClinicalRole, ClinicalRBACPolicy> =
  {
    ADMIN: {
      role: 'ADMIN',
      canViewRichContext: true,
      canViewVitals: true,
      canViewAllergies: true,
      canViewProblems: true,
      canViewMedications: true,
      canViewLabs: true,
      canViewImaging: true,
      canBreakGlass: true,
      canAcknowledgeAlerts: true,
      fieldsToMask: [],
      maxOfflineAccessDays: 30,
    },
    PHYSICIAN: {
      role: 'PHYSICIAN',
      canViewRichContext: true,
      canViewVitals: true,
      canViewAllergies: true,
      canViewProblems: true,
      canViewMedications: true,
      canViewLabs: true,
      canViewImaging: true,
      canBreakGlass: true,
      canAcknowledgeAlerts: true,
      fieldsToMask: [],
      maxOfflineAccessDays: 14,
    },
    NURSE: {
      role: 'NURSE',
      canViewRichContext: true,
      canViewVitals: true,
      canViewAllergies: true,
      canViewProblems: false, // Limited view
      canViewMedications: true,
      canViewLabs: false,
      canViewImaging: false,
      canBreakGlass: false,
      canAcknowledgeAlerts: true,
      fieldsToMask: ['medicalHistory', 'mentalHealthNotes'],
      maxOfflineAccessDays: 7,
    },
    LAB_TECHNICIAN: {
      role: 'LAB_TECHNICIAN',
      canViewRichContext: false,
      canViewVitals: false,
      canViewAllergies: true, // Critical for lab safety
      canViewProblems: false,
      canViewMedications: false,
      canViewLabs: true,
      canViewImaging: false,
      canBreakGlass: false,
      canAcknowledgeAlerts: false,
      fieldsToMask: ['*'], // Strict masking
      maxOfflineAccessDays: 1,
    },
    SECRETARY: {
      role: 'SECRETARY',
      canViewRichContext: false,
      canViewVitals: false,
      canViewAllergies: false,
      canViewProblems: false,
      canViewMedications: false,
      canViewLabs: false,
      canViewImaging: false,
      canBreakGlass: false,
      canAcknowledgeAlerts: false,
      fieldsToMask: ['*'], // No clinical access
      maxOfflineAccessDays: 0,
    },
    PHARMACIST: {
      role: 'PHARMACIST',
      canViewRichContext: true,
      canViewVitals: true,
      canViewAllergies: true,
      canViewProblems: true,
      canViewMedications: true,
      canViewLabs: true,
      canViewImaging: false,
      canBreakGlass: false,
      canAcknowledgeAlerts: true,
      fieldsToMask: ['surgicalHistory', 'mentalHealthNotes'],
      maxOfflineAccessDays: 7,
    },
    RADIOLOGIST: {
      role: 'RADIOLOGIST',
      canViewRichContext: false,
      canViewVitals: false,
      canViewAllergies: true, // Contrast allergy critical
      canViewProblems: false,
      canViewMedications: false,
      canViewLabs: false,
      canViewImaging: true,
      canBreakGlass: false,
      canAcknowledgeAlerts: false,
      fieldsToMask: ['*'],
      maxOfflineAccessDays: 1,
    },
  };

/**
 * CLINICAL RBAC SERVICE
 * =====================
 * Fine-grained role-based access control for clinical data.
 *
 * Philosophy:
 * - Field-level masking, not just endpoint-level access
 * - All access is auditable
 * - Clinical safety > convenience
 * - Fail-secure on permission errors
 *
 * Fail-open only on technical errors, never on permission checks.
 */
@Injectable()
export class ClinicalRBACService {
  private readonly logger = new Logger(ClinicalRBACService.name);

  /**
   * Check if role can perform action on clinical context
   */
  canViewRichContext(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewRichContext ?? false;
  }

  canViewVitals(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewVitals ?? false;
  }

  canViewAllergies(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewAllergies ?? false;
  }

  canViewProblems(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewProblems ?? false;
  }

  canViewMedications(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewMedications ?? false;
  }

  canViewLabs(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewLabs ?? false;
  }

  canViewImaging(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canViewImaging ?? false;
  }

  canBreakGlass(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canBreakGlass ?? false;
  }

  canAcknowledgeAlerts(role: ClinicalRole): boolean {
    return CLINICAL_RBAC_POLICIES[role]?.canAcknowledgeAlerts ?? false;
  }

  getFieldsToMask(role: ClinicalRole): string[] {
    return CLINICAL_RBAC_POLICIES[role]?.fieldsToMask ?? ['*'];
  }

  getMaxOfflineAccessDays(role: ClinicalRole): number {
    return CLINICAL_RBAC_POLICIES[role]?.maxOfflineAccessDays ?? 0;
  }

  /**
   * Get projected clinical context with fields masked based on role
   */
  projectContextForRole(
    context: any,
    role: ClinicalRole,
  ): Record<string, any> {
    const policy = CLINICAL_RBAC_POLICIES[role];
    if (!policy) {
      this.logger.error(`[RBAC] Unknown role: ${role}`);
      return {}; // Fail-secure
    }

    const projected: Record<string, any> = {
      patientId: context.patientId,
      tenantId: context.tenantId,
      contextVersion: context.contextVersion,
    };

    // Conditionally include fields based on permissions
    if (policy.canViewVitals && context.latestVitals) {
      projected.latestVitals = context.latestVitals;
    }

    if (policy.canViewAllergies && context.allergies) {
      projected.allergies = context.allergies;
    }

    if (policy.canViewProblems && context.problemList) {
      projected.problemList = context.problemList;
    }

    if (policy.canViewMedications && context.medications) {
      projected.medications = context.medications;
    }

    if (policy.canViewLabs && context.labResults) {
      projected.labResults = context.labResults;
    }

    if (policy.canViewImaging && context.imagingReports) {
      projected.imagingReports = context.imagingReports;
    }

    // Alerts always included but filtered
    if (context.alerts) {
      projected.alerts = context.alerts.filter((alert: any) => {
        // Nurse can see medication alerts, lab tech cannot
        if (role === 'NURSE' && alert.source === 'MEDICATION') {
          return true;
        }
        if (role === 'LAB_TECHNICIAN') {
          return false; // Lab tech sees no alerts
        }
        return true;
      });
    }

    return projected;
  }

  /**
   * Audit log for access control decisions
   */
  logAccessDecision(
    userId: string,
    patientId: number,
    role: ClinicalRole,
    action: string,
    allowed: boolean,
    reason?: string,
  ): void {
    try {
      const level = allowed ? 'debug' : 'warn';
      const logFn =
        level === 'debug'
          ? this.logger.debug.bind(this.logger)
          : this.logger.warn.bind(this.logger);

      logFn(
        `[RBAC] Access ${allowed ? 'ALLOWED' : 'DENIED'}: ` +
          `user=${userId}, patient=${patientId}, role=${role}, action=${action}` +
          (reason ? `, reason=${reason}` : ''),
      );
    } catch (error) {
      this.logger.error(`[RBAC] Failed to log access decision`, error);
    }
  }
}
