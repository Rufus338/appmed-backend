import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🖥️🔁 AddItRoleAndRoleChangeWorkflow
 *
 * 1. Nouveau rôle `INFORMATICIEN` (support technique).
 * 2. Table `role_change_request` : workflow de changement de rôle avec préavis
 *    (3-4 jours), annulation et application immédiate d'urgence.
 *
 * NB hiérarchie : MEDECIN_DIRECTEUR (11) > ADMIN_HOPITAL (10) est porté par le
 * code (ROLE_PRIVILEGE_LEVEL) — aucune donnée à migrer.
 */
export class AddItRoleAndRoleChangeWorkflow20260910020000
  implements MigrationInterface
{
  name = 'AddItRoleAndRoleChangeWorkflow20260910020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "membership_role_role_enum" ADD VALUE IF NOT EXISTS 'INFORMATICIEN'`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "role_change_request" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "structure_id" uuid NOT NULL,
        "membership_id" uuid NOT NULL,
        "type" varchar(20) NOT NULL,
        "current_role" varchar(50),
        "requested_role" varchar(50),
        "risk" varchar(20) NOT NULL DEFAULT 'NORMAL',
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "requested_by" uuid NOT NULL,
        "requested_at" timestamp NOT NULL,
        "reason" text,
        "effective_at" timestamp NOT NULL,
        "approved_by" uuid,
        "approved_at" timestamp,
        "cancelled_by" uuid,
        "cancelled_at" timestamp,
        "cancel_reason" text,
        "applied_at" timestamp,
        "is_security" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_role_change_request" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RCR_STRUCTURE" ON "role_change_request" ("structure_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RCR_MEMBERSHIP" ON "role_change_request" ("membership_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RCR_EFFECTIVE" ON "role_change_request" ("status", "effective_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "role_change_request"`);
    // La valeur d'enum INFORMATICIEN ne peut pas être retirée facilement.
  }
}
