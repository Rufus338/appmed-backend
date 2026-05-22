// src/clinical-context/migrations/1704067200000-AddClinicalContextEntities.ts
import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

/**
 * MIGRATION: Clinical Continuity Engine - Wave 2A
 * ================================================
 *
 * Adds all critical entities for:
 * - Forensic audit traceability
 * - Freshness tracking
 * - Clinical safety
 * - Offline conflict resolution
 * - Break glass access
 *
 * Timeline:
 * - 2025-12-31 18:00 UTC: Deployed to staging
 * - 2026-01-15 00:00 UTC: Deployed to production (phased)
 *
 * Rollback: Drop all tables created in this migration
 */
export class AddClinicalContextEntities1704067200000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Table 1: Clinical Context Access Audit Log (immutable)
    await queryRunner.createTable(
      new Table({
        name: 'clinical_context_access_log',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'tenant_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'patient_id', type: 'varchar', isNullable: false },
          { name: 'source_type', type: 'varchar', isNullable: false },
          { name: 'context_version', type: 'varchar', isNullable: false },
          { name: 'accessed_at', type: 'timestamp', isNullable: false },
          { name: 'previous_hash', type: 'varchar', isNullable: true },
          { name: 'current_hash', type: 'varchar', isNullable: false },
          { name: 'signature', type: 'text', isNullable: true },
          { name: 'chain_id', type: 'varchar', isNullable: false },
          { name: 'is_chain_start', type: 'boolean', default: false },
          { name: 'sequence_number', type: 'bigint', isNullable: false },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'idx_audit_tenant_patient',
            columnNames: ['tenant_id', 'patient_id'],
          }),
          new TableIndex({
            name: 'idx_audit_chain_id',
            columnNames: ['chain_id'],
          }),
          new TableIndex({
            name: 'idx_audit_accessed_at',
            columnNames: ['accessed_at'],
          }),
        ],
      }),
      true,
    );

    // Table 2: Clinical Context Freshness Cache
    await queryRunner.createTable(
      new Table({
        name: 'clinical_context_freshness',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'tenant_id', type: 'uuid', isNullable: false },
          { name: 'patient_id', type: 'varchar', isNullable: false },
          { name: 'last_fetched_at', type: 'timestamp', isNullable: false },
          { name: 'status', type: 'varchar', isNullable: false }, // fresh, stale, critical_stale
          { name: 'age_minutes', type: 'integer', isNullable: false },
          { name: 'cache_hash', type: 'varchar', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'idx_freshness_tenant_patient',
            columnNames: ['tenant_id', 'patient_id'],
          }),
          new TableIndex({
            name: 'idx_freshness_status',
            columnNames: ['status'],
          }),
        ],
      }),
      true,
    );

    // Table 3: Clinical Alert Acknowledgements
    await queryRunner.createTable(
      new Table({
        name: 'clinical_alert_acknowledgements',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'tenant_id', type: 'uuid', isNullable: false },
          { name: 'alert_id', type: 'varchar', isNullable: false },
          { name: 'patient_id', type: 'varchar', isNullable: false },
          { name: 'acknowledged_by', type: 'uuid', isNullable: false },
          { name: 'acknowledged_at', type: 'timestamp', isNullable: false },
          { name: 'acknowledgment_id', type: 'varchar', isNullable: false },
          { name: 'is_dismissible', type: 'boolean', default: false },
          { name: 'context_version_hash', type: 'varchar', isNullable: true },
          { name: 'expires_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'idx_ack_tenant_alert',
            columnNames: ['tenant_id', 'alert_id'],
          }),
          new TableIndex({
            name: 'idx_ack_patient',
            columnNames: ['patient_id'],
          }),
        ],
      }),
      true,
    );

    // Table 4: Shadow Write Queue (for Wave 2B)
    await queryRunner.createTable(
      new Table({
        name: 'shadow_write_queue',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'tenant_id', type: 'uuid', isNullable: false },
          { name: 'patient_id', type: 'varchar', isNullable: false },
          { name: 'entity_type', type: 'varchar', isNullable: false },
          { name: 'operation_type', type: 'varchar', isNullable: false }, // CREATE, UPDATE, DELETE
          { name: 'payload', type: 'jsonb', isNullable: false },
          {
            name: 'status',
            type: 'varchar',
            default: "'PENDING'",
            isNullable: false,
          }, // PENDING, COMMITTED, FAILED, DEDUPLICATED
          { name: 'idempotency_key', type: 'varchar', isNullable: false },
          { name: 'retry_count', type: 'integer', default: 0 },
          { name: 'last_retry_at', type: 'timestamp', isNullable: true },
          { name: 'committed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'idx_shadow_tenant_status',
            columnNames: ['tenant_id', 'status'],
          }),
          new TableIndex({
            name: 'idx_shadow_idempotency',
            columnNames: ['idempotency_key'],
          }),
        ],
      }),
      true,
    );

    // Table 5: Break Glass Access Sessions
    await queryRunner.createTable(
      new Table({
        name: 'break_glass_sessions',
        columns: [
          {
            name: 'id',
            type: 'varchar',
            isPrimary: true,
          },
          { name: 'tenant_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'patient_id', type: 'varchar', isNullable: false },
          { name: 'reason', type: 'varchar', isNullable: false },
          { name: 'justification', type: 'text', isNullable: false },
          { name: 'authorized_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'expires_at', type: 'timestamp', isNullable: false },
          { name: 'revoked_at', type: 'timestamp', isNullable: true },
          { name: 'access_log', type: 'jsonb', isNullable: false, default: "'[]'" },
        ],
        indices: [
          new TableIndex({
            name: 'idx_breakglass_tenant_user',
            columnNames: ['tenant_id', 'user_id'],
          }),
          new TableIndex({
            name: 'idx_breakglass_patient',
            columnNames: ['patient_id'],
          }),
          new TableIndex({
            name: 'idx_breakglass_expires_at',
            columnNames: ['expires_at'],
          }),
        ],
      }),
      true,
    );

    // Table 6: Offline Conflict Log
    await queryRunner.createTable(
      new Table({
        name: 'offline_conflict_log',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'gen_random_uuid()',
          },
          { name: 'tenant_id', type: 'uuid', isNullable: false },
          { name: 'patient_id', type: 'varchar', isNullable: false },
          { name: 'device_id', type: 'varchar', isNullable: false },
          { name: 'conflicts', type: 'jsonb', isNullable: false },
          { name: 'resolutions', type: 'jsonb', isNullable: false },
          { name: 'merged_context', type: 'jsonb', isNullable: false },
          { name: 'required_review', type: 'boolean', default: false },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
        indices: [
          new TableIndex({
            name: 'idx_conflict_tenant_patient',
            columnNames: ['tenant_id', 'patient_id'],
          }),
          new TableIndex({
            name: 'idx_conflict_required_review',
            columnNames: ['required_review'],
          }),
        ],
      }),
      true,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop tables in reverse order
    await queryRunner.dropTable('offline_conflict_log', true);
    await queryRunner.dropTable('break_glass_sessions', true);
    await queryRunner.dropTable('shadow_write_queue', true);
    await queryRunner.dropTable('clinical_alert_acknowledgements', true);
    await queryRunner.dropTable('clinical_context_freshness', true);
    await queryRunner.dropTable('clinical_context_access_log', true);
  }
}
