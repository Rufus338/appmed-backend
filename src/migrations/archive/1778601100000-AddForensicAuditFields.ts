import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration Phase 2 — Immutable Forensic Audit Logs
 * 
 * Ajoute les champs nécessaires pour créer un hash chain cryptographique
 * rendant les audit logs forensic-grade et tamper-evident.
 * 
 * Architecture:
 * - sequenceNumber: Numéro de séquence global monotone
 * - previousHash: Hash du log précédent (null pour le premier)
 * - currentHash: Hash de ce log (contenu + previousHash)
 * - signature: Signature HMAC du currentHash
 * - chainId: Identifiant de la chaîne (permet des chaînes multiples)
 * - isChainStart: Flag indiquant le premier log d'une chaîne
 * 
 * Toute modification ou suppression casse la chaîne et sera détectable.
 */
export class AddForensicAuditFields1778601100000 implements MigrationInterface {
  name = 'AddForensicAuditFields1778601100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Créer la séquence si elle n'existe pas déjà
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS audit_logs_sequence_number_seq;
    `);

    // Ajouter le champ sequenceNumber (monotone, unique)
    await queryRunner.query(`
      ALTER TABLE "audit_logs"
      ADD COLUMN "sequence_number" BIGINT UNIQUE NOT NULL DEFAULT nextval('audit_logs_sequence_number_seq')
    `);

    // Ajouter les champs de hash chain
    await queryRunner.query(`
      ALTER TABLE "audit_logs"
      ADD COLUMN "previous_hash" VARCHAR(128) NULL,
      ADD COLUMN "current_hash" VARCHAR(128) NULL UNIQUE,
      ADD COLUMN "signature" VARCHAR(256) NULL,
      ADD COLUMN "chain_id" VARCHAR(64) NOT NULL DEFAULT 'main-chain',
      ADD COLUMN "is_chain_start" BOOLEAN NOT NULL DEFAULT false
    `);

    // Créer des index pour les requêtes de vérification
    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_sequence_number" ON "audit_logs" ("sequence_number");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_chain_id_sequence" ON "audit_logs" ("chain_id", "sequence_number");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_audit_logs_current_hash" ON "audit_logs" ("current_hash");
    `);

    // Ajouter un commentaire sur la table pour documenter le système forensic
    await queryRunner.query(`
      COMMENT ON TABLE "audit_logs" IS 'Forensic-grade audit logs with cryptographic hash chain. Tampering with any log will break the chain integrity.';
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "audit_logs"."sequence_number" IS 'Monotonically increasing sequence number for chain ordering';
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "audit_logs"."previous_hash" IS 'SHA-256 hash of the previous audit log in the chain';
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "audit_logs"."current_hash" IS 'SHA-256 hash of this audit log (content + previousHash)';
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "audit_logs"."signature" IS 'HMAC-SHA256 signature of currentHash for authenticity verification';
    `);

    await queryRunner.query(`
      COMMENT ON COLUMN "audit_logs"."chain_id" IS 'Identifier for the hash chain (allows multiple independent chains)';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Supprimer les index
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_audit_logs_current_hash";
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_audit_logs_chain_id_sequence";
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_audit_logs_sequence_number";
    `);

    // Supprimer les colonnes
    await queryRunner.query(`
      ALTER TABLE "audit_logs"
      DROP COLUMN IF EXISTS "is_chain_start",
      DROP COLUMN IF EXISTS "chain_id",
      DROP COLUMN IF EXISTS "signature",
      DROP COLUMN IF EXISTS "current_hash",
      DROP COLUMN IF EXISTS "previous_hash",
      DROP COLUMN IF EXISTS "sequence_number"
    `);

    // Supprimer la séquence
    await queryRunner.query(`
      DROP SEQUENCE IF EXISTS audit_logs_sequence_number_seq;
    `);
  }
}
