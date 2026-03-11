import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

/**
 * Migration: Migration de Hospitalization vers StaffMembership (UUID)
 * 
 * OBJECTIFS:
 * - Remplacer responsibleDoctorId (number) par responsibleDoctorMembershipId (UUID)
 * - Remplacer createdByStaffId (number) par createdByMembershipId (UUID)
 * - Migrer les données existantes via staff_identity_mapping
 * 
 * DATE: 23/01/2026
 */
export class MigrateHospitalizationToMembershipId1737700000000 implements MigrationInterface {
  name = 'MigrateHospitalizationToMembershipId1737700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = async (table: string, column: string) => {
      try {
        return await queryRunner.hasColumn(table, column);
      } catch {
        return false;
      }
    };

    const scalarCount = async (sql: string): Promise<number> => {
      const res = await queryRunner.query(sql);
      const raw = res?.[0]?.c ?? res?.[0]?.count ?? res?.[0]?.COUNT ?? 0;
      const n = typeof raw === 'string' ? parseInt(raw, 10) : Number(raw);
      return Number.isFinite(n) ? n : 0;
    };

    // ============================================
    // ÉTAPE 1: Ajouter les nouvelles colonnes (UUID, nullable temporairement)
    // ============================================
    
    // 1.1. Ajouter responsibleDoctorMembershipId
    if (!(await hasColumn('hospitalization', 'responsibleDoctorMembershipId'))) {
      await queryRunner.addColumn(
        'hospitalization',
        new TableColumn({
          name: 'responsibleDoctorMembershipId',
          type: 'uuid',
          isNullable: true, // Temporairement nullable pour la migration
        }),
      );
    }

    // 1.2. Ajouter createdByMembershipId
    if (!(await hasColumn('hospitalization', 'createdByMembershipId'))) {
      await queryRunner.addColumn(
        'hospitalization',
        new TableColumn({
          name: 'createdByMembershipId',
          type: 'uuid',
          isNullable: true, // Temporairement nullable pour la migration
        }),
      );
    }

    // ============================================
    // ÉTAPE 2: Migrer les données existantes
    // ============================================
    
    // 2.1. Migrer responsibleDoctorId → responsibleDoctorMembershipId
    await queryRunner.query(`
      UPDATE hospitalization h
      SET "responsibleDoctorMembershipId" = sim.membership_id
      FROM staff_identity_mapping sim
      WHERE h."responsibleDoctorId" = sim.legacy_staff_id
        AND sim.membership_id IS NOT NULL
        AND h."responsibleDoctorId" IS NOT NULL;
    `);

    // 2.2. Migrer createdByStaffId → createdByMembershipId
    await queryRunner.query(`
      UPDATE hospitalization h
      SET "createdByMembershipId" = sim.membership_id
      FROM staff_identity_mapping sim
      WHERE h."createdByStaffId" = sim.legacy_staff_id
        AND sim.membership_id IS NOT NULL
        AND h."createdByStaffId" IS NOT NULL;
    `);

    // ============================================
    // ÉTAPE 3: Supprimer les anciennes contraintes de clé étrangère
    // ============================================
    
    // 3.1. Supprimer la FK responsibleDoctorId → staff
    try {
      await queryRunner.query(`
        ALTER TABLE hospitalization 
        DROP CONSTRAINT IF EXISTS "FK_hospitalization_responsibleDoctor";
      `);
    } catch (error) {
      console.warn('FK responsibleDoctorId non trouvée, continuation...');
    }

    // ============================================
    // ÉTAPE 4: Supprimer les anciennes colonnes
    // ============================================

    // IMPORTANT:
    // - On ne supprime une colonne legacy que si on n'a pas de données "non mappées"
    //   (sinon on perd l'information).
    const unmappedResponsibleDoctor = await scalarCount(`
      SELECT COUNT(*)::int AS c
      FROM hospitalization
      WHERE "responsibleDoctorId" IS NOT NULL
        AND "responsibleDoctorMembershipId" IS NULL;
    `);

    const unmappedCreatedBy = await scalarCount(`
      SELECT COUNT(*)::int AS c
      FROM hospitalization
      WHERE "createdByStaffId" IS NOT NULL
        AND "createdByMembershipId" IS NULL;
    `);

    if (unmappedResponsibleDoctor === 0) {
      try {
        await queryRunner.dropColumn('hospitalization', 'responsibleDoctorId');
      } catch (e) {
        console.warn('Drop responsibleDoctorId échoué (peut-être déjà supprimé)');
      }
    } else {
      console.warn(
        `responsibleDoctorId: ${unmappedResponsibleDoctor} lignes non mappées (colonne legacy conservée)`,
      );
    }

    if (unmappedCreatedBy === 0) {
      try {
        await queryRunner.dropColumn('hospitalization', 'createdByStaffId');
      } catch (e) {
        console.warn('Drop createdByStaffId échoué (peut-être déjà supprimé)');
      }
    } else {
      console.warn(
        `createdByStaffId: ${unmappedCreatedBy} lignes non mappées (colonne legacy conservée)`,
      );
    }

    // ============================================
    // ÉTAPE 5: Rendre les nouvelles colonnes NOT NULL (après migration)
    // ============================================
    
    // 5.1. Rendre responsibleDoctorMembershipId NOT NULL (obligatoire)
    const missingResponsibleDoctorMembership = await scalarCount(`
      SELECT COUNT(*)::int AS c
      FROM hospitalization
      WHERE "responsibleDoctorMembershipId" IS NULL;
    `);

    if (missingResponsibleDoctorMembership === 0) {
      await queryRunner.query(`
        ALTER TABLE hospitalization 
        ALTER COLUMN "responsibleDoctorMembershipId" SET NOT NULL;
      `);
    } else {
      console.warn(
        `responsibleDoctorMembershipId contient ${missingResponsibleDoctorMembership} valeurs NULL (NOT NULL ignoré)`,
      );
    }

    // 5.2. createdByMembershipId était historiquement nullable (createdByStaffId nullable),
    // donc on NE force PAS le NOT NULL pour éviter de casser les données existantes.

    // ============================================
    // ÉTAPE 6: Créer les nouvelles contraintes de clé étrangère
    // ============================================
    
    // 6.1. FK responsibleDoctorMembershipId → staff_membership
    try {
      await queryRunner.createForeignKey(
        'hospitalization',
        new TableForeignKey({
          columnNames: ['responsibleDoctorMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT', // Empêcher la suppression si des hospitalisations existent
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK responsibleDoctorMembershipId existe déjà, continuation...');
    }

    // 6.2. FK createdByMembershipId → staff_membership
    try {
      await queryRunner.createForeignKey(
        'hospitalization',
        new TableForeignKey({
          columnNames: ['createdByMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL', // createdBy peut être inconnu / non migré
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK createdByMembershipId existe déjà, continuation...');
    }

    // ============================================
    // ÉTAPE 7: Créer les index pour performance
    // ============================================
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_hospitalization_responsibleDoctorMembershipId" 
      ON hospitalization ("responsibleDoctorMembershipId");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_hospitalization_createdByMembershipId" 
      ON hospitalization ("createdByMembershipId");
    `);

    console.log('✅ Migration MigrateHospitalizationToMembershipId terminée');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback dans l'ordre inverse

    // 1. Supprimer les index
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_hospitalization_createdByMembershipId";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_hospitalization_responsibleDoctorMembershipId";`);

    // 2. Supprimer les FK
    try {
      await queryRunner.query(`
        ALTER TABLE hospitalization 
        DROP CONSTRAINT IF EXISTS "FK_hospitalization_createdByMembershipId";
      `);
    } catch (error) {
      console.warn('FK createdByMembershipId non trouvée');
    }

    try {
      await queryRunner.query(`
        ALTER TABLE hospitalization 
        DROP CONSTRAINT IF EXISTS "FK_hospitalization_responsibleDoctorMembershipId";
      `);
    } catch (error) {
      console.warn('FK responsibleDoctorMembershipId non trouvée');
    }

    // 3. Ajouter les anciennes colonnes
    await queryRunner.addColumn(
      'hospitalization',
      new TableColumn({
        name: 'responsibleDoctorId',
        type: 'integer',
        isNullable: false,
      }),
    );

    await queryRunner.addColumn(
      'hospitalization',
      new TableColumn({
        name: 'createdByStaffId',
        type: 'integer',
        isNullable: true,
      }),
    );

    // 4. Migrer les données en sens inverse (membershipId → legacy staffId)
    await queryRunner.query(`
      UPDATE hospitalization h
      SET "responsibleDoctorId" = sim.legacy_staff_id
      FROM staff_identity_mapping sim
      WHERE h."responsibleDoctorMembershipId" = sim.membership_id
        AND h."responsibleDoctorMembershipId" IS NOT NULL;
    `);

    await queryRunner.query(`
      UPDATE hospitalization h
      SET "createdByStaffId" = sim.legacy_staff_id
      FROM staff_identity_mapping sim
      WHERE h."createdByMembershipId" = sim.membership_id
        AND h."createdByMembershipId" IS NOT NULL;
    `);

    // 5. Recréer la FK responsibleDoctorId → staff
    await queryRunner.createForeignKey(
      'hospitalization',
      new TableForeignKey({
        columnNames: ['responsibleDoctorId'],
        referencedTableName: 'staff',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      }),
    );

    // 6. Supprimer les nouvelles colonnes
    await queryRunner.dropColumn('hospitalization', 'createdByMembershipId');
    await queryRunner.dropColumn('hospitalization', 'responsibleDoctorMembershipId');

    console.log('✅ Rollback MigrateHospitalizationToMembershipId terminé');
  }
}
