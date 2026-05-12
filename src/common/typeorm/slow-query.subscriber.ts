/**
 * 📁 src/common/typeorm/slow-query.subscriber.ts
 *
 * ✅ PHASE 6 — TypeORM slow-query subscriber
 *
 * Détecte les requêtes SQL dont l'exécution dépasse SLOW_QUERY_THRESHOLD_MS (défaut: 500 ms)
 * et les logue avec le SQL, les paramètres et la durée.
 *
 * SÉCURITÉ : les paramètres sont tronqués pour éviter de logger des PHI en clair.
 */

import { Injectable, Logger } from '@nestjs/common';
import {
  DataSource,
  EntitySubscriberInterface,
  EventSubscriber,
} from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';

type QueryLikeEvent = {
  query?: string;
  parameters?: unknown[];
  __slowQueryStart?: number;
};

const SLOW_QUERY_THRESHOLD_MS = parseInt(
  process.env.SLOW_QUERY_THRESHOLD_MS ?? '500',
  10,
);

@Injectable()
@EventSubscriber()
export class SlowQuerySubscriber {
  private readonly logger = new Logger('SlowQuerySubscriber');

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    // Auto-register this subscriber with the TypeORM DataSource
    this.dataSource.subscribers.push(
      this as unknown as EntitySubscriberInterface<unknown>,
    );
  }

  /**
   * TypeORM v0.3+ calls afterQuery() with a QueryEvent that includes the
   * execution time (when queryRunner is passed through).
   * We use a timing wrapper on afterQuery for compatibility.
   */
  beforeQuery(event: QueryLikeEvent): void {
    event.__slowQueryStart = Date.now();
  }

  afterQuery(event: QueryLikeEvent): void {
    const start = event.__slowQueryStart;
    if (!start) return;

    const duration = Date.now() - start;
    if (duration >= SLOW_QUERY_THRESHOLD_MS) {
      // Sanitize parameters — replace values with type tags to avoid PHI leakage in logs
      const safeParams = this.sanitizeParams(event.parameters);

      this.logger.warn(
        `🐢 SLOW QUERY (${duration}ms) — threshold: ${SLOW_QUERY_THRESHOLD_MS}ms\n` +
          `SQL: ${event.query?.slice(0, 600) ?? 'N/A'}\n` +
          `Params (sanitized): ${JSON.stringify(safeParams)}`,
      );
    }
  }

  private sanitizeParams(params: any[] | undefined): string[] {
    if (!Array.isArray(params)) return [];
    return params.map((p) => {
      if (p === null || p === undefined) return '<null>';
      if (typeof p === 'string') return `<string:${p.length}>`;
      if (typeof p === 'number') return `<number>`;
      if (p instanceof Date) return `<date>`;
      return `<${typeof p}>`;
    });
  }
}
