// 📁 src/schedule/periodic/entities/index.ts
// Export des entités du module periodic

export * from './periodic-schedule.entity';
export * from './periodic-daily-assignment.entity';
// ⚠️ ANCIENNES ENTITÉS (à supprimer après migration)
// export * from './periodic-staff-assignment.entity';
// export * from './periodic-bloc-staff-assignment.entity';
// ✅ NOUVELLES ENTITÉS (système créneaux/blocs)
export * from './schedule-slot.entity';
export * from './slot-staff-assignment.entity';
export * from './bloc-assignment.entity';
export * from './bloc-staff-assignment.entity';
export * from './rotation-pattern.entity';

