import { MigrationInterface, QueryRunner } from "typeorm";

export class InitMigration1768805911680 implements MigrationInterface {
    name = 'InitMigration1768805911680'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "identityId" uuid`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "membershipId" uuid`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c5b7bd5edd7192f3ce4a8378d8"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "resourceId"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "resourceId" text`);
        await queryRunner.query(`CREATE INDEX "IDX_c5b7bd5edd7192f3ce4a8378d8" ON "audit_logs" ("resourceType", "resourceId", "createdAt") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_c5b7bd5edd7192f3ce4a8378d8"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "resourceId"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "resourceId" integer`);
        await queryRunner.query(`CREATE INDEX "IDX_c5b7bd5edd7192f3ce4a8378d8" ON "audit_logs" ("createdAt", "resourceId", "resourceType") `);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "membershipId"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "identityId"`);
    }

}
