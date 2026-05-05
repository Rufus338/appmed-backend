import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStaffQuotaModuleEnums1783000000002 implements MigrationInterface {
  name = 'AddStaffQuotaModuleEnums1783000000002';
  public transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.addEnumValueIfNeeded(
      queryRunner,
      'quota_usage_module_enum',
      'staff',
    );
    await this.addEnumValueIfNeeded(
      queryRunner,
      'quota_overrides_module_enum',
      'staff',
    );
    await this.addEnumValueIfNeeded(
      queryRunner,
      'quota_override_logs_module_enum',
      'staff',
    );
    await this.addEnumValueIfNeeded(
      queryRunner,
      'idempotency_records_module_enum',
      'staff',
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL ne permet pas de retirer proprement une valeur d'enum sans
    // recréer le type. On garde donc une migration down no-op ici.
  }

  private async addEnumValueIfNeeded(
    queryRunner: QueryRunner,
    enumTypeName: string,
    enumValue: string,
  ): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = '${enumTypeName}'
            AND n.nspname = 'public'
        ) THEN
          BEGIN
            ALTER TYPE "public"."${enumTypeName}" ADD VALUE IF NOT EXISTS '${enumValue}';
          EXCEPTION
            WHEN duplicate_object THEN NULL;
          END;
        END IF;
      END
      $$;
    `);
  }
}
