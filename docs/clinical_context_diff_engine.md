# Clinical Context Diff Engine & Change Detection

**Wave 2A - Enterprise Medical Grade**  
**Date**: May 22, 2026

## Overview

The Diff Engine detects clinically meaningful changes between versions of a patient's clinical context. It provides structured intelligence about what changed, why it matters, and whether the UI should refresh.

### Core Principle

**"Detect what matters, alert what's critical."**

## Change Types

### 1. VITAL_SIGN_CHANGE

Significant changes in vital signs

```
Triggers:
- BP systolic change > 10 mmHg
- BP diastolic change > 5 mmHg
- SPO2 change > 5%
- Temperature change > 1°C
- Heart rate change > 15 bpm
- Respiratory rate change > 3 breaths/min

Severity Levels:
- info: Minor change (e.g., +3 bpm)
- warning: Moderate change (e.g., -8 mmHg systolic)
- critical: Severe change (e.g., -25 mmHg systolic, SPO2 < 92%)

Example:
{
  type: "VITAL_SIGN_CHANGE",
  severity: "critical",
  description: "Chute importante de tension: 150/95 → 90/55 (-60/-40)",
  affectedField: "tensionArterielle",
  previousValue: "150/95",
  currentValue: "90/55",
  change: "-60/-40 mmHg",
  clinicalNote: "Hypotension potential shock - IMMEDIATE REVIEW"
}
```

### 2. ALLERGY_ADDED

New allergy documentation

```
Triggers:
- Any new allergy in list

Severity Levels:
- info: Non-severe (acetaminophen intolerance)
- warning: Moderate (iodine contrast allergy)
- critical: Severe (anaphylaxis risk - penicillin, latex, etc.)

Example:
{
  type: "ALLERGY_ADDED",
  severity: "critical",
  description: "Nouvelle allergie: Pénicilline (risque d'anaphylaxie)",
  affectedField: "allergies",
  currentValue: "Pénicilline",
  clinicalNote: "Critical allergy - verify medication contraindications"
}
```

### 3. PROBLEM_ADDED

New problem/diagnosis entered

```
Triggers:
- New problem in problemList

Severity:
- Based on problem criticality (HIGH/MODERATE/LOW)

Example:
{
  type: "PROBLEM_ADDED",
  severity: "high",
  description: "Nouveau diagnostic: Diabète Type 2",
  affectedField: "problemList",
  currentValue: "Diabète Type 2",
  clinicalNote: "Review medication interactions"
}
```

### 4. PROBLEM_RESOLVED

Problem marked as resolved

```
Example:
{
  type: "PROBLEM_RESOLVED",
  severity: "info",
  description: "Problème résolu: Infection urinaire",
  affectedField: "problemList",
  previousValue: "Infection urinaire",
  clinicalNote: "Verify follow-up labs completed"
}
```

### 5. ALERT_ESCALATED

New or escalated clinical alert

```
Example:
{
  type: "ALERT_ESCALATED",
  severity: "critical",
  description: "Nouvel alerte: Interaction médicamenteuse (Warfarine + AINS)",
  affectedField: "alerts",
  currentValue: "Drug Interaction",
  clinicalNote: "Immediate medication review required"
}
```

### 6. CRITICAL_VALUE_CHANGE

Lab result outside critical range

```
Example:
{
  type: "CRITICAL_VALUE_CHANGE",
  severity: "critical",
  description: "Résultat critique: Potassium = 6.8 mEq/L (normal: 3.5-5.0)",
  affectedField: "labResults.potassium",
  previousValue: "5.2",
  currentValue: "6.8",
  clinicalNote: "Hyperkalemia - potential cardiac risk"
}
```

## Diff Service API

```typescript
// Compute all changes between versions
computeDelta(
  current: PatientClinicalContextDto,
  previous: PatientClinicalContextDto | null
): DeltaEntry[]

// Generate user-facing summary
generateChangesSummary(deltas: DeltaEntry[]): string

// Determine if UI should refresh
requiresUIRefresh(deltas: DeltaEntry[]): boolean

// Extract severity-based groups
getByServerity(deltas: DeltaEntry[]): {
  critical: DeltaEntry[],
  warning: DeltaEntry[],
  info: DeltaEntry[]
}
```

