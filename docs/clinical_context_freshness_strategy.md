# Clinical Context Freshness & Data Quality Strategy

**Wave 2A - Enterprise Medical Grade**  
**Date**: May 22, 2026

## Overview

The Freshness Layer provides transparent, non-blocking visibility into the age and source of clinical data. It ensures clinicians always know they're working with fresh data—or knowingly working with cache when necessary.

### Core Principle

**"Never hide, never block. Always inform."**

## Freshness Levels

### Level 1: FRESH (< 5 minutes)

- **Status**: Real-time data
- **Source**: Live API or recent cache
- **UI Indicator**: None (implicit trust)
- **Refresh Recommended**: No
- **Clinical Confidence**: High

**Examples**:

- Just-fetched context from primary server
- Cache hit within 5-minute window
- Recent live vital signs

### Level 2: STALE (5 minutes - 24 hours)

- **Status**: Aged but likely accurate
- **Source**: Cache or last known state
- **UI Indicator**: Subtle badge "⟳ (age)"
- **Refresh Recommended**: Optional
- **Clinical Confidence**: Medium

**Examples**:

- Data from 2 hours ago
- Context cached during network outage
- Mobile app with stale cache

### Level 3: CRITICAL_STALE (> 24 hours)

- **Status**: Very aged, potential obsolescence
- **Source**: Emergency offline fallback
- **UI Indicator**: Prominent "⚠️ Synchronisation recommandée"
- **Refresh Recommended**: YES (non-blocking)
- **Clinical Confidence**: Low

**Examples**:

- Mobile app offline for 48 hours
- Sync failed repeatedly
- Last context from yesterday

## Data Model

```typescript
interface FreshnessMetadata {
  // When was data last synced from server?
  lastServerSyncAt: Date | null;

  // When was data written to cache?
  cachedAt: Date | null;

  // How old is data (minutes)?
  ageInMinutes: number;

  // Current freshness status
  freshnessStatus: 'fresh' | 'stale' | 'critical_stale';

  // Where did data come from?
  source: 'live' | 'cache' | 'offline';

  // Is this data stale?
  isStale: boolean;

  // Is this CRITICALLY stale?
  isCriticalStale: boolean;
}
```

## Platform Integration

### Web (React + RTK Query)

```typescript
// Backend returns freshness metadata
{
  context: { ... clinical data ... },
  freshness: {
    lastServerSyncAt: "2026-05-22T14:30:00Z",
    cachedAt: "2026-05-22T14:31:30Z",
    ageInMinutes: 2,
    freshnessStatus: "fresh",
    source: "live",
    isStale: false
  }
}

// React component uses it
function ClinicalContextCard({ context, freshness }) {
  const indicator = getWebIndicator(freshness);

  return (
    <Card>
      {indicator.badge && (
        <Badge color={indicator.color} title={indicator.tooltip}>
          {indicator.badge}
        </Badge>
      )}
      <Content>{context}</Content>
      {freshness.isCriticalStale && (
        <RefreshButton onClick={refetch} />
      )}
    </Card>
  );
}
```

### Mobile (Flutter)

```dart
// Riverpod provider includes freshness
final clinicalContextProvider = FutureProvider.family<
  PatientClinicalContextModel,
  int
>((ref, patientId) async {
  final context = await repository.getContext(patientId);

  // Compute freshness locally
  final freshness = freshnessService.computeFreshness(
    context.lastServerSyncAt,
    context.cachedAt,
    context.source,
  );

  return context.copyWith(
    freshnessMetadata: freshness,
  );
});

// Widget displays appropriately
class ClinicalContextWidget extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final contextAsync = ref.watch(clinicalContextProvider(patientId));

    return contextAsync.when(
      data: (context) {
        final indicator = freshnessService.getMobileIndicator(
          context.freshnessMetadata,
        );

        return Column(
          children: [
            if (indicator.showIndicator)
              FreshnessIndicator(
                severity: indicator.severity,
                message: indicator.message,
              ),
            ClinicalContent(context: context),
            if (indicator.shouldShowRefreshButton)
              RefreshButton(onPressed: () => ref.refresh(...)),
          ],
        );
      },
      // ...
    );
  }
}
```

## Cache Invalidation Strategy

### Automatic Invalidation

- Fresh cache invalidated at deadline (5 minutes)
- User notified before invalidation
- Automatic background refresh initiated

### Manual Refresh

- User can force refresh anytime
- Non-blocking (shows spinner, not modal)
- Offline: disabled (show reason)

### Smart Refresh

- Detect when data likely changed
- Proactive refresh on critical events
- Batch refreshes to minimize requests

