import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBuildTelemetryToInstallationRegistry20260917020000
  implements MigrationInterface
{
  name = 'AddBuildTelemetryToInstallationRegistry20260917020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "installation_registry"
        ADD COLUMN IF NOT EXISTS "app_version" character varying(40),
        ADD COLUMN IF NOT EXISTS "build_fingerprint" character varying(128),
        ADD COLUMN IF NOT EXISTS "build_status" character varying(20) NOT NULL DEFAULT 'UNKNOWN',
        ADD COLUMN IF NOT EXISTS "build_reported_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "installation_registry"
        DROP COLUMN IF EXISTS "build_reported_at",
        DROP COLUMN IF EXISTS "build_status",
        DROP COLUMN IF EXISTS "build_fingerprint",
        DROP COLUMN IF EXISTS "app_version"
    `);
  }
}