## Delta Entry Structure

```typescript
interface DeltaEntry {
  type: ChangeType; // VITAL_SIGN_CHANGE, ALLERGY_ADDED, etc.
  severity: 'info' | 'warning' | 'critical';
  description: string; // User-facing (French)
  affectedField: string; // For logging/analytics
  previousValue?: any;
  currentValue?: any;
  change?: string; // Computed delta (e.g., "-25 mmHg")
  clinicalNote?: string; // For clinician quick reference
  timestamp: Date;
}
```

## Change Detection Examples

### Example 1: Blood Pressure Drop

```typescript
const current = {
  latestVitals: {
    vitals: {
      tensionArterielle: { systolique: 95, diastolique: 60 },
    },
  },
};

const previous = {
  latestVitals: {
    vitals: {
      tensionArterielle: { systolique: 150, diastolique: 95 },
    },
  },
};

const deltas = diffService.computeDelta(current, previous);
// Returns:
// {
//   type: "VITAL_SIGN_CHANGE",
//   severity: "critical",
//   description: "Chute critique de tension: 150/95 → 95/60 (-55/-35 mmHg)",
//   affectedField: "tensionArterielle",
//   previousValue: "150/95",
//   currentValue: "95/60",
//   change: "-55/-35 mmHg",
//   clinicalNote: "Hypotension - potential shock state"
// }

if (deltas.some((d) => d.severity === 'critical')) {
  // Trigger immediate UI refresh
  // Show non-dismissible alert
  // Log to audit trail
}
```

### Example 2: Multiple Allergies

```typescript
const current = {
  allergies: ['Pénicilline', 'Latex', 'Contraste iodé'],
};

const previous = {
  allergies: ['Pénicilline'],
};

const deltas = diffService.computeDelta(current, previous);
// Returns 2 entries:
// 1. ALLERGY_ADDED: Latex (severity: critical)
// 2. ALLERGY_ADDED: Contraste iodé (severity: critical)

const summary = diffService.generateChangesSummary(deltas);
// "🔴 Nouvelles allergies détectées:
//  • Latex (anaphylaxie)
//  • Contraste iodé (réaction grave)"
```

### Example 3: Drug Interaction Alert

```typescript
const current = {
  alerts: [
    { code: 'HIGH_BP', label: 'Tension Élevée' },
    { code: 'DRUG_INTERACTION', label: 'Warfarine + AINS' },
  ],
};

const previous = {
  alerts: [{ code: 'HIGH_BP', label: 'Tension Élevée' }],
};

const deltas = diffService.computeDelta(current, previous);
// Returns 1 entry:
// {
//   type: "ALERT_ESCALATED",
//   severity: "critical",
//   description: "Interaction médicamenteuse: Warfarine + AINS",
//   clinicalNote: "Review medication immediately"
// }

// This triggers:
// 1. requiresUIRefresh() returns TRUE
// 2. UI shows non-dismissible modal
// 3. Audit logged as critical event
```

## UI Integration

### Web (React)

```typescript
// Subscription to clinical context changes
const { context, deltas } = useClinicalContext(patientId);

// Render based on delta severity
function ClinicalUpdatesAlert() {
  if (!deltas || deltas.length === 0) {
    return null;  // No changes
  }

  const critical = deltas.filter(d => d.severity === 'critical');
  const warnings = deltas.filter(d => d.severity === 'warning');

  return (
    <>
      {critical.length > 0 && (
        <Alert severity="error" onClose={null}>
          <AlertTitle>🔴 Changements Critiques Détectés</AlertTitle>
          {critical.map(d => (
            <div key={d.timestamp}>{d.description}</div>
          ))}
          <Button onClick={refetchContext}>Actualiser</Button>
        </Alert>
      )}

      {warnings.length > 0 && (
        <Alert severity="warning">
          <AlertTitle>⚠️ Changements Importants</AlertTitle>
          {warnings.map(d => (
            <div key={d.timestamp}>{d.description}</div>
          ))}
        </Alert>
      )}
    </>
  );
}
```

