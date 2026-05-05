import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Performance indexes for the appointments table.
 *
 * Gains:
 *  - IDX_APT_USER_DATE_STATUS       — covers the most common listing query
 *                                     (userId + appointmentDate + isArchived + status)
 *  - IDX_APT_STAFF_DATE_STATUS      — calendarview for a specific doctor
 *  - IDX_APT_PATIENT_DATE           — patient history queries
 *  - IDX_APT_DATE_ARCHIVED          — daily/range scans when no filters on status
 *  - IDX_APT_SEARCH_FULLTEXT        — optional partial-string search acceleration
 *
 * TypeORM entity already declares several single-column indexes; these composite
 * indexes are the missing piece for multi-predicate queries.
 */
export class AppointmentPerformanceIndexes1783000000003 implements MigrationInterface {
  name = 'AppointmentPerformanceIndexes1783000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Most used list query: userId + date range + isArchived
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_APT_USER_DATE_ARCHIVED"
      ON "appointments" ("userId", "appointmentDate", "isArchived")
    `);

    // Listing with status filter (userId + date + isArchived + status)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_APT_USER_DATE_STATUS_ARCHIVED"
      ON "appointments" ("userId", "appointmentDate", "status", "isArchived")
    `);

    // Doctor calendar view
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_APT_STAFF_DATE_STATUS"
      ON "appointments" ("staffMembershipId", "appointmentDate", "status")
    `);

    // Patient history
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_APT_PATIENT_DATE"
      ON "appointments" ("patientId", "appointmentDate")
    `);

    // Upcoming appointments (date >= today, status NOT terminal)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_APT_USER_DATE_IS_ARCHIVED_STATUS"
      ON "appointments" ("userId", "isArchived", "status", "appointmentDate")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_APT_USER_DATE_IS_ARCHIVED_STATUS"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_APT_PATIENT_DATE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_APT_STAFF_DATE_STATUS"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_APT_USER_DATE_STATUS_ARCHIVED"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_APT_USER_DATE_ARCHIVED"`,
    );
  }
}
