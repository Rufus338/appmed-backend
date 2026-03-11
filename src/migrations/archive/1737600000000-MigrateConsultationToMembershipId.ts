import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

/**
 * Migration: Migration de Consultation vers StaffMembership (UUID)
 * 
 * OBJECTIFS:
 * - Remplacer medecinId (number) par medecinMembershipId (UUID)
 * - Remplacer createdByStaffId (number) par createdByMembershipId (UUID)
 * - Migrer les données existantes via staff_identity_mapping
 * 
 * DATE: 23/01/2026
 */
export class MigrateConsultationToMembershipId1737600000000 implements MigrationInterface {
  name = 'MigrateConsultationToMembershipId1737600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dbType = queryRunner.connection.options.type;

    // ============================================
    // ÉTAPE 1: Ajouter les nouvelles colonnes (UUID, nullable temporairement)
    // ============================================
    
    // 1.1. Ajouter medecinMembershipId
    await queryRunner.addColumn(
      'consultation',
      new TableColumn({
        name: 'medecinMembershipId',
        type: 'uuid',
        isNullable: true, // Temporairement nullable pour la migration
      }),
    );

    // 1.2. Ajouter createdByMembershipId
    await queryRunner.addColumn(
      'consultation',
      new TableColumn({
        name: 'createdByMembershipId',
        type: 'uuid',
        isNullable: true, // Temporairement nullable pour la migration
      }),
    );

    // ============================================
    // ÉTAPE 2: Migrer les données existantes
    // ============================================
    
    // 2.1. Migrer medecinId → medecinMembershipId
    // Utiliser staff_identity_mapping pour convertir legacy staff ID → membership ID
    await queryRunner.query(`
      UPDATE consultation c
      SET "medecinMembershipId" = sim.membership_id
      FROM staff_identity_mapping sim
      WHERE c."medecinId" = sim.legacy_staff_id
        AND sim.fully_migrated = true
        AND c."medecinId" IS NOT NULL;
    `);

    // 2.2. Migrer createdByStaffId → createdByMembershipId
    await queryRunner.query(`
      UPDATE consultation c
      SET "createdByMembershipId" = sim.membership_id
      FROM staff_identity_mapping sim
      WHERE c."createdByStaffId" = sim.legacy_staff_id
        AND sim.fully_migrated = true
        AND c."createdByStaffId" IS NOT NULL;
    `);

    // ============================================
    // ÉTAPE 3: Supprimer les anciennes contraintes de clé étrangère
    // ============================================
    
    // 3.1. Supprimer la FK medecinId → staff
    try {
      await queryRunner.query(`
        ALTER TABLE consultation 
        DROP CONSTRAINT IF EXISTS "FK_consultation_medecin";
      `);
    } catch (error) {
      // La contrainte peut avoir un nom différent, essayer d'autres variantes
      console.warn('FK medecinId non trouvée, continuation...');
    }

    // ============================================
    // ÉTAPE 4: Supprimer les anciennes colonnes
    // ============================================
    
    await queryRunner.dropColumn('consultation', 'medecinId');
    await queryRunner.dropColumn('consultation', 'createdByStaffId');

    // ============================================
    // ÉTAPE 5: Rendre les nouvelles colonnes NOT NULL (après migration)
    // ============================================
    
    // 5.1. Rendre medecinMembershipId NOT NULL (sauf si vraiment nécessaire de garder nullable)
    // Note: On garde nullable car medecin peut être optionnel dans certains cas
    // Si vous voulez le rendre NOT NULL, décommentez:
    // await queryRunner.query(`
    //   ALTER TABLE consultation 
    //   ALTER COLUMN "medecinMembershipId" SET NOT NULL;
    // `);

    // 5.2. Rendre createdByMembershipId NOT NULL (obligatoire)
    await queryRunner.query(`
      ALTER TABLE consultation 
      ALTER COLUMN "createdByMembershipId" SET NOT NULL;
    `);

    // ============================================
    // ÉTAPE 6: Créer les nouvelles contraintes de clé étrangère
    // ============================================
    
    // 6.1. FK medecinMembershipId → staff_membership
    await queryRunner.createForeignKey(
      'consultation',
      new TableForeignKey({
        columnNames: ['medecinMembershipId'],
        referencedTableName: 'staff_membership',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL', // Si le membership est supprimé, mettre à NULL
        onUpdate: 'CASCADE',
      }),
    );

    // 6.2. FK createdByMembershipId → staff_membership
    await queryRunner.createForeignKey(
      'consultation',
      new TableForeignKey({
        columnNames: ['createdByMembershipId'],
        referencedTableName: 'staff_membership',
        referencedColumnNames: ['id'],
        onDelete: 'RESTRICT', // Empêcher la suppression si des consultations existent
        onUpdate: 'CASCADE',
      }),
    );

    // ============================================
    // ÉTAPE 7: Créer les index pour performance
    // ============================================
    
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_consultation_medecinMembershipId" 
      ON consultation ("medecinMembershipId");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_consultation_createdByMembershipId" 
      ON consultation ("createdByMembershipId");
    `);

    console.log('✅ Migration MigrateConsultationToMembershipId terminée');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback dans l'ordre inverse

    // 1. Supprimer les index
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_consultation_createdByMembershipId";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_consultation_medecinMembershipId";`);

    // 2. Supprimer les FK
    try {
      await queryRunner.query(`
        ALTER TABLE consultation 
        DROP CONSTRAINT IF EXISTS "FK_consultation_createdByMembershipId";
      `);
    } catch (error) {
      console.warn('FK createdByMembershipId non trouvée');
    }

    try {
      await queryRunner.query(`
        ALTER TABLE consultation 
        DROP CONSTRAINT IF EXISTS "FK_consultation_medecinMembershipId";
      `);
    } catch (error) {
      console.warn('FK medecinMembershipId non trouvée');
    }

    // 3. Ajouter les anciennes colonnes
    await queryRunner.addColumn(
      'consultation',
      new TableColumn({
        name: 'medecinId',
        type: 'integer',
        isNullable: true,
      }),
    );

    await queryRunner.addColumn(
      'consultation',
      new TableColumn({
        name: 'createdByStaffId',
        type: 'integer',
        isNullable: false,
      }),
    );

    // 4. Migrer les données en sens inverse (membershipId → legacy staffId)
    await queryRunner.query(`
      UPDATE consultation c
      SET "medecinId" = sim.legacy_staff_id
      FROM staff_identity_mapping sim
      WHERE c."medecinMembershipId" = sim.membership_id
        AND c."medecinMembershipId" IS NOT NULL;
    `);

    await queryRunner.query(`
      UPDATE consultation c
      SET "createdByStaffId" = sim.legacy_staff_id
      FROM staff_identity_mapping sim
      WHERE c."createdByMembershipId" = sim.membership_id
        AND c."createdByMembershipId" IS NOT NULL;
    `);

    // 5. Recréer la FK medecinId → staff
    await queryRunner.createForeignKey(
      'consultation',
      new TableForeignKey({
        columnNames: ['medecinId'],
        referencedTableName: 'staff',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      }),
    );

    // 6. Supprimer les nouvelles colonnes
    await queryRunner.dropColumn('consultation', 'createdByMembershipId');
    await queryRunner.dropColumn('consultation', 'medecinMembershipId');

    console.log('✅ Rollback MigrateConsultationToMembershipId terminé');
  }
}