### Mobile (Flutter)

```dart
class ClinicalDeltaWidget extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final deltas = ref.watch(clinicalDeltasProvider(patientId));

    return deltas.when(
      data: (deltaList) {
        if (deltaList.isEmpty) {
          return SizedBox.shrink();
        }

        final critical = deltaList.where((d) => d.severity == 'critical').toList();
        final warnings = deltaList.where((d) => d.severity == 'warning').toList();

        return Column(
          children: [
            if (critical.isNotEmpty) ...[
              AlertDialog(
                title: Text('🔴 Changements Critiques'),
                content: Column(
                  children: critical
                      .map((d) => Text(d.description))
                      .toList(),
                ),
                actions: [
                  ElevatedButton(
                    onPressed: () => ref.refresh(...),
                    child: Text('Actualiser'),
                  ),
                ],
              ),
            ],
            if (warnings.isNotEmpty) ...[
              Card(
                color: Colors.orange[100],
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Column(
                    children: warnings
                        .map((d) => Text(d.description))
                        .toList(),
                  ),
                ),
              ),
            ],
          ],
        );
      },
    );
  }
}
```

## Monitoring & Metrics

### Tracked Metrics

```prometheus
# Changes detected per context
histogram_quantile(0.95, clinical_context_deltas_per_context)

# Critical change rate
rate(clinical_context_critical_changes_total[5m])

# Change types distribution
sum by (change_type) (rate(clinical_context_changes_total[5m]))

# Time to detection
histogram_quantile(0.95, clinical_context_detection_latency_ms)
```

### Alert Thresholds

```yaml
alerts:
  high_critical_change_rate:
    condition: rate(critical_changes[5m]) > 0.1
    severity: warning
    message: 'Elevated rate of critical changes detected'

  detection_latency_high:
    condition: histogram_quantile(0.95, detection_latency_ms) > 500
    severity: warning
    message: 'Change detection latency high'
```

## Version Divergence Detection

### What is Divergence?

```
Normal sequence:
v1 → v2 → v3 → v4

Divergence detected:
v1 → v2 → v4 (jumped v3!)
or
v1 → v2 → v1 (went backwards!)
```

### Detection Logic

```typescript
detectDivergence(current: PatientClinicalContextDto, previous: PatientClinicalContextDto): boolean {
  // Check version continuity
  if (current.contextVersion < previous.contextVersion) {
    return true; // Version went backwards!
  }

  // Check for large jumps
  if (current.contextVersion.major > previous.contextVersion.major + 1) {
    return true; // Major version jumped
  }

  // Check for source changes (should not happen in normal flow)
  if (current.dataSource !== previous.dataSource) {
    // Live → offline is OK
    // Cache → live is OK
    // But offline → live without transition is suspicious
    return true;
  }

  return false;
}
```

## Testing

### Unit Tests

```typescript
✓ computeDelta with first-time access
✓ Detect BP drop (>10 systolic)
✓ Detect new allergies
✓ Detect problem resolutions
✓ Detect drug interactions
✓ Multiple simultaneous changes
✓ Severity calculation
✓ Version divergence detection
✓ requiresUIRefresh with critical changes
✓ generateChangesSummary formatting
```

### Integration Tests

```
✓ Full flow: Context fetch → Delta detection → UI update
✓ Stale detection vs Delta detection (both triggered)
✓ Mobile offline scenario with delta
✓ Web critical alert non-dismissible
```

## Performance Targets

- Delta computation: < 50ms
- Summary generation: < 10ms
- Total diff processing: < 100ms

---

**Document Version**: 1.0  
**Last Updated**: May 22, 2026  
**Next Review**: August 22, 2026
