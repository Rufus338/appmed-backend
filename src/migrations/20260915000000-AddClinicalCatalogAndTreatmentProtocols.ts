import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 📋 Catalogue des plaintes/symptômes + 💊 Protocoles thérapeutiques.
 *
 * Contenu :
 * 1. catalogue_plainte (global userId = NULL + structure)
 * 2. treatment_protocol (global + structure)
 * 3. treatment_protocol_item (référence medicament, sans duplication)
 * 4. Snapshot protocole sur ordonnance (protocol_id / protocol_version / protocol_snapshot)
 * 5. Extension pg_trgm + index GIN sur les colonnes normalisées de recherche
 *
 * ⚠️ `synchronize` est désactivé : toute la structure est créée ici.
 * L'extension pg_trgm peut être refusée selon les privilèges : on retombe alors
 * proprement sur une recherche ILIKE (sans index trigram).
 */
export class AddClinicalCatalogAndTreatmentProtocols20260915000000
  implements MigrationInterface
{
  name = 'AddClinicalCatalogAndTreatmentProtocols20260915000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // =========================================================
    // 1. Catalogue des plaintes / symptômes
    // =========================================================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "catalogue_plainte" (
        "id" SERIAL NOT NULL,
        "code" varchar(80),
        "label" varchar(255) NOT NULL,
        "label_normalise" varchar(255) NOT NULL,
        "synonymes" jsonb,
        "categorie" varchar(100),
        "search_index" text NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "ordre" integer NOT NULL DEFAULT 0,
        "usage_count" integer NOT NULL DEFAULT 0,
        "is_system" boolean NOT NULL DEFAULT false,
        "userId" integer,
        "createdByMembershipId" uuid,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_catalogue_plainte" PRIMARY KEY ("id"),
        CONSTRAINT "FK_catalogue_plainte_user" FOREIGN KEY ("userId")
          REFERENCES "user"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_catalogue_plainte_tenant_active" ON "catalogue_plainte" ("userId", "is_active")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_catalogue_plainte_categorie" ON "catalogue_plainte" ("categorie")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_catalogue_plainte_systeme" ON "catalogue_plainte" ("is_system", "is_active")`,
    );

    // =========================================================
    // 2. Protocoles thérapeutiques
    // =========================================================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "treatment_protocol" (
        "id" SERIAL NOT NULL,
        "code" varchar(100),
        "nom" varchar(255) NOT NULL,
        "indication" varchar(500),
        "categorie" varchar(100),
        "description" text,
        "version" integer NOT NULL DEFAULT 1,
        "is_active" boolean NOT NULL DEFAULT true,
        "is_system" boolean NOT NULL DEFAULT false,
        "search_index" text NOT NULL,
        "createdByMembershipId" uuid,
        "userId" integer,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_treatment_protocol" PRIMARY KEY ("id"),
        CONSTRAINT "FK_treatment_protocol_user" FOREIGN KEY ("userId")
          REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_treatment_protocol_membership" FOREIGN KEY ("createdByMembershipId")
          REFERENCES "staff_membership"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_tenant_active" ON "treatment_protocol" ("userId", "is_active")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_categorie" ON "treatment_protocol" ("categorie")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_systeme" ON "treatment_protocol" ("is_system", "is_active")`,
    );

    // =========================================================
    // 3. Lignes de protocole (médicaments existants, non dupliqués)
    // =========================================================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "treatment_protocol_item" (
        "id" SERIAL NOT NULL,
        "protocolId" integer NOT NULL,
        "medicamentId" integer,
        "nom_medicament_snapshot" varchar(200) NOT NULL,
        "forme" varchar(50),
        "ordre" integer NOT NULL DEFAULT 0,
        "dose" varchar(100),
        "dose_unite" varchar(50),
        "voie_administration" varchar(50),
        "frequence" varchar(100),
        "duree" varchar(100),
        "duree_unite" varchar(50),
        "quantite" integer,
        "instructions" text,
        "createdAt" timestamp NOT NULL DEFAULT now(),
        "updatedAt" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_treatment_protocol_item" PRIMARY KEY ("id"),
        CONSTRAINT "FK_treatment_protocol_item_protocol" FOREIGN KEY ("protocolId")
          REFERENCES "treatment_protocol"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_treatment_protocol_item_medicament" FOREIGN KEY ("medicamentId")
          REFERENCES "medicament"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_item_protocol" ON "treatment_protocol_item" ("protocolId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_item_medicament" ON "treatment_protocol_item" ("medicamentId")`,
    );

    // =========================================================
    // 4. Snapshot du protocole appliqué sur l'ordonnance
    // =========================================================
    await queryRunner.query(
      `ALTER TABLE "ordonnance" ADD COLUMN IF NOT EXISTS "protocol_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "ordonnance" ADD COLUMN IF NOT EXISTS "protocol_version" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "ordonnance" ADD COLUMN IF NOT EXISTS "protocol_snapshot" jsonb`,
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'FK_ordonnance_treatment_protocol'
        ) THEN
          ALTER TABLE "ordonnance"
            ADD CONSTRAINT "FK_ordonnance_treatment_protocol"
            FOREIGN KEY ("protocol_id") REFERENCES "treatment_protocol"("id")
            ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    // =========================================================
    // 5. Recherche rapide (pg_trgm) — fallback ILIKE si indisponible
    // =========================================================
    let trigramDisponible = false;
    try {
      await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
      trigramDisponible = true;
    } catch {
      trigramDisponible = false;
    }

    if (trigramDisponible) {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_catalogue_plainte_search_trgm" ON "catalogue_plainte" USING gin ("search_index" gin_trgm_ops)`,
      );
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_treatment_protocol_search_trgm" ON "treatment_protocol" USING gin ("search_index" gin_trgm_ops)`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ordonnance" DROP CONSTRAINT IF EXISTS "FK_ordonnance_treatment_protocol"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ordonnance" DROP COLUMN IF EXISTS "protocol_snapshot"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ordonnance" DROP COLUMN IF EXISTS "protocol_version"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ordonnance" DROP COLUMN IF EXISTS "protocol_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "treatment_protocol_item"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "treatment_protocol"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "catalogue_plainte"`);
  }
}
