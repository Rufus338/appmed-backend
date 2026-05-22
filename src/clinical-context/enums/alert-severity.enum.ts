/**
 * UNIFIED ALERT SEVERITY LEVELS
 *
 * Standardized across backend, frontend, and mobile.
 * Maps to UI rendering: color, badge, icon, toast priority.
 *
 * Architecture:
 * - Backend stores 5-level severity
 * - Frontend/Mobile render with unified 5-level colors
 * - No information loss in frontend -> backend round-trip
 * - No remapping needed (previously 5->3->5 loss)
 */
export enum ClinicalAlertSeverity {
  /**
   * Informational: Non-urgent clinical note
   * Rendering: Blue badge, info icon, quiet toast
   * Example: "Latest BP reading available"
   */
  INFO = 'INFO',

  /**
   * Low priority: Clinical observation worth noting but not urgent
   * Rendering: Gray badge, note icon, standard toast
   * Example: "Allergy added to patient record"
   */
  LOW = 'LOW',

  /**
   * Warning: Clinical finding requiring attention
   * Rendering: Orange badge, warning icon, prominent toast
   * Example: "Slightly elevated BP (145/92)"
   */
  WARNING = 'WARNING',

  /**
   * Critical: Urgent clinical alert requiring immediate action
   * Rendering: Red badge, alert icon, urgent toast with sound
   * Example: "SPO2 < 90%", "Severe drug interaction detected"
   */
  CRITICAL = 'CRITICAL',

  /**
   * Urgent: Life-threatening emergency requiring immediate intervention
   * Rendering: Dark red badge, emergency icon, emergency toast with sound+vibration
   * Example: "Patient in cardiac arrest", "Anaphylaxis detected"
   */
  URGENT = 'URGENT',
}

/**
 * UI Rendering Configuration per Severity
 */
export const ALERT_SEVERITY_CONFIG: Record<
  ClinicalAlertSeverity,
  {
    color: string;
    backgroundColor: string;
    icon: string;
    toastPriority: 'low' | 'normal' | 'high' | 'urgent';
    soundAlert: boolean;
    vibrateAlert: boolean;
    autoClose: number | false; // milliseconds or false for manual close
  }
> = {
  [ClinicalAlertSeverity.INFO]: {
    color: '#1976d2', // Material blue
    backgroundColor: '#e3f2fd',
    icon: 'info',
    toastPriority: 'low',
    soundAlert: false,
    vibrateAlert: false,
    autoClose: 3000,
  },
  [ClinicalAlertSeverity.LOW]: {
    color: '#757575', // Material gray
    backgroundColor: '#f5f5f5',
    icon: 'note',
    toastPriority: 'normal',
    soundAlert: false,
    vibrateAlert: false,
    autoClose: 4000,
  },
  [ClinicalAlertSeverity.WARNING]: {
    color: '#f57c00', // Material orange
    backgroundColor: '#fff3e0',
    icon: 'warning',
    toastPriority: 'high',
    soundAlert: false,
    vibrateAlert: false,
    autoClose: false, // Require manual close
  },
  [ClinicalAlertSeverity.CRITICAL]: {
    color: '#d32f2f', // Material red
    backgroundColor: '#ffebee',
    icon: 'error',
    toastPriority: 'urgent',
    soundAlert: true,
    vibrateAlert: true,
    autoClose: false, // Require manual close
  },
  [ClinicalAlertSeverity.URGENT]: {
    color: '#b71c1c', // Material dark red
    backgroundColor: '#b71c1c',
    icon: 'emergency',
    toastPriority: 'urgent',
    soundAlert: true,
    vibrateAlert: true,
    autoClose: false, // Require manual close
  },
};

/**
 * Helper function to get display configuration for severity
 */
export function getAlertSeverityConfig(severity: ClinicalAlertSeverity) {
  return ALERT_SEVERITY_CONFIG[severity] || ALERT_SEVERITY_CONFIG[ClinicalAlertSeverity.INFO];
}

/**
 * Helper to determine if alert needs immediate attention
 */
export function isAlertUrgent(severity: ClinicalAlertSeverity): boolean {
  return severity === ClinicalAlertSeverity.CRITICAL || severity === ClinicalAlertSeverity.URGENT;
}

/**
 * Helper to map legacy alert levels (if needed for compatibility)
 */
export function mapLegacyAlertLevel(
  legacyLevel: 'info' | 'warning' | 'error',
): ClinicalAlertSeverity {
  switch (legacyLevel) {
    case 'info':
      return ClinicalAlertSeverity.INFO;
    case 'warning':
      return ClinicalAlertSeverity.WARNING;
    case 'error':
      return ClinicalAlertSeverity.CRITICAL;
    default:
      return ClinicalAlertSeverity.INFO;
  }
}
