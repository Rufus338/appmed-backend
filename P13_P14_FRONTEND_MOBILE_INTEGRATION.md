# NEXT STEPS: Frontend & Mobile Integration (P13-P14)

**Status**: Backend Phase Complete ✅ | Frontend Ready for Integration ⏳ | Mobile Ready for Integration ⏳  
**Timeline**: P13 & P14 can run in parallel (~1-2 days each)

---

## 📋 Task P13: Frontend Integration (React + RTK Query + WebSocket)

### Goal
Wire up React components to use backend-controlled feature flags and real-time cache invalidation.

### Detailed Steps

#### Step 1: Create RTK Query Hooks for Feature Flags

**File**: `src/features/clinicalContext/api/clinicalContextFlagsApi.ts`

```typescript
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { ClinicalContextFeatureFlags } from '../featureFlags/clinicalContextFeatureFlags';

export const clinicalContextFlagsApi = createApi({
  reducerPath: 'clinicalContextFlagsApi',
  baseQuery: fetchBaseQuery({
    baseUrl: import.meta.env.VITE_API_URL || 'http://localhost:3000',
    prepareHeaders: (headers, { getState }: any) => {
      const token = getState().auth.token;
      if (token) {
        headers.set('authorization', `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ['FeatureFlags'],
  endpoints: (builder) => ({
    // Main feature flags endpoint
    getClinicalContextFeatureFlags: builder.query<ClinicalContextFeatureFlags, void>({
      query: () => '/api/feature-flags/clinical-context',
      // Cache for 5 minutes
      keepUnusedDataFor: 5 * 60,
    }),
    
    // Check single flag
    checkFeatureFlag: builder.query<{ featureName: string; enabled: boolean }, string>({
      query: (featureName) => `/api/feature-flags/clinical-context/${featureName}`,
    }),
  }),
});

export const {
  useGetClinicalContextFeatureFlagsQuery,
  useLazyGetClinicalContextFeatureFlagsQuery,
  useCheckFeatureFlagQuery,
} = clinicalContextFlagsApi;
```

#### Step 2: Update App.tsx/Root to Fetch Flags on Mount

```typescript
import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useGetClinicalContextFeatureFlagsQuery } from './features/clinicalContext/api/clinicalContextFlagsApi';
import { setAllFeatureFlags } from './features/clinicalContext/featureFlags/clinicalContextFeatureFlags';

export function App() {
  const dispatch = useDispatch();
  const { data: flags, isLoading, error } = useGetClinicalContextFeatureFlagsQuery();

  useEffect(() => {
    if (flags && !isLoading) {
      // Sync backend flags to Redux on app initialization
      dispatch(setAllFeatureFlags(flags));
    }
  }, [flags, isLoading, dispatch]);

  // Rest of app...
}
```

#### Step 3: Update Clinical Context Components to Use Feature Flags

**File**: `src/features/clinicalContext/components/ClinicalAlertsStrip.tsx`

```typescript
import { useClinicalContextFeatureFlags } from '../featureFlags/useClinicalContextFeatureFlags';

export function ClinicalAlertsStrip({ patientId }: { patientId: string }) {
  const { isEnabled } = useClinicalContextFeatureFlags();

  // Feature guard: if alerts disabled, show nothing
  if (!isEnabled('clinicalAlertsEnabled')) {
    return null;
  }

  // Fetch alerts with cache invalidation
  const { data: alerts, isLoading } = useGetPatientAlertsQuery(patientId);

  return (
    <Box sx={{ p: 2, bgcolor: '#fff3e0' }}>
      {alerts?.map((alert) => (
        <Alert key={alert.id} severity={getSeverityColor(alert.severity)}>
          {alert.message}
        </Alert>
      ))}
    </Box>
  );
}
```

#### Step 4: Wire Up Cache Invalidation

**File**: `src/features/clinicalContext/hooks/useClinicalContextSync.ts`

```typescript
import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { useClinicalContextSocket } from '../websocket/useClinicalContextSocket';
import { clinicalContextApi } from '../api/clinicalContextApi';

