// src/clinical-context/services/offline-conflict-resolver.service.ts
import { Injectable, Logger } from '@nestjs/common';

export interface ConflictingChange {
  field: string;
  localValue: any;
  remoteValue: any;
  localTimestamp: Date;
  remoteTimestamp: Date;
  source: 'LOCAL' | 'REMOTE';
}

export interface MergeResolution {
  field: string;
  selectedValue: any;
  selectedSource: 'LOCAL' | 'REMOTE' | 'MERGED';
  reason: string;
  requiresClinicianReview: boolean;
}

export type MergePolicy =
  | 'LAST_WRITE_WINS'
  | 'REMOTE_WINS'
  | 'LOCAL_WINS'
  | 'REQUIRES_REVIEW'
  | 'MERGE_ARRAYS';

/**
 * OFFLINE CONFLICT RESOLVER SERVICE
 * ==================================
 * Handles data conflicts when offline changes replay to remote.
 *
 * Philosophy:
 * - No silent data loss
 * - Clinical safety over convenience
 * - Full auditability of merge decisions
 * - Clinician arbitration for critical conflicts
 *
 * Conflict types:
 * 1. Vital sign divergence (values changed during offline)
 * 2. Medication changes (added/removed while offline)
 * 3. Allergy additions (critical - never lose)
 * 4. Problem list modifications
 * 5. Alert acknowledgements
 *
 * Resolution strategies:
 * - Last-write-wins for non-critical fields
 * - Remote-wins for consensus data (allergies)
 * - Manual review for clinical conflicts
 * - Array merge for append-only fields
 */
@Injectable()
export class OfflineConflictResolverService {
  private readonly logger = new Logger(OfflineConflictResolverService.name);

  // Merge policies per field
  private readonly fieldPolicies: Record<string, MergePolicy> = {
    // Vital signs: remote is authoritative (latest reading)
    latestVitals: 'REMOTE_WINS',
    tensionArterielle: 'REMOTE_WINS',
    spo2: 'REMOTE_WINS',
    temperature: 'REMOTE_WINS',
    pulse: 'REMOTE_WINS',

    // Allergies: NEVER discard (append-only)
    allergies: 'MERGE_ARRAYS',

    // Medications: REQUIRES_REVIEW on conflicts
    medications: 'REQUIRES_REVIEW',

    // Problems: REQUIRES_REVIEW on conflicts
    problemList: 'REQUIRES_REVIEW',

    // Alerts: remote is authoritative
    alerts: 'REMOTE_WINS',

    // Acknowledgements: LAST_WRITE_WINS
    acknowledgedAlerts: 'LAST_WRITE_WINS',
  };

  /**
   * Detect conflicts between local and remote versions
   */
  detectConflicts(
    localContext: any,
    remoteContext: any,
  ): ConflictingChange[] {
    const conflicts: ConflictingChange[] = [];

    // Compare all fields
    const allFields = new Set([
      ...Object.keys(localContext),
      ...Object.keys(remoteContext),
    ]);

    for (const field of allFields) {
      const localValue = localContext[field];
      const remoteValue = remoteContext[field];

      // Skip if values are identical
      if (JSON.stringify(localValue) === JSON.stringify(remoteValue)) {
        continue;
      }

      // Field diverged
      conflicts.push({
        field,
        localValue,
        remoteValue,
        localTimestamp: localContext.updatedAt || new Date(),
        remoteTimestamp: remoteContext.updatedAt || new Date(),
        source: localContext.updatedAt > remoteContext.updatedAt
          ? 'LOCAL'
          : 'REMOTE',
      });
    }

    return conflicts;
  }

  /**
   * Resolve conflicts according to merge policies
   */
  resolveConflicts(
    conflicts: ConflictingChange[],
  ): MergeResolution[] {
    const resolutions: MergeResolution[] = [];

    for (const conflict of conflicts) {
      const policy = this.fieldPolicies[conflict.field] || 'REQUIRES_REVIEW';
      let resolution: MergeResolution | null = null;

      switch (policy) {
        case 'LAST_WRITE_WINS':
          resolution = {
            field: conflict.field,
            selectedValue:
              conflict.localTimestamp > conflict.remoteTimestamp
                ? conflict.localValue
                : conflict.remoteValue,
            selectedSource:
              conflict.localTimestamp > conflict.remoteTimestamp
                ? 'LOCAL'
                : 'REMOTE',
            reason: 'Last-write-wins policy for non-critical field',
            requiresClinicianReview: false,
          };
          break;

        case 'REMOTE_WINS':
          resolution = {
            field: conflict.field,
            selectedValue: conflict.remoteValue,
            selectedSource: 'REMOTE',
            reason: 'Remote authoritative for vital signs',
            requiresClinicianReview: false,
          };
          break;

        case 'LOCAL_WINS':
          resolution = {
            field: conflict.field,
            selectedValue: conflict.localValue,
            selectedSource: 'LOCAL',
            reason: 'Local changes preserved',
            requiresClinicianReview: false,
          };
          break;

        case 'MERGE_ARRAYS':
          // For allergies: merge arrays, remove duplicates
          const merged = Array.from(
            new Set([
              ...(Array.isArray(conflict.localValue)
                ? conflict.localValue
                : []),
              ...(Array.isArray(conflict.remoteValue)
                ? conflict.remoteValue
                : []),
            ]),
          );

          resolution = {
            field: conflict.field,
            selectedValue: merged,
            selectedSource: 'MERGED',
            reason: 'Array merge for append-only field (no data loss)',
            requiresClinicianReview: false,
          };
          break;

        case 'REQUIRES_REVIEW':
        default:
          resolution = {
            field: conflict.field,
            selectedValue: conflict.remoteValue, // Default to remote
            selectedSource: 'REMOTE',
            reason: 'Clinical field requires manual review',
            requiresClinicianReview: true,
          };
          break;
      }

      if (resolution) {
        resolutions.push(resolution);
      }
    }

    return resolutions;
  }

  /**
   * Apply merge resolution to context
   */
  applyResolution(
    context: any,
    resolutions: MergeResolution[],
  ): any {
    const merged = { ...context };

    for (const resolution of resolutions) {
      if (resolution.requiresClinicianReview) {
        this.logger.warn(
          `[CONFLICT] Clinical review required: field=${resolution.field}, ` +
            `local=${resolution.selectedValue}`,
        );
      } else {
        this.logger.debug(
          `[CONFLICT] Resolved: field=${resolution.field}, ` +
            `source=${resolution.selectedSource}, ` +
            `reason=${resolution.reason}`,
        );
      }

      merged[resolution.field] = resolution.selectedValue;
    }

    return merged;
  }

  /**
   * Generate human-readable conflict summary for clinician
   */
  generateConflictSummary(conflicts: ConflictingChange[]): string {
    if (conflicts.length === 0) {
      return 'Aucun conflit détecté.';
    }

    let summary = `${conflicts.length} conflit(s) détecté(s) lors de la synchronisation:\n\n`;

    for (const conflict of conflicts) {
      const isRecent =
        conflict.source === 'LOCAL'
          ? 'modification locale'
          : 'modification serveur';
      summary += `• ${conflict.field}: ${isRecent}\n`;
      summary += `  Valeur locale: ${JSON.stringify(conflict.localValue)}\n`;
      summary += `  Valeur serveur: ${JSON.stringify(conflict.remoteValue)}\n\n`;
    }

    summary +=
      'Les conflits critiques sont marqués pour révision clinicienne.\n';

    return summary;
  }
}
