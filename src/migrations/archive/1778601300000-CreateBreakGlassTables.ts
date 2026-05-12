import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 4 — Break-Glass Access Enterprise
 * 
 * Migration: CreateBreakGlassTables
 * 
 * Crée les tables pour le workflow break-glass:
 * - break_glass_requests : Demandes d'accès d'urgence
 * - break_glass_sessions : Sessions break-glass actives
 * 
 * Features:
 * - Support multi-tenant avec requesterStructureId/targetStructureId
 * - Workflow d'approbation (pending → approved/rejected)
 * - Sessions temporaires avec expiration automatique
 * - Tracking des activités (actionsCount, accessedResources JSONB)
 * - Audit trail complet (IP addresses, user agents, post-incident review)
 * - Indexes pour performance (status, expiration, staff, patient)
 * 
 * Compliance:
 * - HIPAA 164.312(a)(2)(ii) — Emergency Access Procedure
 * - RGPD Article 9(2)(c) — Traitement pour intérêts vitaux
 */

export class CreateBreakGlassTables1778601300000 implements MigrationInterface {
  name = 'CreateBreakGlassTables1778601300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ========================================
    // TABLE: break_glass_requests
    // ========================================
    await queryRunner.query(`
      CREATE TABLE "break_glass_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        
        -- REQUESTER
        "requesterMembershipId" uuid NOT NULL,
        "requesterStructureId" int NOT NULL,
        
        -- TARGET
        "targetPatientId" int,
        "targetStructureId" int,
        "temporaryPatientIdentifier" varchar(200),
        
        -- REQUEST DETAILS
        "reason" varchar(50) NOT NULL,
        "justification" text NOT NULL,
        "clinicalContext" text,
        "requestedDurationMinutes" int NOT NULL DEFAULT 30,
        
        -- STATUS
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "approvedByMembershipId" uuid,
        "approvedAt" timestamp,
        "approvalNotes" text,
        "rejectionReason" text,
        
        -- SESSION
        "sessionId" uuid,
        
        -- AUDIT
        "requesterIpAddress" varchar(45),
        "requesterUserAgent" varchar(500),
        "postIncidentReviewCompleted" boolean NOT NULL DEFAULT false,
        "postIncidentReviewDate" timestamp,
        "postIncidentReviewNotes" text,
        "reviewedByMembershipId" uuid,
        
        -- TIMESTAMPS
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        "expiresAt" timestamp NOT NULL,
        
        CONSTRAINT "PK_break_glass_requests" PRIMARY KEY ("id")
      )
    `);

    // Indexes pour break_glass_requests
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_STATUS" ON "break_glass_requests" ("status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_REQUESTER" ON "break_glass_requests" ("requesterMembershipId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_TARGET_PATIENT" ON "break_glass_requests" ("targetPatientId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_CREATED_AT" ON "break_glass_requests" ("createdAt")
    `);

    // Comments pour break_glass_requests
    await queryRunner.query(`
      COMMENT ON TABLE "break_glass_requests" IS 
      'Phase 4: Demandes d''accès break-glass (urgence médicale cross-tenant)'
    `);
    await queryRunner.query(`
      COMMENT ON COLUMN "break_glass_requests"."justification" IS 
      'Justification médicale obligatoire (min 20 caractères)'
    `);
    await queryRunner.query(`
      COMMENT ON COLUMN "break_glass_requests"."postIncidentReviewCompleted" IS 
      'Review post-incident requis sous 48h (compliance HIPAA)'
    `);

    // ========================================
    // TABLE: break_glass_sessions
    // ========================================
    await queryRunner.query(`
      CREATE TABLE "break_glass_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        
        -- LINKED REQUEST
        "requestId" uuid NOT NULL,
        
        -- STAFF
        "staffMembershipId" uuid NOT NULL,
        "originStructureId" int NOT NULL,
        
        -- TARGET
        "targetPatientId" int,
        "targetStructureId" int,
        
        -- SESSION STATUS
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "startedAt" timestamp NOT NULL DEFAULT now(),
        "expiresAt" timestamp NOT NULL,
        "endedAt" timestamp,
        "durationMinutes" int NOT NULL,
        
        -- ACTIVITY TRACKING
        "actionsCount" int NOT NULL DEFAULT 0,
        "lastActivityAt" timestamp,
        "accessedResources" jsonb,
        
        -- REVOCATION
        "revokedByMembershipId" uuid,
        "revokedAt" timestamp,
        "revocationReason" text,
        
        -- SECURITY METADATA
        "ipAddresses" jsonb,
        "userAgents" jsonb,
        "anomalyDetected" boolean NOT NULL DEFAULT false,
        "anomalyDescription" text,
        