export const useClinicalContextSync = (patientId: string) => {
  const dispatch = useDispatch();
  const socket = useClinicalContextSocket();

  useEffect(() => {
    if (!socket) return;

    // Subscribe to patient updates
    socket.emit('subscribe_clinical_context', {
      patientId,
      tenantId: useSelector(selectTenantId),
      userId: useSelector(selectUserId),
    });

    // Listen for invalidation events
    const handleContextUpdate = () => {
      // Invalidate RTK Query caches
      dispatch(clinicalContextApi.util.invalidateTags(['PatientClinicalContext']));
    };

    socket.on('context_updated', handleContextUpdate);

    return () => {
      socket.off('context_updated', handleContextUpdate);
    };
  }, [socket, patientId, dispatch]);
};
```

#### Step 5: Update store.ts to Include New APIs

```typescript
import { configureStore } from '@reduxjs/toolkit';
import { clinicalContextApi } from './features/clinicalContext/api/clinicalContextApi';
import { clinicalContextFlagsApi } from './features/clinicalContext/api/clinicalContextFlagsApi';

export const store = configureStore({
  reducer: {
    // ... existing reducers
    [clinicalContextApi.reducerPath]: clinicalContextApi.reducer,
    [clinicalContextFlagsApi.reducerPath]: clinicalContextFlagsApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
      .concat(clinicalContextApi.middleware)
      .concat(clinicalContextFlagsApi.middleware),
});
```

### Testing Checklist

- [ ] `npm run build` succeeds
- [ ] Tests pass: `npm run test`
- [ ] Feature flag fetched from backend on app load
- [ ] Feature flag Redux state updates when backend flag changes
- [ ] WebSocket connects successfully
- [ ] Cache invalidation triggers when `context_updated` event received
- [ ] Alert severity renders with correct colors (5-level)
- [ ] Error boundary catches errors gracefully

### Estimated Time: 1-2 days

---

## 📱 Task P14: Mobile Integration (Flutter + Riverpod + Hive)

### Goal
Integrate Flutter mobile with backend feature flags, WebSocket cache invalidation, and unified alert severity.

### Detailed Steps

#### Step 1: Create Riverpod Providers for Feature Flags

**File**: `lib/features/clinical_context/providers/feature_flags_provider.dart`

```dart
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mediqora_mobile/models/clinical_context.dart';
import 'package:mediqora_mobile/services/clinical_context_service.dart';

/// Provider for clinical context feature flags fetched from backend
final clinicalFeatureFlagsProvider = 
    FutureProvider<ClinicalContextFeatureFlags>((ref) async {
  final service = ref.watch(clinicalContextServiceProvider);
  return service.getFeatureFlags();
});

/// Cached feature flags (5-minute TTL)
final cachedFeatureFlagsProvider = 
    FutureProvider<ClinicalContextFeatureFlags>((ref) async {
  try {
    // Try to fetch fresh flags from backend
    return await ref.watch(clinicalFeatureFlagsProvider.future);
  } catch (e) {
    // If network error, fall back to Hive cache
    final hiveService = ref.watch(hiveServiceProvider);
    final cached = await hiveService.getFeatureFlags();
    if (cached != null) {
      return cached;
    }
    // If no cache, use safe defaults (all disabled)
    rethrow;
  }
});

/// Check if specific feature is enabled
final isFeatureEnabledProvider = 
    Provider.family<bool, String>((ref, featureName) {
  final flagsAsync = ref.watch(cachedFeatureFlagsProvider);
  
  return flagsAsync.when(
    data: (flags) {
      switch (featureName) {
        case 'clinicalContextEnabled':
          return flags.clinicalContextEnabled;
        case 'clinicalAlertsEnabled':
          return flags.clinicalAlertsEnabled;
        case 'clinicalFreshnessEnabled':
          return flags.clinicalFreshnessEnabled;
        // ... handle all 10 flags
        default:
          return false;
      }
    },
    loading: () => false,  // Default to disabled while loading
    error: (_, __) => false,  // Default to disabled on error
  );
});

/// WebSocket connection for cache invalidation
final clinicalContextWebSocketProvider = 
    StateNotifierProvider<ClinicalContextWebSocketNotifier, 
        AsyncValue<ClinicalContextWebSocket>>((ref) {
  return ClinicalContextWebSocketNotifier(ref);
});

class ClinicalContextWebSocketNotifier extends StateNotifier<
    AsyncValue<ClinicalContextWebSocket>> {
  final Ref ref;

  ClinicalContextWebSocketNotifier(this.ref)
      : super(const AsyncValue.loading()) {
    _init();
  }

  Future<void> _init() async {
    try {
      final auth = ref.read(authProvider);
      final socket = ClinicalContextWebSocket(
        token: auth.token,
        userId: auth.user.id,
        tenantId: auth.tenant.id,
      );
      
      await socket.connect();
      
      // Listen for feature flag changes
      socket.on('feature_flag_changed', (event) {
        // Invalidate flags cache on backend change
        ref.refresh(cachedFeatureFlagsProvider);
      });
      
      // Listen for context updates
      socket.on('context_updated', (event) {
        // Invalidate clinical context cache
        ref.refresh(patientClinicalContextProvider);
      });

      state = AsyncValue.data(socket);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  void dispose() {
    state.whenData((socket) {
      socket.disconnect();
    });
  }
}
```

#### Step 2: Create Feature Flag Models

**File**: `lib/models/clinical_context.dart`

```dart
class ClinicalContextFeatureFlags {
  final bool clinicalContextEnabled;
  final bool clinicalAlertsEnabled;
  final bool clinicalRecentVitalsEnabled;
  final bool clinicalProblemListEnabled;
  final bool clinicalFreshnessEnabled;
  final bool clinicalDiffEnabled;
  final bool clinicalShadowWritesEnabled;
  final bool clinicalAuditEnabled;
  final bool clinicalRbacEnabled;
  final bool breakGlassAccessEnabled;

  ClinicalContextFeatureFlags({
    required this.clinicalContextEnabled,
    required this.clinicalAlertsEnabled,
    required this.clinicalRecentVitalsEnabled,
    required this.clinicalProblemListEnabled,
    required this.clinicalFreshnessEnabled,
    required this.clinicalDiffEnabled,
    required this.clinicalShadowWritesEnabled,
    required this.clinicalAuditEnabled,
    required this.clinicalRbacEnabled,
    required this.breakGlassAccessEnabled,
  });

  factory ClinicalContextFeatureFlags.fromJson(Map<String, dynamic> json) {
    return ClinicalContextFeatureFlags(
      clinicalContextEnabled: json['clinicalContextEnabled'] as bool? ?? false,
      clinicalAlertsEnabled: json['clinicalAlertsEnabled'] as bool? ?? false,
      clinicalRecentVitalsEnabled: json['clinicalRecentVitalsEnabled'] as bool? ?? false,
      clinicalProblemListEnabled: json['clinicalProblemListEnabled'] as bool? ?? false,
      clinicalFreshnessEnabled: json['clinicalFreshnessEnabled'] as bool? ?? false,
      clinicalDiffEnabled: json['clinicalDiffEnabled'] as bool? ?? false,
      clinicalShadowWritesEnabled: json['clinicalShadowWritesEnabled'] as bool? ?? false,
      clinicalAuditEnabled: json['clinicalAuditEnabled'] as bool? ?? false,
      clinicalRbacEnabled: json['clinicalRbacEnabled'] as bool? ?? false,
      breakGlassAccessEnabled: json['breakGlassAccessEnabled'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() => {
    'clinicalContextEnabled': clinicalContextEnabled,
    'clinicalAlertsEnabled': clinicalAlertsEnabled,
    'clinicalRecentVitalsEnabled': clinicalRecentVitalsEnabled,
    'clinicalProblemListEnabled': clinicalProblemListEnabled,
    'clinicalFreshnessEnabled': clinicalFreshnessEnabled,
    'clinicalDiffEnabled': clinicalDiffEnabled,
    'clinicalShadowWritesEnabled': clinicalShadowWritesEnabled,
    'clinicalAuditEnabled': clinicalAuditEnabled,
    'clinicalRbacEnabled': clinicalRbacEnabled,
    'breakGlassAccessEnabled': breakGlassAccessEnabled,
  };

  /// Safe defaults (all disabled for phased rollout)
  static ClinicalContextFeatureFlags empty() => ClinicalContextFeatureFlags(
    clinicalContextEnabled: false,
    clinicalAlertsEnabled: false,
    clinicalRecentVitalsEnabled: false,
    clinicalProblemListEnabled: false,
    clinicalFreshnessEnabled: false,
    clinicalDiffEnabled: false,
    clinicalShadowWritesEnabled: false,
    clinicalAuditEnabled: false,
    clinicalRbacEnabled: false,
    breakGlassAccessEnabled: false,
  );
}

/// Unified alert severity (5-level, preserves all information)
enum ClinicalAlertSeverity {
  info('INFO'),
  low('LOW'),
  warning('WARNING'),
  critical('CRITICAL'),
  urgent('URGENT');

  final String value;
  const ClinicalAlertSeverity(this.value);

  factory ClinicalAlertSeverity.fromString(String value) {
    return values.firstWhere(
      (e) => e.value == value,
      orElse: () => ClinicalAlertSeverity.info,
    );
  }
}

class AlertSeverityConfig {
  final Color color;
  final IconData icon;
  final bool soundAlert;
  final bool vibrateAlert;
  final Duration? autoCloseDuration;

  const AlertSeverityConfig({
    required this.color,
    required this.icon,
    required this.soundAlert,
    required this.vibrateAlert,
    this.autoCloseDuration,
  });

  static Map<ClinicalAlertSeverity, AlertSeverityConfig> configMap = {
    ClinicalAlertSeverity.info: AlertSeverityConfig(
      color: Color(0xFF1976d2),
      icon: Icons.info,
      soundAlert: false,
      vibrateAlert: false,
      autoCloseDuration: Duration(seconds: 3),
    ),
    ClinicalAlertSeverity.low: AlertSeverityConfig(
      color: Color(0xFF757575),
      icon: Icons.note,
      soundAlert: false,
      vibrateAlert: false,
      autoCloseDuration: Duration(seconds: 4),
    ),
    ClinicalAlertSeverity.warning: AlertSeverityConfig(
      color: Color(0xFFf57c00),
      icon: Icons.warning,
      soundAlert: false,
      vibrateAlert: false,
      autoCloseDuration: null,  // Manual close required
    ),
    ClinicalAlertSeverity.critical: AlertSeverityConfig(
      color: Color(0xFFd32f2f),
      icon: Icons.error,
      soundAlert: true,
      vibrateAlert: true,
      autoCloseDuration: null,  // Manual close required
    ),
    ClinicalAlertSeverity.urgent: AlertSeverityConfig(
      color: Color(0xFFb71c1c),
      icon: Icons.emergency,
      soundAlert: true,
      vibrateAlert: true,
      autoCloseDuration: null,  // Manual close required
    ),
  };

  static AlertSeverityConfig forSeverity(ClinicalAlertSeverity severity) {
    return configMap[severity] ?? configMap[ClinicalAlertSeverity.info]!;
  }
}
```

#### Step 3: Create Hive Cache Adapter

**File**: `lib/services/hive_cache_service.dart`

```dart
import 'package:hive/hive.dart';
import 'package:mediqora_mobile/models/clinical_context.dart';

class HiveCacheService {
  static const String featureFlagsBox = 'feature_flags';
  static const String clinicalContextBox = 'clinical_context';

  Future<void> cacheFeatureFlags(ClinicalContextFeatureFlags flags) async {
    final box = await Hive.openBox(featureFlagsBox);
    await box.put('flags', flags.toJson());
    await box.put('timestamp', DateTime.now().millisecondsSinceEpoch);
  }

  Future<ClinicalContextFeatureFlags?> getFeatureFlags() async {
    try {
      final box = await Hive.openBox(featureFlagsBox);
      final data = box.get('flags') as Map?;
      if (data == null) return null;
      
      // Check if cache is still valid (5-minute TTL)
      final timestamp = box.get('timestamp') as int?;
      if (timestamp != null) {
        final age = DateTime.now().millisecondsSinceEpoch - timestamp;
        if (age > 5 * 60 * 1000) {
          // Cache expired
          return null;
        }
      }
      
      return ClinicalContextFeatureFlags.fromJson(Map<String, dynamic>.from(data));
    } catch (e) {
      return null;
    }
  }

  Future<void> invalidateClinicalContext(String patientId) async {
    try {
      final box = await Hive.openBox(clinicalContextBox);
      await box.delete('patient_$patientId');
    } catch (e) {
      // Silently fail on cache clear
    }
  }
}
```

#### Step 4: Update Clinical Alert Widget

**File**: `lib/features/clinical_context/widgets/clinical_alert_widget.dart`

```dart
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mediqora_mobile/models/clinical_context.dart';

class ClinicalAlertWidget extends ConsumerWidget {
  final ClinicalAlert alert;

  const ClinicalAlertWidget({required this.alert});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final severity = ClinicalAlertSeverity.fromString(alert.severity);
    final config = AlertSeverityConfig.forSeverity(severity);

    // Trigger audio/vibration alerts if needed
    if (config.soundAlert) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _playAlertSound();
      });
    }
    if (config.vibrateAlert) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _vibratePhone();
      });
    }

    return Container(
      decoration: BoxDecoration(
        border: Border.all(color: config.color, width: 2),
        borderRadius: BorderRadius.circular(8),
        color: config.color.withOpacity(0.1),
      ),
      padding: EdgeInsets.all(12),
      margin: EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Icon(config.icon, color: config.color, size: 24),
          SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  alert.title,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: config.color,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                SizedBox(height: 4),
                Text(
                  alert.message,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
          if (alert.dismissible)
            IconButton(
              icon: Icon(Icons.close),
              onPressed: () => _dismissAlert(),
            ),
        ],
      ),
    );
  }

  void _playAlertSound() {
    // Implementation: play beep or alarm sound
  }

  void _vibratePhone() {
    // Implementation: vibrate device with pulse pattern
  }

  void _dismissAlert() {
    // Implementation: dismiss alert in backend
  }
}
```

### Testing Checklist

- [ ] `flutter pub get` succeeds
- [ ] `flutter analyze` shows no errors
- [ ] Feature flags fetched from backend on app boot
- [ ] Hive cache persists flags offline
- [ ] WebSocket connects and stays connected
- [ ] `context_updated` events trigger cache refresh
- [ ] Alert severity renders with correct colors (5-level)
- [ ] Sound/vibration alerts work for CRITICAL/URGENT
- [ ] No app crashes with WebSocket disconnect

### Estimated Time: 1-2 days

---

## 🎯 Parallel Execution Strategy

**P13 and P14 can run simultaneously:**

```
Day 1 (Today):
  ✅ Backend: All corrections P1-P12 complete
  
