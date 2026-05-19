import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateStaffSecureMessaging1782200000000 implements MigrationInterface {
  name = 'CreateStaffSecureMessaging1782200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'staff_conversation_type_enum'
        ) THEN
          CREATE TYPE "public"."staff_conversation_type_enum" AS ENUM(
            'DIRECT',
            'GROUP',
            'DEPARTMENT',
            'CASE_ROOM'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'staff_conversation_participant_participant_role_enum'
        ) THEN
          CREATE TYPE "public"."staff_conversation_participant_participant_role_enum" AS ENUM(
            'OWNER',
            'MODERATOR',
            'MEMBER'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'staff_conversation_participant_notification_level_enum'
        ) THEN
          CREATE TYPE "public"."staff_conversation_participant_notification_level_enum" AS ENUM(
            'ALL',
            'MENTIONS_ONLY',
            'NONE'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'staff_message_type_enum'
        ) THEN
          CREATE TYPE "public"."staff_message_type_enum" AS ENUM(
            'TEXT',
            'SYSTEM',
            'REFERENCE',
            'FILE',
            'CLINICAL_REFERENCE'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "staff_conversation" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "structure_id" uuid NOT NULL,
        "type" "public"."staff_conversation_type_enum" NOT NULL,
        "title" character varying(180),
        "department_id" integer,
        "patient_id" integer,
        "created_by_membership_id" uuid NOT NULL,
        "last_message_at" TIMESTAMP,
        "last_message_preview" character varying(280),
        "last_message_sequence" bigint NOT NULL DEFAULT 0,
        "is_archived" boolean NOT NULL DEFAULT false,
        "archived_at" TIMESTAMP,
        "metadata" jsonb,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_28e87dfdfc725ab41a23aebc9f5" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_CONVERSATION_DEPARTMENT" ON "staff_conversation" ("structure_id", "department_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_CONVERSATION_LAST_MESSAGE_AT" ON "staff_conversation" ("last_message_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_CONVERSATION_STRUCTURE_TYPE" ON "staff_conversation" ("structure_id", "type")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "staff_conversation_participant" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "conversation_id" uuid NOT NULL,
        "membership_id" uuid NOT NULL,
        "participant_role" "public"."staff_conversation_participant_participant_role_enum" NOT NULL DEFAULT 'MEMBER',
        "joined_at" TIMESTAMP NOT NULL DEFAULT now(),
        "left_at" TIMESTAMP,
        "muted_until" TIMESTAMP,
        "is_archived_locally" boolean NOT NULL DEFAULT false,
        "last_read_sequence" bigint NOT NULL DEFAULT 0,
        "last_read_at" TIMESTAMP,
        "notification_level" "public"."staff_conversation_participant_notification_level_enum" NOT NULL DEFAULT 'ALL',
        CONSTRAINT "PK_3ec95018b10fb76c1e4ab42f70b" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_CONVERSATION_PARTICIPANT_CONVERSATION" ON "staff_conversation_participant" ("conversation_id", "left_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_CONVERSATION_PARTICIPANT_MEMBERSHIP" ON "staff_conversation_participant" ("membership_id", "left_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_STAFF_CONVERSATION_PARTICIPANT" ON "staff_conversation_participant" ("conversation_id", "membership_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "staff_message" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "conversation_id" uuid NOT NULL,
        "sender_membership_id" uuid NOT NULL,
        "sequence_number" bigint NOT NULL,
        "type" "public"."staff_message_type_enum" NOT NULL DEFAULT 'TEXT',
        "body_encrypted" text,
        "body_preview" character varying(280),
        "reply_to_message_id" uuid,
        "mentions" jsonb,
        "metadata" jsonb,
        "edited_at" TIMESTAMP,
        "deleted_at" TIMESTAMP,
        "sender_display_name_snapshot" character varying(255) NOT NULL,
        "sender_role_snapshot" character varying(120),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ff6cb96ecd6f54139a04d361293" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_STAFF_MESSAGE_SEQUENCE" ON "staff_message" ("conversation_id", "sequence_number")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_MESSAGE_REPLY_TO" ON "staff_message" ("reply_to_message_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_MESSAGE_SENDER_CREATED_AT" ON "staff_message" ("sender_membership_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_STAFF_MESSAGE_CONVERSATION_SEQUENCE" ON "staff_message" ("conversation_id", "sequence_number")`,
    );

    await queryRunner.query(`
      ALTER TABLE "staff_conversation_participant"
      ADD CONSTRAINT "FK_deb79886358eaac6793f3629e4f"
      FOREIGN KEY ("conversation_id")
      REFERENCES "staff_conversation"("id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "staff_conversation_participant"
      ADD CONSTRAINT "FK_7d0e83ae7e747444ff992ba7bc0"
      FOREIGN KEY ("membership_id")
      REFERENCES "staff_membership"("id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "staff_message"
      ADD CONSTRAINT "FK_4570ec41c155cee3aec127baea2"
      FOREIGN KEY ("conversation_id")
      REFERENCES "staff_conversation"("id")
      ON DELETE CASCADE
      ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "staff_message"
      ADD CONSTRAINT "FK_c1cdc6a9d0218681e7dfb18b8e2"
      FOREIGN KEY ("sender_membership_id")
      REFERENCES "staff_membership"("id")
      ON DELETE RESTRICT
      ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "staff_message"
      ADD CONSTRAINT "FK_57b4c966c557d59af05a377a551"
      FOREIGN KEY ("reply_to_message_id")
      REFERENCES "staff_message"("id")
      ON DELETE SET NULL
      ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "staff_message" DROP CONSTRAINT IF EXISTS "FK_57b4c966c557d59af05a377a551"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_message" DROP CONSTRAINT IF EXISTS "FK_c1cdc6a9d0218681e7dfb18b8e2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_message" DROP CONSTRAINT IF EXISTS "FK_4570ec41c155cee3aec127baea2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_conversation_participant" DROP CONSTRAINT IF EXISTS "FK_7d0e83ae7e747444ff992ba7bc0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_conversation_participant" DROP CONSTRAINT IF EXISTS "FK_deb79886358eaac6793f3629e4f"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_MESSAGE_REPLY_TO"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_MESSAGE_SENDER_CREATED_AT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_MESSAGE_CONVERSATION_SEQUENCE"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_STAFF_MESSAGE_SEQUENCE"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_CONVERSATION_PARTICIPANT_CONVERSATION"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_CONVERSATION_PARTICIPANT_MEMBERSHIP"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_STAFF_CONVERSATION_PARTICIPANT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_CONVERSATION_DEPARTMENT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_CONVERSATION_LAST_MESSAGE_AT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_STAFF_CONVERSATION_STRUCTURE_TYPE"`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS "staff_message"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "staff_conversation_participant"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "staff_conversation"`);

    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."staff_message_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."staff_conversation_participant_notification_level_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."staff_conversation_participant_participant_role_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."staff_conversation_type_enum"`,
    );
  }
}
