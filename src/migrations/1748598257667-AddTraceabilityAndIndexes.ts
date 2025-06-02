import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTraceabilityAndIndexes1748598257667 implements MigrationInterface {
    name = 'AddTraceabilityAndIndexes1748598257667'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "ordonnance" ADD "validatedAt" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "ordonnance" ADD "commentaireValidation" text`);
        await queryRunner.query(`ALTER TABLE "ordonnance" ADD "validatedById" integer`);
        await queryRunner.query(`ALTER TABLE "examen" ADD "validatedAt" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "examen" ADD "commentaireValidation" text`);
        await queryRunner.query(`ALTER TABLE "examen" ADD "validatedById" integer`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" ADD "validatedAt" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" ADD "commentaireValidation" text`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" ADD "validatedById" integer`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "revoked_refresh_token_jtis" SET DEFAULT ARRAY[]::text[]`);
        await queryRunner.query(`CREATE INDEX "IDX_STAFF_USER_ID" ON "staff" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_STAFF_ROLE" ON "staff" ("role") `);
        await queryRunner.query(`CREATE INDEX "IDX_CONSULTATION_USER_ID" ON "consultation" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_CONSULTATION_PATIENT_ID" ON "consultation" ("patientId") `);
        await queryRunner.query(`CREATE INDEX "IDX_CONSULTATION_CREATED_AT" ON "consultation" ("createdAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_PATIENT_USER_ID" ON "patient" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_PATIENT_GENDER" ON "patient" ("gender") `);
        await queryRunner.query(`CREATE INDEX "IDX_PATIENT_LAST_NAME" ON "patient" ("lastName") `);
        await queryRunner.query(`ALTER TABLE "ordonnance" ADD CONSTRAINT "FK_0e6af3f3a7fa47ecf39720666bc" FOREIGN KEY ("validatedById") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "examen" ADD CONSTRAINT "FK_d7414d8b20316cad476c4fcc531" FOREIGN KEY ("validatedById") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" ADD CONSTRAINT "FK_84f78387c9f8c60e5c6c0cfca2a" FOREIGN KEY ("validatedById") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" DROP CONSTRAINT "FK_84f78387c9f8c60e5c6c0cfca2a"`);
        await queryRunner.query(`ALTER TABLE "examen" DROP CONSTRAINT "FK_d7414d8b20316cad476c4fcc531"`);
        await queryRunner.query(`ALTER TABLE "ordonnance" DROP CONSTRAINT "FK_0e6af3f3a7fa47ecf39720666bc"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_PATIENT_LAST_NAME"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_PATIENT_GENDER"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_PATIENT_USER_ID"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_CONSULTATION_CREATED_AT"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_CONSULTATION_PATIENT_ID"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_CONSULTATION_USER_ID"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_STAFF_ROLE"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_STAFF_USER_ID"`);
        await queryRunner.query(`ALTER TABLE "user" ALTER COLUMN "revoked_refresh_token_jtis" SET DEFAULT ARRAY[]`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" DROP COLUMN "validatedById"`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" DROP COLUMN "commentaireValidation"`);
        await queryRunner.query(`ALTER TABLE "acte_chirurgical" DROP COLUMN "validatedAt"`);
        await queryRunner.query(`ALTER TABLE "examen" DROP COLUMN "validatedById"`);
        await queryRunner.query(`ALTER TABLE "examen" DROP COLUMN "commentaireValidation"`);
        await queryRunner.query(`ALTER TABLE "examen" DROP COLUMN "validatedAt"`);
        await queryRunner.query(`ALTER TABLE "ordonnance" DROP COLUMN "validatedById"`);
        await queryRunner.query(`ALTER TABLE "ordonnance" DROP COLUMN "commentaireValidation"`);
        await queryRunner.query(`ALTER TABLE "ordonnance" DROP COLUMN "validatedAt"`);
    }

}