Day 2:
  Frontend P13 →  [ React hooks integration     ]
  Mobile   P14 →  [ Riverpod provider setup     ]
  
Day 3:
  Frontend P13 →  [ Component wiring complete  ] ✅
  Mobile   P14 →  [ Widget rendering complete  ] ✅
  
Day 4:
  Staging deployment + testing all 3 layers
  
Day 5:
  Phase 1 production canary (5% traffic)
```

---

## 📊 Success Criteria (P13 + P14)

- [ ] All feature flags flow from backend → frontend/mobile
- [ ] Cache invalidation latency < 100ms
- [ ] WebSocket connection reliability > 99%
- [ ] Zero UI crashes due to feature flags
- [ ] Alert severity preserved (5-level end-to-end)
- [ ] Offline mode works with Hive cache
- [ ] Error handling graceful (no unhandled exceptions)
- [ ] E2E test suite passes

---

## 🚀 Ready for Deployment

Once P13 and P14 complete:
1. ✅ Backend: Production-ready, deployed
2. ✅ Frontend: Ready for staging
3. ✅ Mobile: Ready for staging
4. → Full staging validation (1 day)
5. → Phase 1 production canary (5% traffic, 24h monitoring)
6. → Phase 2-4 progressive rollout

**Total Timeline**: 5-7 days to full production

---

*For questions or issues, reference: WAVE_2A_FINALIZED_INTEGRATION.md*
