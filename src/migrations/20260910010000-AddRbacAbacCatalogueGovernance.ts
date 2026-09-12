import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🛡️ RBAC/ABAC v2 — Gestionnaires de pôle, capacités, audit des prix et ventes.
 *
 * Contenu :
 * 1. Nouveaux rôles (enum membership_role_role_enum)
 * 2. membership_capability (habilitations bornées)
 * 3. price_change_log (historique des prix/tarifs)
 * 4. sales_transaction + sales_transaction_line (traçabilité des ventes)
 */
export class AddRbacAbacCatalogueGovernance20260910010000
  implements MigrationInterface
{
  name = 'AddRbacAbacCatalogueGovernance20260910010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Nouveaux rôles
    const rolesToAdd = [
      'ADMIN_PHARMACIE',
      'ADMIN_LABO_IMAGERIE',
      'ADMIN_ACTES_CHIRURGICAUX',
      'TECHNICIEN_IMAGERIE',
    ];
    for (const role of rolesToAdd) {
      await queryRunner.query(
        `ALTER TYPE "membership_role_role_enum" ADD VALUE IF NOT EXISTS '${role}'`,
      );
    }

    // 2. Habilitations bornées
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "membership_capability" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "membership_id" uuid NOT NULL,
        "capability" varchar(64) NOT NULL,
        "scope" varchar(20) NOT NULL DEFAULT 'DEPARTMENT',
        "department_id" integer,
        "max_amount" numeric(14,2),
        "currency" varchar(3),
        "valid_from" timestamp NOT NULL,
        "valid_to" timestamp,
        "granted_by" uuid NOT NULL,
        "reason" text,
        "is_revoked" boolean NOT NULL DEFAULT false,
        "revoked_by" uuid,
        "revoked_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_membership_capability" PRIMARY KEY ("id"),
        CONSTRAINT "FK_capability_membership" FOREIGN KEY ("membership_id")
          REFERENCES "staff_membership"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CAPABILITY_MEMBERSHIP" ON "membership_capability" ("membership_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CAPABILITY_TYPE" ON "membership_capability" ("capability")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CAPABILITY_VALIDITY" ON "membership_capability" ("valid_from", "valid_to")`,
    );

    // 3. Historique des prix
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "price_change_log" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "structure_id" uuid NOT NULL,
        "domain" varchar(30) NOT NULL,
        "item_type" varchar(50) NOT NULL,
        "item_id" integer NOT NULL,
        "item_code" varchar(100),
        "field" varchar(20) NOT NULL,
        "old_value" numeric(14,2),
        "new_value" numeric(14,2),
        "currency" varchar(3),
        "changed_by_identity_id" uuid NOT NULL,
        "changed_by_membership_id" uuid,
        "capability_used" varchar(64),
        "reason" text,
        "effective_from" timestamp NOT NULL,
        "approved_by" uuid,
        "ip_address" inet,
        "correlation_id" varchar(36),
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_price_change_log" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_PRICE_LOG_ITEM"
      ON "price_change_log" ("structure_id", "domain", "item_type", "item_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_PRICE_LOG_ACTOR"
      ON "price_change_log" ("changed_by_identity_id", "created_at")
    `);

    // 4. Ventes
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sales_transaction" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "structure_id" uuid NOT NULL,
        "department_id" integer,
        "module" varchar(30) NOT NULL,
        "patient_id" integer,
        "sold_by_identity_id" uuid NOT NULL,
        "sold_by_membership_id" uuid,
        "cashier_identity_id" uuid,
        "facture_id" integer,
        "reference" varchar(100) NOT NULL,
        "currency" varchar(3) NOT NULL DEFAULT 'CDF',
        "gross_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "discount_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "net_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "cost_amount" numeric(14,2),
        "margin_amount" numeric(14,2),
        "payment_method" varchar(20),
        "status" varchar(20) NOT NULL DEFAULT 'CONFIRMED',
        "self_cashout" boolean NOT NULL DEFAULT false,
        "occurred_at" timestamp NOT NULL,
        "correlation_id" varchar(36),
        "audit_log_id" bigint,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_sales_transaction" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_sales_reference" UNIQUE ("structure_id", "reference")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_SALES_STRUCTURE_DATE" ON "sales_transaction" ("structure_id", "occurred_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_SALES_MODULE_DATE" ON "sales_transaction" ("module", "occurred_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_SALES_PATIENT" ON "sales_transaction" ("patient_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_SALES_SELLER" ON "sales_transaction" ("sold_by_identity_id", "occurred_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sales_transaction_line" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "transaction_id" uuid NOT NULL,
        "item_type" varchar(20) NOT NULL,
        "item_id" integer,
        "item_code" varchar(100),
        "item_label" varchar(255) NOT NULL,
        "quantity" numeric(12,3) NOT NULL DEFAULT 1,
        "unit_price" numeric(14,2) NOT NULL,
        "unit_cost" numeric(14,2),
        "tva_rate" numeric(5,2),
        "total_amount" numeric(14,2) NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_sales_transaction_line" PRIMARY KEY ("id"),
        CONSTRAINT "FK_sales_line_transaction" FOREIGN KEY ("transaction_id")
          REFERENCES "sales_transaction"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_SALES_LINE_TRANSACTION" ON "sales_transaction_line" ("transaction_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_SALES_LINE_ITEM" ON "sales_transaction_line" ("item_type", "item_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "sales_transaction_line"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sales_transaction"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "price_change_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "membership_capability"`);
    // Les valeurs ajoutées à l'enum ne peuvent pas être retirées facilement.
  }
}
