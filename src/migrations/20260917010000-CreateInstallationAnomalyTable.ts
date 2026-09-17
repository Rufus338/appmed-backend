import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInstallationAnomalyTable20260917010000
  implements MigrationInterface
{
  name = 'CreateInstallationAnomalyTable20260917010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "installation_anomaly" (
        "id" SERIAL NOT NULL,
        "installation_id" uuid NOT NULL,
        "type" character varying(40) NOT NULL,
        "detail" character varying(300),
        "occurred_at" timestamptz NOT NULL,
        "received_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_INSTALLATION_ANOMALY_ID" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_INSTALLATION_ANOMALY_INSTALLATION" ON "installation_anomaly" ("installation_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_INSTALLATION_ANOMALY_TYPE" ON "installation_anomaly" ("type")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_INSTALLATION_ANOMALY_OCCURRED" ON "installation_anomaly" ("occurred_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "installation_anomaly"`);
  }
}
