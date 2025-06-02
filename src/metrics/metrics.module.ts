// src/metrics/metrics.module.ts
import { Module } from '@nestjs/common';
import { makeCounterProvider } from '@willsoto/nestjs-prometheus';

@Module({
  providers: [
    makeCounterProvider({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'path', 'status'],
    }),
  ],
  exports: ['http_requests_total'],
})
export class MetricsModule {}

// Dans AppModule imports: MetricsModule
// Et un interceptor/guard pour incrémenter le compteur.

// ---------- 4. Automatisation CI/CD & Tests ----------
