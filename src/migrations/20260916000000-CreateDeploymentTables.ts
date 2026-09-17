import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDeploymentTables20260916000000 implements MigrationInterface {
  name = 'CreateDeploymentTables20260916000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "deployment_profile" (
        "id" SERIAL NOT NULL,
        "deployment_mode" character varying(20) NOT NULL DEFAULT 'CLOUD',
        "deployment_mode_locked" boolean NOT NULL DEFAULT false,
        "installation_id" uuid,
        "install_fingerprint" character varying(128),
        "instance_name" character varying(200),
        "structure_public_id" uuid,
        "license_generation_hwm" integer NOT NULL DEFAULT 0,
        "last_seen_timestamp" timestamptz,
        "license_state" character varying(20) NOT NULL DEFAULT 'UNLICENSED',
        "license_state_since" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_DEPLOYMENT_PROFILE_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "deployment_license" (
        "id" SERIAL NOT NULL,
        "license_id" character varying(100) NOT NULL,
        "key_id" character varying(100) NOT NULL,
        "license_type" character varying(40) NOT NULL,
        "edition" character varying(60),
        "structure_public_id" uuid,
        "installation_id" uuid NOT NULL,
        "install_fingerprint" character varying(128),
        "deployment_mode" character varying(20) NOT NULL DEFAULT 'ON_PREMISE',
        "issued_at" timestamptz NOT NULL,
        "not_before" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "grace_period_days" integer NOT NULL DEFAULT 30,
        "license_generation" integer NOT NULL DEFAULT 1,
        "features" jsonb,
        "limits" jsonb,
        "ai_entitlement" jsonb,
        "payload_raw" text NOT NULL,
        "signature" text NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'ACTIVE',
        "activated_at" timestamptz,
        "last_validated_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_DEPLOYMENT_LICENSE_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "license_audit_log" (
        "id" SERIAL NOT NULL,
        "event" character varying(40) NOT NULL,
        "license_id" character varying(100),
        "actor" character varying(150),
        "ip" character varying(64),
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_LICENSE_AUDIT_LOG_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_service_contract" (
        "id" SERIAL NOT NULL,
        "installation_id" uuid NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'UNKNOWN',
        "provider_mode" character varying(20) NOT NULL DEFAULT 'CLOUD',
        "monthly_budget_usd" numeric(10,2),
        "included_requests" integer,
        "overage_allowed" boolean NOT NULL DEFAULT false,
        "expires_at" timestamptz,
        "last_synced_at" timestamptz,
        "source" character varying(20) NOT NULL DEFAULT 'LICENSE',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_AI_SERVICE_CONTRACT_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_usage_log" (
        "id" SERIAL NOT NULL,
        "installation_id" uuid,
        "user_id" integer,
        "module" character varying(30) NOT NULL,
        "request_id" character varying(100),
        "status" character varying(20) NOT NULL,
        "tokens_used" integer,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_AI_USAGE_LOG_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_DEPLOYMENT_PROFILE_INSTALLATION" ON "deployment_profile" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DEPLOYMENT_PROFILE_MODE" ON "deployment_profile" ("deployment_mode")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DEPLOYMENT_PROFILE_STATE" ON "deployment_profile" ("license_state")`,
    );

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_DEPLOYMENT_LICENSE_LICENSE_ID" ON "deployment_license" ("license_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DEPLOYMENT_LICENSE_INSTALLATION" ON "deployment_license" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DEPLOYMENT_LICENSE_STATUS" ON "deployment_license" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DEPLOYMENT_LICENSE_EXPIRES" ON "deployment_license" ("expires_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DEPLOYMENT_LICENSE_GENERATION" ON "deployment_license" ("installation_id", "license_generation")`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_LICENSE_AUDIT_EVENT" ON "license_audit_log" ("event")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_LICENSE_AUDIT_LICENSE" ON "license_audit_log" ("license_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_LICENSE_AUDIT_CREATED" ON "license_audit_log" ("created_at")`,
    );

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_AI_SERVICE_CONTRACT_INSTALLATION" ON "ai_service_contract" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_SERVICE_CONTRACT_STATUS" ON "ai_service_contract" ("status")`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_USAGE_LOG_INSTALLATION" ON "ai_usage_log" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_USAGE_LOG_USER" ON "ai_usage_log" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_USAGE_LOG_MODULE" ON "ai_usage_log" ("module")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_AI_USAGE_LOG_CREATED" ON "ai_usage_log" ("created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_usage_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_service_contract"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "license_audit_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "deployment_license"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "deployment_profile"`);
  }
}
