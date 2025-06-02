import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationName1748533285476 implements MigrationInterface {
    name = 'MigrationName1748533285476'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "revoked_refresh_token_jtis" SET DEFAULT ARRAY[]::text[]`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "revoked_refresh_token_jtis" SET DEFAULT ARRAY[]`);
    }

}
