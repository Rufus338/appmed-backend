// 📁 src/schedule/index.ts
// Export principal du module Schedule (UN SEUL SYSTÈME)

export * from './schedule.module';
// Nouveau service unifié (ancien ScheduleService supprimé en Phase 4)
export * from './periodic/services/periodic-schedule.service';
export * from './controllers/schedule.controller';
export * from './entities';
export * from './dto';

