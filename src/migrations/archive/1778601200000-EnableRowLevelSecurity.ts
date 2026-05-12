import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration Phase 3 — PostgreSQL Row Level Security (RLS)
 * 
 * Active les RLS policies pour garantir l'isolation multi-tenant au niveau DB.
 * Même si le backend est compromis, PostgreSQL continuera à filtrer les données.
 * 
 * Architecture:
 * - SET LOCAL app.current_tenant_id = {userId} dans chaque transaction
 * - RLS policies filtrent automatiquement WHERE user_id = current_setting('app.current_tenant_id')::int
 * - Fail-closed: Si current_tenant_id n'est pas set, les policies rejettent l'accès
 * 
 * Tables protégées (Phase 3A — Core PHI entities):
 * - patient
 * - consultation
 * - examens
 * - ordonnance
 * - hospitalization
 * - audit_logs (protection additionnelle)
 * 
 * Note: D'autres tables (notifications, files, etc.) seront ajoutées en Phase 3B.
 */
export class EnableRowLevelSecurity1778601200000 implements MigrationInterface {
  name = 'EnableRowLevelSecurity1778601200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ========================================
    // ÉTAPE 1: Créer le rôle applicatif RLS
    // ========================================
    
    // Créer un rôle dédié pour l'application (si pas déjà existant)
    // En production, l'application se connectera avec ce rôle au lieu du superuser
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mediqora_app') THEN
          CREATE ROLE mediqora_app WITH LOGIN PASSWORD 'change-me-in-production';
        END IF;
      END
      $$;
    `);

    // Donner les permissions nécessaires au rôle app
    await queryRunner.query(`
      GRANT CONNECT ON DATABASE neondb TO mediqora_app;
    `);

    await queryRunner.query(`
      GRANT USAGE ON SCHEMA public TO mediqora_app;
    `);

    await queryRunner.query(`
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mediqora_app;
    `);

    await queryRunner.query(`
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mediqora_app;
    `);

    // ========================================
    // ÉTAPE 2: Activer RLS sur les tables PHI
    // ========================================

    // Patient
    await queryRunner.query(`ALTER TABLE "patient" ENABLE ROW LEVEL SECURITY;`);

    // Consultation
    await queryRunner.query(`ALTER TABLE "consultation" ENABLE ROW LEVEL SECURITY;`);

    // Examen
    await queryRunner.query(`ALTER TABLE "examens" ENABLE ROW LEVEL SECURITY;`);

    // Ordonnance
    await queryRunner.query(`ALTER TABLE "ordonnance" ENABLE ROW LEVEL SECURITY;`);

    // Hospitalization
    await queryRunner.query(`ALTER TABLE "hospitalization" ENABLE ROW LEVEL SECURITY;`);

    // Audit Logs (protection additionnelle)
    await queryRunner.query(`ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;`);

    // ========================================
    // ÉTAPE 3: Créer les RLS policies
    // ========================================

    // === PATIENT POLICIES ===
    await queryRunner.query(`
      CREATE POLICY tenant_isolation_policy ON "patient"
      FOR ALL
      TO mediqora_app
      USING (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      )
      WITH CHECK (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      );
    `);

    // === CONSULTATION POLICIES ===
    await queryRunner.query(`
      CREATE POLICY tenant_isolation_policy ON "consultation"
      FOR ALL
      TO mediqora_app
      USING (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      )
      WITH CHECK (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      );
    `);

    // === EXAMEN POLICIES ===
    await queryRunner.query(`
      CREATE POLICY tenant_isolation_policy ON "examens"
      FOR ALL
      TO mediqora_app
      USING (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      )
      WITH CHECK (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      );
    `);

    // === ORDONNANCE POLICIES ===
    await queryRunner.query(`
      CREATE POLICY tenant_isolation_policy ON "ordonnance"
      FOR ALL
      TO mediqora_app
      USING (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      )
      WITH CHECK (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      );
    `);

    // === HOSPITALIZATION POLICIES ===
    // Note: hospitalization a une relation ManyToOne(() => User) 
    // TypeORM génère automatiquement une colonne "userId"
    await queryRunner.query(`
      CREATE POLICY tenant_isolation_policy ON "hospitalization"
      FOR ALL
      TO mediqora_app
      USING (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      )
      WITH CHECK (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
      );
    `);

    // === AUDIT_LOGS POLICIES ===
    // Pour audit_logs, on utilise userId (car il peut être NULL pour certains logs système)
    // On permet la lecture même si userId est NULL (logs système), mais l'écriture nécessite un tenant
    await queryRunner.query(`
      CREATE POLICY tenant_read_policy ON "audit_logs"
      FOR SELECT
      TO mediqora_app
      USING (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
        OR "userId" IS NULL
      );
    `);

    await queryRunner.query(`
      CREATE POLICY tenant_write_policy ON "audit_logs"
      FOR INSERT
      TO mediqora_app
      WITH CHECK (
        "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
        OR "userId" IS NULL
      );
    `);

    // Audit logs sont append-only, pas de UPDATE/DELETE policy (Phase 2 enforcement)

    // ========================================
    // ÉTAPE 4: Policy pour superuser bypass
    // ========================================

    // Le superuser doit pouvoir bypasser les RLS pour les opérations de maintenance
    // Ceci est activé par défaut avec FORCE ROW LEVEL SECURITY si nécessaire

    // Pour activer FORCE RLS (même pour les superusers), décommenter:
    // await queryRunner.query(`ALTER TABLE "patient" FORCE ROW LEVEL SECURITY;`);
    // await queryRunner.query(`ALTER TABLE "consultation" FORCE ROW LEVEL SECURITY;`);
    // etc.

    // ========================================
    // DOCUMENTATION
    // ========================================

    await queryRunner.query(`
      COMMENT ON TABLE "patient" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
    `);

    await queryRunner.query(`
      COMMENT ON TABLE "consultation" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
    `);

    await queryRunner.query(`
      COMMENT ON TABLE "examens" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
    `);

    await queryRunner.query(`
      COMMENT ON TABLE "ordonnance" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
    `);

    await queryRunner.query(`
      COMMENT ON TABLE "hospitalization" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
    `);

    await queryRunner.query(`
      COMMENT ON TABLE "audit_logs" IS 'RLS enabled: Protected by tenant-aware policies, append-only enforcement';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ========================================
    // ROLLBACK: Supprimer les policies et désactiver RLS
    // ========================================

    // Supprimer les policies
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_isolation_policy ON "patient";`);
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_isolation_policy ON "consultation";`);
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_isolation_policy ON "examens";`);
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_isolation_policy ON "ordonnance";`);
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_isolation_policy ON "hospitalization";`);
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_read_policy ON "audit_logs";`);
    await queryRunner.query(`DROP POLICY IF EXISTS tenant_write_policy ON "audit_logs";`);

    // Désactiver RLS
    await queryRunner.query(`ALTER TABLE "patient" DISABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE "consultation" DISABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE "examens" DISABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE "ordonnance" DISABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE "hospitalization" DISABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE "audit_logs" DISABLE ROW LEVEL SECURITY;`);

    // Note: On ne supprime pas le rôle mediqora_app car il peut être utilisé ailleurs
    // Si vraiment nécessaire:
    // await queryRunner.query(`DROP ROLE IF EXISTS mediqora_app;`);
  }
}
