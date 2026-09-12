import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🆔 AddMultiIdentifierStaffSupport
 *
 * Supporte la création directe de staff sans email (téléphone E.164 comme
 * identifiant) et le rattachement multi-hôpitaux d'un profil Identity existant.
 *
 * Contenu:
 * 1. identity: phone_e164 + phone_verified + public_id + index uniques partiels
 * 2. auth_account: email nullable + phone_e164 + status + must_change_password
 * 3. staff_membership: onboarding_source + PENDING_ACTIVATION + activation_token_hash
 * 4. identity_merge_log: traçabilité de la fusion manuelle d'identités (point 3)
 *
 * ⚠️ Prérequis: exécuter `npm run verify:multi-identifier` avant de lancer cette
 * migration (détecte doublons email/téléphone et incohérences de rôles).
 */
export class AddMultiIdentifierStaffSupport20260910000000
  implements MigrationInterface
{
  name = 'AddMultiIdentifierStaffSupport20260910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ============================================================
    // 1. IDENTITY — identifiant téléphone E.164 + identifiant public
    // ============================================================
    await queryRunner.query(`
      ALTER TABLE "identity"
        ADD COLUMN IF NOT EXISTS "phone_e164" varchar(16),
        ADD COLUMN IF NOT EXISTS "phone_verified" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "public_id" uuid
    `);

    // Backfill public_id (uuid-ossp activé via uuidExtension: 'uuid-ossp')
    await queryRunner.query(`
      UPDATE "identity"
      SET "public_id" = uuid_generate_v4()
      WHERE "public_id" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "identity" ALTER COLUMN "public_id" SET NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_IDENTITY_PUBLIC_ID_UNIQUE"
      ON "identity" ("public_id")
    `);

    // Backfill phone_e164 depuis phone quand le format E.164 est déjà présent.
    // Les numéros locaux non normalisables restent dans phone (revue manuelle).
    await queryRunner.query(`
      UPDATE "identity"
      SET "phone_e164" = regexp_replace("phone", '\\s', '', 'g')
      WHERE "phone" IS NOT NULL
        AND "phone_e164" IS NULL
        AND regexp_replace("phone", '\\s', '', 'g') ~ '^\\+[1-9][0-9]{6,14}$'
    `);

    // Remplacer l'index unique email (non partiel) par un index partiel
    // insensible à la casse, compatible avec email NULL.
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_IDENTITY_EMAIL_UNIQUE"`);
    // Certaines bases ont l'unicité portée par une contrainte de table.
    await this.dropUniqueConstraintOnColumn(
      queryRunner,
      'identity',
      'email',
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_IDENTITY_EMAIL_UNIQUE"
      ON "identity" (lower("email"))
      WHERE "email" IS NOT NULL AND "deleted_at" IS NULL
    `);

    // Unicité téléphone uniquement une fois vérifié (OTP)
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_IDENTITY_PHONE_E164_UNIQUE"
      ON "identity" ("phone_e164")
      WHERE "phone_e164" IS NOT NULL AND "phone_verified" = true
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_IDENTITY_PHONE_E164"
      ON "identity" ("phone_e164")
      WHERE "phone_e164" IS NOT NULL
    `);

    // ============================================================
    // 2. AUTH_ACCOUNT — email optionnel, téléphone, statut de compte
    // ============================================================
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'auth_account_status_enum') THEN
          CREATE TYPE "auth_account_status_enum" AS ENUM
            ('PENDING_ACTIVATION', 'ACTIVE', 'SUSPENDED', 'DISABLED');
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "auth_account"
        ADD COLUMN IF NOT EXISTS "phone_e164" varchar(16),
        ADD COLUMN IF NOT EXISTS "phone_verified" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "must_change_password" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "status" "auth_account_status_enum" NOT NULL DEFAULT 'ACTIVE'
    `);

    // email devient optionnel (les comptes existants restent valides)
    await queryRunner.query(`
      ALTER TABLE "auth_account" ALTER COLUMN "email" DROP NOT NULL
    `);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_AUTH_EMAIL_UNIQUE"`);
    await this.dropUniqueConstraintOnColumn(queryRunner, 'auth_account', 'email');
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_AUTH_EMAIL_UNIQUE"
      ON "auth_account" (lower("email"))
      WHERE "email" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_AUTH_PHONE_E164_UNIQUE"
      ON "auth_account" ("phone_e164")
      WHERE "phone_e164" IS NOT NULL
    `);

    // Un compte doit toujours pouvoir être authentifié par au moins un identifiant
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'CHK_AUTH_IDENTIFIER'
        ) THEN
          ALTER TABLE "auth_account"
            ADD CONSTRAINT "CHK_AUTH_IDENTIFIER"
            CHECK ("email" IS NOT NULL OR "phone_e164" IS NOT NULL);
        END IF;
      END $$;
    `);

    // ============================================================
    // 3. STAFF_MEMBERSHIP — origine onboarding + activation
    // ============================================================
    await queryRunner.query(`
      ALTER TYPE "staff_membership_status_enum"
      ADD VALUE IF NOT EXISTS 'PENDING_ACTIVATION'
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'staff_membership_onboarding_source_enum'
        ) THEN
          CREATE TYPE "staff_membership_onboarding_source_enum" AS ENUM
            ('DIRECT_CREATED', 'EMAIL_INVITED', 'PHONE_INVITED', 'ATTACHED_EXISTING', 'MIGRATED');
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "staff_membership"
        ADD COLUMN IF NOT EXISTS "onboarding_source" "staff_membership_onboarding_source_enum" NOT NULL DEFAULT 'MIGRATED',
        ADD COLUMN IF NOT EXISTS "activation_token_hash" varchar(255)
    `);

    // ============================================================
    // 4. IDENTITY_MERGE_LOG — traçabilité fusion manuelle (point 3)
    // ============================================================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "identity_merge_log" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "source_identity_id" uuid NOT NULL,
        "target_identity_id" uuid NOT NULL,
        "merged_by" uuid,
        "reason" text,
        "memberships_moved" integer NOT NULL DEFAULT 0,
        "credentials_moved" integer NOT NULL DEFAULT 0,
        "auth_strategy" varchar(50) NOT NULL DEFAULT 'KEEP_TARGET',
        "identifiers_transferred" jsonb,
        "identifiers_dropped" jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_IDENTITY_MERGE_LOG" PRIMARY KEY ("id")
      )
    `);
    // Rétro-compatibilité si la table a déjà été créée sans ces colonnes
    await queryRunner.query(`
      ALTER TABLE "identity_merge_log"
        ADD COLUMN IF NOT EXISTS "identifiers_transferred" jsonb,
        ADD COLUMN IF NOT EXISTS "identifiers_dropped" jsonb
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_MERGE_LOG_SOURCE"
      ON "identity_merge_log" ("source_identity_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_MERGE_LOG_TARGET"
      ON "identity_merge_log" ("target_identity_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "identity_merge_log"`);

    await queryRunner.query(`
      ALTER TABLE "staff_membership"
        DROP COLUMN IF EXISTS "activation_token_hash",
        DROP COLUMN IF EXISTS "onboarding_source"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "staff_membership_onboarding_source_enum"`);
    // PENDING_ACTIVATION ne peut pas être retiré d'un enum PostgreSQL facilement.

    await queryRunner.query(`ALTER TABLE "auth_account" DROP CONSTRAINT IF EXISTS "CHK_AUTH_IDENTIFIER"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_AUTH_PHONE_E164_UNIQUE"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_AUTH_EMAIL_UNIQUE"`);
    // Réactiver l'unicité email simple (échoue si des comptes sans email subsistent)
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM "auth_account" WHERE "email" IS NULL) THEN
          ALTER TABLE "auth_account" ALTER COLUMN "email" SET NOT NULL;
          CREATE UNIQUE INDEX IF NOT EXISTS "IDX_AUTH_EMAIL_UNIQUE" ON "auth_account" ("email");
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      ALTER TABLE "auth_account"
        DROP COLUMN IF EXISTS "status",
        DROP COLUMN IF EXISTS "must_change_password",
        DROP COLUMN IF EXISTS "phone_verified",
        DROP COLUMN IF EXISTS "phone_e164"
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "auth_account_status_enum"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_IDENTITY_PHONE_E164"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_IDENTITY_PHONE_E164_UNIQUE"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_IDENTITY_EMAIL_UNIQUE"`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_IDENTITY_EMAIL_UNIQUE"
      ON "identity" ("email")
      WHERE "email" IS NOT NULL
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_IDENTITY_PUBLIC_ID_UNIQUE"`);
    await queryRunner.query(`
      ALTER TABLE "identity"
        DROP COLUMN IF EXISTS "public_id",
        DROP COLUMN IF EXISTS "phone_verified",
        DROP COLUMN IF EXISTS "phone_e164"
    `);
  }

  /**
   * Supprime toute contrainte UNIQUE portant sur une colonne donnée,
   * quel que soit son nom généré (UQ_..., key auto TypeORM, etc.).
   */
  private async dropUniqueConstraintOnColumn(
    queryRunner: QueryRunner,
    table: string,
    column: string,
  ): Promise<void> {
    const constraints: Array<{ conname: string }> = await queryRunner.query(
      `
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(c.conkey)
      WHERE c.contype = 'u'
        AND t.relname = $1
        AND a.attname = $2
      `,
      [table, column],
    );

    for (const { conname } of constraints) {
      await queryRunner.query(
        `ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${conname}"`,
      );
    }
  }
}
