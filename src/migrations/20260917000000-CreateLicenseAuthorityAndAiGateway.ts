import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateLicenseAuthorityAndAiGateway20260917000000
  implements MigrationInterface
{
  name = 'CreateLicenseAuthorityAndAiGateway20260917000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "installation_registry" (
        "id" SERIAL NOT NULL,
        "installation_id" uuid NOT NULL,
        "structure_public_id" uuid,
        "install_fingerprint" character varying(128),
        "instance_name" character varying(200),
        "contact_email" character varying(200),
        "credential_hash" character varying(128) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'ACTIVE',
        "license_generation" integer NOT NULL DEFAULT 0,
        "last_license_id" character varying(100),
        "pending_license_file" text,
        "ai_status" character varying(20) NOT NULL DEFAULT 'SUSPENDED',
        "ai_provider_mode" character varying(20) NOT NULL DEFAULT 'CLOUD',
        "ai_included_requests" integer,
        "ai_monthly_budget_usd" numeric(10,2),
        "ai_overage_allowed" boolean NOT NULL DEFAULT false,
        "ai_expires_at" timestamptz,
        "last_seen_at" timestamptz,
        "notes" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_INSTALLATION_REGISTRY_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_gateway_request_log" (
        "id" SERIAL NOT NULL,
        "installation_id" uuid NOT NULL,
        "user_id" integer,
        "module" character varying(30),
        "model" character varying(60),
        "status" character varying(20) NOT NULL,
        "tokens_used" integer,
        "latency_ms" integer,
        "request_id" character varying(100),
        "error" character varying(300),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_AI_GATEWAY_REQUEST_LOG_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_INSTALLATION_REGISTRY_INSTALLATION" ON "installation_registry" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_INSTALLATION_REGISTRY_STATUS" ON "installation_registry" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_INSTALLATION_REGISTRY_STRUCTURE" ON "installation_registry" ("structure_public_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_INSTALLATION_REGISTRY_AI_STATUS" ON "installation_registry" ("ai_status")`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_GATEWAY_LOG_INSTALLATION" ON "ai_gateway_request_log" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_GATEWAY_LOG_STATUS" ON "ai_gateway_request_log" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_GATEWAY_LOG_CREATED" ON "ai_gateway_request_log" ("created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_gateway_request_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "installation_registry"`);
  }
}
