import { MigrationInterface, QueryRunner } from "typeorm";

export class InitMigration1768995784846 implements MigrationInterface {
    name = 'InitMigration1768995784846'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "staff_identity_mapping" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "legacy_staff_id" integer NOT NULL, "legacy_user_id" integer NOT NULL, "identity_id" uuid NOT NULL, "membership_id" uuid NOT NULL, "fully_migrated" boolean NOT NULL DEFAULT false, "mapped_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_52e88df936c102e5b611dc9d3da" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_MAPPING_MEMBERSHIP" ON "staff_identity_mapping" ("membership_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_MAPPING_IDENTITY" ON "staff_identity_mapping" ("identity_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_MAPPING_LEGACY_STAFF" ON "staff_identity_mapping" ("legacy_staff_id") `);
        await queryRunner.query(`ALTER TABLE "identity" ADD "email" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "identity" ADD "photo_url" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "identity" ADD "speciality" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "identity" ADD "numero_ordre" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "staff_membership" ADD "matricule" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "staff_membership" ADD "position_title" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "staff_membership" ADD "last_login_at" TIMESTAMP`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_IDENTITY_NUMERO_ORDRE_UNIQUE" ON "identity" ("numero_ordre") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_IDENTITY_EMAIL_UNIQUE" ON "identity" ("email") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_IDENTITY_EMAIL_UNIQUE"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_IDENTITY_NUMERO_ORDRE_UNIQUE"`);
        await queryRunner.query(`ALTER TABLE "staff_membership" DROP COLUMN "last_login_at"`);
        await queryRunner.query(`ALTER TABLE "staff_membership" DROP COLUMN "position_title"`);
        await queryRunner.query(`ALTER TABLE "staff_membership" DROP COLUMN "matricule"`);
        await queryRunner.query(`ALTER TABLE "identity" DROP COLUMN "numero_ordre"`);
        await queryRunner.query(`ALTER TABLE "identity" DROP COLUMN "speciality"`);
        await queryRunner.query(`ALTER TABLE "identity" DROP COLUMN "photo_url"`);
        await queryRunner.query(`ALTER TABLE "identity" DROP COLUMN "email"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_MAPPING_LEGACY_STAFF"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_MAPPING_IDENTITY"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_MAPPING_MEMBERSHIP"`);
        await queryRunner.query(`DROP TABLE "staff_identity_mapping"`);
    }

}