        CONSTRAINT "PK_break_glass_sessions" PRIMARY KEY ("id")
      )
    `);

    // Indexes pour break_glass_sessions
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_SESSION_STATUS" ON "break_glass_sessions" ("status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_SESSION_STAFF" ON "break_glass_sessions" ("staffMembershipId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_SESSION_PATIENT" ON "break_glass_sessions" ("targetPatientId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_SESSION_EXPIRES_AT" ON "break_glass_sessions" ("expiresAt")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_BREAK_GLASS_SESSION_ACTIVE" ON "break_glass_sessions" ("status", "expiresAt")
    `);

    // Comments pour break_glass_sessions
    await queryRunner.query(`
      COMMENT ON TABLE "break_glass_sessions" IS 
      'Phase 4: Sessions break-glass actives (accès cross-tenant temporaire)'
    `);
    await queryRunner.query(`
      COMMENT ON COLUMN "break_glass_sessions"."accessedResources" IS 
      'Array JSONB des ressources consultées pendant la session (max 1000 entrées)'
    `);
    await queryRunner.query(`
      COMMENT ON COLUMN "break_glass_sessions"."anomalyDetected" IS 
      'Flag si anomalie détectée (IP multiples, accès anormal, etc.)'
    `);

    // ========================================
    // FOREIGN KEYS
    // ========================================

    // break_glass_requests → staff_membership (requester)
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests"
      ADD CONSTRAINT "FK_break_glass_requests_requester"
      FOREIGN KEY ("requesterMembershipId")
      REFERENCES "staff_membership"("id")
      ON DELETE CASCADE
    `);

    // break_glass_requests → users (requester structure)
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests"
      ADD CONSTRAINT "FK_break_glass_requests_requester_structure"
      FOREIGN KEY ("requesterStructureId")
      REFERENCES "user"("id")
      ON DELETE CASCADE
    `);

    // break_glass_requests → patient (target patient)
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests"
      ADD CONSTRAINT "FK_break_glass_requests_target_patient"
      FOREIGN KEY ("targetPatientId")
      REFERENCES "patient"("id")
      ON DELETE CASCADE
    `);

    // break_glass_requests → users (target structure)
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests"
      ADD CONSTRAINT "FK_break_glass_requests_target_structure"
      FOREIGN KEY ("targetStructureId")
      REFERENCES "user"("id")
      ON DELETE CASCADE
    `);

    // break_glass_requests → staff_membership (approver)
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests"
      ADD CONSTRAINT "FK_break_glass_requests_approver"
      FOREIGN KEY ("approvedByMembershipId")
      REFERENCES "staff_membership"("id")
      ON DELETE SET NULL
    `);

    // break_glass_requests → staff_membership (reviewer)
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests"
      ADD CONSTRAINT "FK_break_glass_requests_reviewer"
      FOREIGN KEY ("reviewedByMembershipId")
      REFERENCES "staff_membership"("id")
      ON DELETE SET NULL
    `);

    // break_glass_sessions → break_glass_requests
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions"
      ADD CONSTRAINT "FK_break_glass_sessions_request"
      FOREIGN KEY ("requestId")
      REFERENCES "break_glass_requests"("id")
      ON DELETE CASCADE
    `);

    // break_glass_sessions → staff_membership (staff)
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions"
      ADD CONSTRAINT "FK_break_glass_sessions_staff"
      FOREIGN KEY ("staffMembershipId")
      REFERENCES "staff_membership"("id")
      ON DELETE CASCADE
    `);

    // break_glass_sessions → users (origin structure)
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions"
      ADD CONSTRAINT "FK_break_glass_sessions_origin_structure"
      FOREIGN KEY ("originStructureId")
      REFERENCES "user"("id")
      ON DELETE CASCADE
    `);

    // break_glass_sessions → patient (target patient)
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions"
      ADD CONSTRAINT "FK_break_glass_sessions_target_patient"
      FOREIGN KEY ("targetPatientId")
      REFERENCES "patient"("id")
      ON DELETE CASCADE
    `);

    // break_glass_sessions → users (target structure)
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions"
      ADD CONSTRAINT "FK_break_glass_sessions_target_structure"
      FOREIGN KEY ("targetStructureId")
      REFERENCES "user"("id")
      ON DELETE CASCADE
    `);

    // break_glass_sessions → staff_membership (revoker)
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions"
      ADD CONSTRAINT "FK_break_glass_sessions_revoker"
      FOREIGN KEY ("revokedByMembershipId")
      REFERENCES "staff_membership"("id")
      ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign keys
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions" DROP CONSTRAINT "FK_break_glass_sessions_revoker"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions" DROP CONSTRAINT "FK_break_glass_sessions_target_structure"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions" DROP CONSTRAINT "FK_break_glass_sessions_target_patient"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions" DROP CONSTRAINT "FK_break_glass_sessions_origin_structure"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions" DROP CONSTRAINT "FK_break_glass_sessions_staff"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_sessions" DROP CONSTRAINT "FK_break_glass_sessions_request"
    `);

    await queryRunner.query(`
      ALTER TABLE "break_glass_requests" DROP CONSTRAINT "FK_break_glass_requests_reviewer"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests" DROP CONSTRAINT "FK_break_glass_requests_approver"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests" DROP CONSTRAINT "FK_break_glass_requests_target_structure"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests" DROP CONSTRAINT "FK_break_glass_requests_target_patient"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests" DROP CONSTRAINT "FK_break_glass_requests_requester_structure"
    `);
    await queryRunner.query(`
      ALTER TABLE "break_glass_requests" DROP CONSTRAINT "FK_break_glass_requests_requester"
    `);

    // Drop tables
    await queryRunner.query(`DROP TABLE "break_glass_sessions"`);
    await queryRunner.query(`DROP TABLE "break_glass_requests"`);
  }
}
