import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Migration: CreateBreakGlassPostIncidentReviews
 *
 * Crée la table break_glass_post_incident_reviews.
 *
 * Chaque session break-glass terminée génère automatiquement une entrée
 * dans cette table. La revue doit être complétée dans les 48h.
 * Escalade automatique à 72h.
 *
 * Compliance:
 * - HIPAA 164.308(a)(5)(ii)(C) — Log-in monitoring
 * - ISO 27001 A.16.1 — Information security incident management
 */
export class CreateBreakGlassPostIncidentReviews1778601400000 implements MigrationInterface {
  name = 'CreateBreakGlassPostIncidentReviews1778601400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "break_glass_post_incident_reviews" (
        "id"                    uuid        NOT NULL DEFAULT uuid_generate_v4(),

        -- Linked session (required)
        "sessionId"             uuid        NOT NULL,

        -- Review status
        "status"                varchar(30) NOT NULL DEFAULT 'PENDING',
        "reviewDueAt"           timestamp   NOT NULL,

        -- Reviewer
        "reviewerMembershipId"  uuid,
        "reviewedAt"            timestamp,

        -- Review content
        "outcome"               varchar(30),
        "clinicalSummary"       text,
        "outcomeJustification"  text,
        "correctiveActions"     text,

        -- Escalation
        "escalated"             boolean     NOT NULL DEFAULT false,
        "escalatedAt"           timestamp,
        "escalationReason"      text,

        -- Timestamps
        "createdAt"             TIMESTAMP   NOT NULL DEFAULT now(),
        "updatedAt"             TIMESTAMP   NOT NULL DEFAULT now(),

        CONSTRAINT "PK_break_glass_post_incident_reviews" PRIMARY KEY ("id"),

        CONSTRAINT "FK_bgpir_session"
          FOREIGN KEY ("sessionId")
          REFERENCES "break_glass_sessions" ("id")
          ON DELETE RESTRICT,

        CONSTRAINT "FK_bgpir_reviewer"
          FOREIGN KEY ("reviewerMembershipId")
          REFERENCES "staff_membership" ("id")
          ON DELETE SET NULL
      )
    `);

    // Indexes for performance
    await queryRunner.query(
      `CREATE INDEX "IDX_BGPIR_SESSION"   ON "break_glass_post_incident_reviews" ("sessionId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_BGPIR_STATUS"    ON "break_glass_post_incident_reviews" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_BGPIR_REVIEWER"  ON "break_glass_post_incident_reviews" ("reviewerMembershipId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_BGPIR_DUE_DATE"  ON "break_glass_post_incident_reviews" ("reviewDueAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_BGPIR_DUE_DATE"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_BGPIR_REVIEWER"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_BGPIR_STATUS"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_BGPIR_SESSION"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "break_glass_post_incident_reviews"`,
    );
  }
}