## Offline Handling

### Mobile Offline Scenario

```
Online (cached):
  ✓ Context Age: 2 minutes
  ✓ Freshness: FRESH
  ✓ Indicator: None

Network drops:
  → Cache used
  ✓ Context Age: 5 minutes
  ✓ Freshness: STALE (offline)
  ⟳ Indicator: Subtle badge

After 24+ hours offline:
  ✓ Context Age: 48 hours
  ✓ Freshness: CRITICAL_STALE
  ⚠️ Indicator: Prominent warning
  🔄 Refresh Button: Available (once online)

Network returns:
  → Background sync initiated
  → Fresh data fetched
  ✓ Freshness: FRESH again
```

## Metrics & Monitoring

### Key Metrics

```
1. Freshness Distribution
   - % fresh (< 5 min)
   - % stale (5m - 24h)
   - % critical_stale (> 24h)

2. Cache Performance
   - Cache hit ratio
   - Average age at hit
   - Invalidation accuracy

3. User Experience
   - % users seeing stale warning
   - Refresh request rate
   - Time to refresh
```

### Grafana Dashboard Queries

```prometheus
# Freshness ratio
sum by (status) (rate(clinical_context_freshness_total[5m]))

# Average age
histogram_quantile(0.95, clinical_context_age_minutes)

# Cache hit ratio
sum(rate(cache_hits_total[5m])) / (sum(rate(cache_hits_total[5m])) + sum(rate(cache_misses_total[5m])))
```

## Configuration

```yaml
clinical_context:
  freshness:
    # Thresholds (minutes)
    fresh_threshold: 5
    stale_threshold: 1440 # 24 hours

    # Offline handling
    offline_warn_threshold: 60 # Warn after 1 hour
    offline_critical_threshold: 1440

    # Cache invalidation
    cache_ttl_minutes: 5
    cache_invalidation_buffer_minutes: 1

    # Notifications
    notify_on_critical_stale: true
    notify_channel: 'in_app'

    # Refresh strategies
    auto_refresh_on_stale: false
    background_refresh_interval_minutes: 10
```

## Testing Strategy

### Unit Tests

```typescript
// Freshness calculation tests
- computeFreshness() with various ages
- Threshold boundary conditions
- Source handling (live/cache/offline)
- UI message generation
- Web vs mobile indicators

// Cache validity tests
- isCacheValid() with exact boundaries
- getCacheInvalidationDeadline()
```

### Integration Tests

```typescript
// Full flow tests
- Fresh data → No indicator
- Stale data → Badge appears
- Critical stale → Warning + button
- Offline transition → Stale state
- Network recovery → Fresh again
```

### E2E Tests (Cypress + Flutter)

```
Web:
✓ Fresh context loads
✓ No indicator shown
✓ Indicator appears at stale point
✓ Refresh button works
✓ Offline scenario handled

Mobile:
✓ Fresh context displays
✓ Stale badge shows
✓ Critical warning visible
✓ Offline mode graceful
✓ Refresh works online
```

## Rollout Strategy

### Phase 1: Backend Only (Week 1)

- Deploy freshness service
- Start computing metadata
- Log metrics
- Run tests

### Phase 2: Web Integration (Week 2)

- Update frontend to use metadata
- Add indicators
- Test with real users (canary)

### Phase 3: Mobile Integration (Week 3)

- Update Flutter app
- Mobile indicator logic
- Offline scenario testing

### Phase 4: Optimization (Week 4)

- Fine-tune thresholds based on metrics
- Implement smart refresh
- Documentation & training

## Troubleshooting

### Issue: Always shows as STALE

**Cause**: Clock skew or incorrect `cachedAt` timestamp
**Solution**: Verify server/client time sync, check database timezone

### Issue: Refresh not working

**Cause**: Cache TTL too aggressive, or network issues
**Solution**: Check network, increase TTL temporarily, check error logs

### Issue: Users complaining about stale warnings

**Cause**: Thresholds too aggressive
**Solution**: Increase fresh_threshold or stale_threshold based on metrics

## Future Enhancements

### Wave 2B

- [ ] Predictive data staleness (estimate when data will be stale)
- [ ] Smart refresh (only refresh critical sections)
- [ ] Multi-source freshness (combine multiple sources)

### Wave 3

- [ ] ML-based optimal refresh timing
- [ ] Federated freshness tracking (across clinics)
- [ ] Real-time data freshness guarantees

---

**Document Version**: 1.0  
**Last Updated**: May 22, 2026  
**Platform Support**: Web (React), Mobile (Flutter)  
**Next Review**: August 22, 2026
