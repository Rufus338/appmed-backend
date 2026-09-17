import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

/** Type de dimension d'un rollup. */
export enum AnalyticsRollupDimensionType {
  ALL = 'ALL',
  DEPARTMENT = 'DEPARTMENT',
}

/**
 * 📦 Rollup journalier pré-agrégé (palier 2 de performance).
 *
 * Contrat stable : la même `metric_code` produit la même sémantique que le
 * calcul direct sur les vues. Un rollup est **toujours** scopé par `tenant_id`.
 *
 * `value` porte la somme (ou le compte) et `sample_count` le dénominateur :
 * une moyenne se recompose toujours en `SUM(value) / SUM(sample_count)`, ce qui
 * interdit toute moyenne de moyennes silencieusement fausse.
 */
@Entity({ schema: 'analytics', name: 'analytics_daily_metric' })
@Index('UQ_ANALYTICS_DAILY_METRIC', ['tenantId', 'date', 'metricCode', 'dimensionHash'], {
  unique: true,
})
@Index('IDX_ANALYTICS_DAILY_METRIC_TENANT_METRIC_DATE', [
  'tenantId',
  'metricCode',
  'date',
])
export class AnalyticsDailyMetric {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'int', name: 'tenant_id' })
  tenantId!: number;

  @Column({ type: 'date' })
  date!: string;

  @Column({ type: 'varchar', length: 50, name: 'metric_code' })
  metricCode!: string;

  /** Hash du filtre de dimension ('' = toutes dimensions). */
  @Column({
    type: 'varchar',
    length: 64,
    default: '',
    name: 'dimension_hash',
  })
  dimensionHash!: string;

  /** Description lisible de la dimension (JSON canonique). */
  @Column({ type: 'jsonb', nullable: true, name: 'dimension_json' })
  dimensionJson?: Record<string, unknown> | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: AnalyticsRollupDimensionType.ALL,
    name: 'dimension_type',
  })
  dimensionType!: AnalyticsRollupDimensionType;

  /** Clé de dimension (ex. department_id) ou `NULL` pour ALL. */
  @Column({ type: 'varchar', length: 64, nullable: true, name: 'dimension_key' })
  dimensionKey?: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 4, default: 0 })
  value!: string;

  @Column({ type: 'bigint', default: 0, name: 'sample_count' })
  sampleCount!: string;

  @Column({ type: 'timestamptz', name: 'computed_at' })
  computedAt!: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
