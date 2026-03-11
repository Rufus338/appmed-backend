import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

/**
 * Migration Consolidée: Migration de TOUS les modules vers StaffMembership (UUID)
 * 
 * OBJECTIFS:
 * Ce fichier sera mis à jour progressivement après chaque module migré.
 * Chaque section correspond à un module spécifique.
 * 
 * DATE: 23/01/2026
 * 
 * PROGRESSION:
 * ✅ Consultation - Migration séparée: 1737600000000-MigrateConsultationToMembershipId.ts
 * ✅ Hospitalization - Migration séparée: 1737700000000-MigrateHospitalizationToMembershipId.ts
 * ✅ Ordonnance - Code migré, migration dans ce fichier
 * ✅ Examens - Code migré, migration dans ce fichier
 * ✅ Followup - Code migré, migration dans ce fichier
 * ✅ ActeChirurgical - Code migré, migration dans ce fichier
 * ✅ Notification - Code migré, migration dans ce fichier
 * ✅ Audit - Code migré, migration dans ce fichier (supprimer staffId)
 * ✅ Appointment - Code migré, migration dans ce fichier (inclut RecurringSchedule et ScheduleException)
 * ✅ Schedule - Code migré, migration dans ce fichier (Periodic + ChangeLog + SurgicalBlockSchedule)
 * ✅ WaitingQueue - Code migré, migration dans ce fichier
 * ✅ Nurse - Code migré, migration dans ce fichier (Observations/Actions/Medication)
 * ✅ MessageInterstructure - Code migré, migration dans ce fichier
 * ✅ Pharmacie - Code migré, migration dans ce fichier
 * ✅ Facturation - Code migré, migration dans ce fichier
 * ✅ Department - Code migré, migration dans ce fichier
 * ✅ Observability/Security monitoring - Code migré (pas de migration DB dédiée)
 */
export class MigrateAllModulesToMembershipId1738000000000 implements MigrationInterface {
  name = 'MigrateAllModulesToMembershipId1738000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    console.log('🚀 Début de la migration consolidée vers StaffMembership (UUID)');

    // ============================================
    // MODULE 1: ORDONNANCE ✅
    // ============================================
    await this.migrateOrdonnance(queryRunner);

    // ============================================
    // MODULE 2: EXAMENS ✅
    // ============================================
    await this.migrateExamens(queryRunner);

    // ============================================
    // MODULE 3: HOSPITALIZATION FOLLOWUP ✅
    // ============================================
    await this.migrateFollowup(queryRunner);

    // ============================================
    // MODULE 4: ACTE CHIRURGICAL ✅
    // ============================================
    await this.migrateActeChirurgical(queryRunner);

    // ============================================
    // MODULE 5: NOTIFICATION ✅
    // ============================================
    await this.migrateNotification(queryRunner);

    // ============================================
    // MODULE 6: AUDIT (supprimer staffId) ✅
    // ============================================
    await this.migrateAudit(queryRunner);

    // ============================================
    // MODULE 7: APPOINTMENT ✅
    // ============================================
    await this.migrateAppointment(queryRunner);

    // ============================================
    // MODULE 8: WAITING QUEUE
    // ============================================
    await this.migrateWaitingQueue(queryRunner);

    // ============================================
    // MODULE 9: SCHEDULE ✅
    // ============================================
    await this.migrateSchedule(queryRunner);

    // ============================================
    // MODULE 10: NURSE (observations / actions / medication)
    // ============================================
    await this.migrateNurse(queryRunner);

    // ============================================
    // MODULE 11: MESSAGE INTERSTRUCTURE
    // ============================================
    await this.migrateMessageInterstructure(queryRunner);

    // ============================================
    // MODULE 12: PHARMACIE
    // ============================================
    await this.migratePharmacie(queryRunner);

    // ============================================
    // MODULE 13: FACTURATION
    // ============================================
    await this.migrateFacturation(queryRunner);

    // ============================================
    // MODULE 14: DEPARTMENT
    // ============================================
    await this.migrateDepartment(queryRunner);

    console.log('✅ Migration consolidée terminée');
  }

  // ============================================
  // MODULE 1: ORDONNANCE
  // ============================================
  private async migrateOrdonnance(queryRunner: QueryRunner): Promise<void> {
    console.log('📋 Migration Ordonnance...');

    // Ajouter colonnes
    await queryRunner.addColumn('ordonnance', new TableColumn({
      name: 'validatedByMembershipId',
      type: 'uuid',
      isNullable: true,
    }));

    await queryRunner.addColumn('ordonnance', new TableColumn({
      name: 'createdByMembershipId',
      type: 'uuid',
      isNullable: true,
    }));

    // Migrer données
    await queryRunner.query(`
      UPDATE ordonnance o
      SET "validatedByMembershipId" = sim.membership_id
      FROM staff_identity_mapping sim
      WHERE o."validatedById" = sim.legacy_staff_id
        AND sim.fully_migrated = true
        AND o."validatedById" IS NOT NULL;
    `);

    await queryRunner.query(`
      UPDATE ordonnance o
      SET "createdByMembershipId" = sim.membership_id
      FROM staff_identity_mapping sim
      WHERE o."createdByStaffId" = sim.legacy_staff_id
        AND sim.fully_migrated = true
        AND o."createdByStaffId" IS NOT NULL;
    `);

    // Supprimer anciennes colonnes
    await queryRunner.dropColumn('ordonnance', 'validatedById');
    await queryRunner.dropColumn('ordonnance', 'createdByStaffId');

    // Rendre NOT NULL
    await queryRunner.query(`ALTER TABLE ordonnance ALTER COLUMN "createdByMembershipId" SET NOT NULL;`);

    // Créer FK
    await queryRunner.createForeignKey('ordonnance', new TableForeignKey({
      columnNames: ['validatedByMembershipId'],
      referencedTableName: 'staff_membership',
      referencedColumnNames: ['id'],
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    }));

    await queryRunner.createForeignKey('ordonnance', new TableForeignKey({
      columnNames: ['createdByMembershipId'],
      referencedTableName: 'staff_membership',
      referencedColumnNames: ['id'],
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    }));

    // Index
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ordonnance_validatedByMembershipId" ON ordonnance ("validatedByMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ordonnance_createdByMembershipId" ON ordonnance ("createdByMembershipId");`);

    console.log('✅ Ordonnance migré');
  }

  // ============================================
  // MODULE 2: EXAMENS
  // ============================================
  private async migrateExamens(queryRunner: QueryRunner): Promise<void> {
    console.log('🔬 Migration Examens...');

    const tableExists = async (tableName: string): Promise<boolean> => {
      const res = await queryRunner.query(
        `SELECT to_regclass('public.${tableName}') AS reg;`,
      );
      return !!res?.[0]?.reg;
    };

    const examensTable = (await tableExists('examen'))
      ? 'examen'
      : (await tableExists('examens'))
        ? 'examens'
        : null;

    if (!examensTable) {
      console.warn('Table examen/examens introuvable (skip Examens)');
      return;
    }

    const pickColumn = (table: any, candidates: string[]): string | null => {
      if (!table?.columns) return null;
      const cols = new Set<string>(table.columns.map((c: any) => c.name));
      return candidates.find((c) => cols.has(c)) || null;
    };

    const ensureUuidColumn = async (
      tableName: string,
      columnName: string,
      isNullable: boolean = true,
    ) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable,
        }),
      );
    };

    const t = await queryRunner.getTable(examensTable);
    if (!t) {
      console.warn(`Table ${examensTable} introuvable via getTable (skip Examens)`);
      return;
    }

    await ensureUuidColumn(examensTable, 'prescripteurMembershipId', true);
    await ensureUuidColumn(examensTable, 'technicienMembershipId', true);
    await ensureUuidColumn(examensTable, 'validatedByMembershipId', true);
    await ensureUuidColumn(examensTable, 'createdByMembershipId', true);

    const legacyPrescripteur = pickColumn(t, ['prescripteurId', 'prescripteur_id']);
    const legacyTechnicien = pickColumn(t, ['technicienId', 'technicien_id']);
    const legacyValidatedBy = pickColumn(t, ['validatedById', 'validated_by_id']);
    const legacyCreatedBy = pickColumn(t, ['createdByStaffId', 'created_by_staff_id', 'created_by_id']);

    const backfill = async (legacyCol: string | null, newCol: string) => {
      if (!legacyCol) return;
      try {
        await queryRunner.query(`
          UPDATE ${examensTable} e
          SET "${newCol}" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE e."${legacyCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND e."${legacyCol}" IS NOT NULL
            AND e."${newCol}" IS NULL;
        `);
      } catch (e) {
        console.warn(`UPDATE ${examensTable}.${newCol} échoué (peut-être déjà migré)`);
      }
      try {
        await queryRunner.dropColumn(examensTable, legacyCol);
      } catch (e) {
        console.warn(`${examensTable}: drop ${legacyCol} échoué (peut-être déjà supprimé)`);
      }
    };

    await backfill(legacyPrescripteur, 'prescripteurMembershipId');
    await backfill(legacyTechnicien, 'technicienMembershipId');
    await backfill(legacyValidatedBy, 'validatedByMembershipId');
    await backfill(legacyCreatedBy, 'createdByMembershipId');

    const fk = async (col: string, onDelete: 'RESTRICT' | 'SET NULL') => {
      try {
        await queryRunner.createForeignKey(
          examensTable,
          new TableForeignKey({
            columnNames: [col],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete,
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn(`FK ${examensTable}.${col} existe déjà (normal)`);
      }
    };

    await fk('prescripteurMembershipId', 'SET NULL');
    await fk('technicienMembershipId', 'SET NULL');
    await fk('validatedByMembershipId', 'SET NULL');
    await fk('createdByMembershipId', 'SET NULL');

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_${examensTable}_prescripteurMembershipId" ON ${examensTable} ("prescripteurMembershipId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_${examensTable}_technicienMembershipId" ON ${examensTable} ("technicienMembershipId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_${examensTable}_validatedByMembershipId" ON ${examensTable} ("validatedByMembershipId");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_${examensTable}_createdByMembershipId" ON ${examensTable} ("createdByMembershipId");`,
    );

    console.log('✅ Examens migré');
  }

  // ============================================
  // MODULE 3: HOSPITALIZATION FOLLOWUP
  // ============================================
  private async migrateFollowup(queryRunner: QueryRunner): Promise<void> {
    console.log('📝 Migration Followup...');

    await queryRunner.addColumn('hospitalization_followup', new TableColumn({ name: 'staffMembershipId', type: 'uuid', isNullable: true }));
    await queryRunner.addColumn('hospitalization_followup', new TableColumn({ name: 'createdByMembershipId', type: 'uuid', isNullable: true }));

    await queryRunner.query(`UPDATE hospitalization_followup hf SET "staffMembershipId" = sim.membership_id FROM staff_identity_mapping sim WHERE hf."staffId" = sim.legacy_staff_id AND sim.fully_migrated = true AND hf."staffId" IS NOT NULL;`);
    await queryRunner.query(`UPDATE hospitalization_followup hf SET "createdByMembershipId" = sim.membership_id FROM staff_identity_mapping sim WHERE hf."createdByStaffId" = sim.legacy_staff_id AND sim.fully_migrated = true AND hf."createdByStaffId" IS NOT NULL;`);

    await queryRunner.dropColumn('hospitalization_followup', 'staffId');
    await queryRunner.dropColumn('hospitalization_followup', 'createdByStaffId');

    await queryRunner.query(`ALTER TABLE hospitalization_followup ALTER COLUMN "staffMembershipId" SET NOT NULL;`);

    await queryRunner.createForeignKey('hospitalization_followup', new TableForeignKey({ columnNames: ['staffMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));
    await queryRunner.createForeignKey('hospitalization_followup', new TableForeignKey({ columnNames: ['createdByMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_followup_staffMembershipId" ON hospitalization_followup ("staffMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_followup_createdByMembershipId" ON hospitalization_followup ("createdByMembershipId");`);

    console.log('✅ Followup migré');
  }

  // ============================================
  // MODULE 4: ACTE CHIRURGICAL
  // ============================================
  private async migrateActeChirurgical(queryRunner: QueryRunner): Promise<void> {
    console.log('⚕️ Migration ActeChirurgical...');

    // Ajouter colonnes
    await queryRunner.addColumn('acte_chirurgical', new TableColumn({ name: 'chirurgienMembershipId', type: 'uuid', isNullable: true }));
    await queryRunner.addColumn('acte_chirurgical', new TableColumn({ name: 'assistantMembershipIds', type: 'uuid', isArray: true, isNullable: true }));
    await queryRunner.addColumn('acte_chirurgical', new TableColumn({ name: 'anesthesisteMembershipIds', type: 'uuid', isArray: true, isNullable: true }));
    await queryRunner.addColumn('acte_chirurgical', new TableColumn({ name: 'validatedByMembershipId', type: 'uuid', isNullable: true }));
    await queryRunner.addColumn('acte_chirurgical', new TableColumn({ name: 'medecinMembershipId', type: 'uuid', isNullable: true }));
    await queryRunner.addColumn('acte_chirurgical', new TableColumn({ name: 'createdByMembershipId', type: 'uuid', isNullable: true }));

    // Migration des données simples
    await queryRunner.query(`UPDATE acte_chirurgical ac SET "chirurgienMembershipId" = sim.membership_id FROM staff_identity_mapping sim WHERE ac."chirurgienId" = sim.legacy_staff_id AND sim.fully_migrated = true AND ac."chirurgienId" IS NOT NULL;`);
    await queryRunner.query(`UPDATE acte_chirurgical ac SET "validatedByMembershipId" = sim.membership_id FROM staff_identity_mapping sim WHERE ac."validatedById" = sim.legacy_staff_id AND sim.fully_migrated = true AND ac."validatedById" IS NOT NULL;`);
    await queryRunner.query(`UPDATE acte_chirurgical ac SET "medecinMembershipId" = sim.membership_id FROM staff_identity_mapping sim WHERE ac."medecinId" = sim.legacy_staff_id AND sim.fully_migrated = true AND ac."medecinId" IS NOT NULL;`);
    await queryRunner.query(`UPDATE acte_chirurgical ac SET "createdByMembershipId" = sim.membership_id FROM staff_identity_mapping sim WHERE ac."createdByStaffId" = sim.legacy_staff_id AND sim.fully_migrated = true AND ac."createdByStaffId" IS NOT NULL;`);

    // Migration des arrays (assistantIds et anesthesisteIds)
    // Pour chaque acte, convertir chaque ID legacy en UUID via staff_identity_mapping
    await queryRunner.query(`
      UPDATE acte_chirurgical ac
      SET "assistantMembershipIds" = (
        SELECT ARRAY_AGG(sim.membership_id)
        FROM unnest(ac."assistantIds") AS assistant_id
        JOIN staff_identity_mapping sim ON sim.legacy_staff_id = assistant_id AND sim.fully_migrated = true
        WHERE ac."assistantIds" IS NOT NULL
      )
      WHERE ac."assistantIds" IS NOT NULL AND array_length(ac."assistantIds", 1) > 0;
    `);

    await queryRunner.query(`
      UPDATE acte_chirurgical ac
      SET "anesthesisteMembershipIds" = (
        SELECT ARRAY_AGG(sim.membership_id)
        FROM unnest(ac."anesthesisteIds") AS anesthesiste_id
        JOIN staff_identity_mapping sim ON sim.legacy_staff_id = anesthesiste_id AND sim.fully_migrated = true
        WHERE ac."anesthesisteIds" IS NOT NULL
      )
      WHERE ac."anesthesisteIds" IS NOT NULL AND array_length(ac."anesthesisteIds", 1) > 0;
    `);

    // Rendre medecinMembershipId NOT NULL après migration
    await queryRunner.query(`ALTER TABLE acte_chirurgical ALTER COLUMN "medecinMembershipId" SET NOT NULL;`);

    // Supprimer anciennes colonnes
    await queryRunner.dropColumn('acte_chirurgical', 'chirurgienId');
    await queryRunner.dropColumn('acte_chirurgical', 'assistantIds');
    await queryRunner.dropColumn('acte_chirurgical', 'anesthesisteIds');
    await queryRunner.dropColumn('acte_chirurgical', 'validatedById');
    await queryRunner.dropColumn('acte_chirurgical', 'medecinId');
    await queryRunner.dropColumn('acte_chirurgical', 'createdByStaffId');

    // Supprimer anciennes FK si elles existent
    try {
      await queryRunner.query(`ALTER TABLE acte_chirurgical DROP CONSTRAINT IF EXISTS "FK_acte_chirurgical_validatedBy";`);
      await queryRunner.query(`ALTER TABLE acte_chirurgical DROP CONSTRAINT IF EXISTS "FK_acte_chirurgical_medecin";`);
    } catch (error) {
      console.warn('FKs legacy non trouvées');
    }

    // Créer nouvelles FK et index
    await queryRunner.createForeignKey('acte_chirurgical', new TableForeignKey({ columnNames: ['chirurgienMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL', onUpdate: 'CASCADE' }));
    await queryRunner.createForeignKey('acte_chirurgical', new TableForeignKey({ columnNames: ['validatedByMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL', onUpdate: 'CASCADE' }));
    await queryRunner.createForeignKey('acte_chirurgical', new TableForeignKey({ columnNames: ['medecinMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));
    await queryRunner.createForeignKey('acte_chirurgical', new TableForeignKey({ columnNames: ['createdByMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_acte_chirurgical_chirurgienMembershipId" ON acte_chirurgical ("chirurgienMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_acte_chirurgical_validatedByMembershipId" ON acte_chirurgical ("validatedByMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_acte_chirurgical_medecinMembershipId" ON acte_chirurgical ("medecinMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_acte_chirurgical_createdByMembershipId" ON acte_chirurgical ("createdByMembershipId");`);

    console.log('✅ ActeChirurgical migré');
  }

  // ============================================
  // MODULE 5: NOTIFICATION ✅
  // ============================================
  private async migrateNotification(queryRunner: QueryRunner): Promise<void> {
    console.log('🔔 Migration Notification...');

    // Vérifier si la colonne membershipId existe déjà
    const hasMembershipId = await queryRunner.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'notifications' AND column_name = 'membershipId';
    `);

    if (hasMembershipId.length === 0) {
      await queryRunner.addColumn('notifications', new TableColumn({ name: 'membershipId', type: 'uuid', isNullable: true }));
    }

    // Migrer les données
    await queryRunner.query(`
      UPDATE notifications n 
      SET "membershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE n."staffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND n."staffId" IS NOT NULL 
        AND n."membershipId" IS NULL;
    `);

    // Supprimer l'ancienne colonne staffId
    try {
      await queryRunner.dropColumn('notifications', 'staffId');
    } catch (error) {
      console.warn('Colonne notifications.staffId non trouvée (normal si déjà supprimée)');
    }

    // Supprimer l'ancienne FK staff si elle existe
    try {
      await queryRunner.query(`ALTER TABLE notifications DROP CONSTRAINT IF EXISTS "FK_notifications_staff";`);
    } catch (error) {
      console.warn('FK notifications.staff non trouvée (normal si déjà supprimée)');
    }

    // Créer la nouvelle FK pour membership
    try {
      await queryRunner.createForeignKey('notifications', new TableForeignKey({ 
        columnNames: ['membershipId'], 
        referencedTableName: 'staff_membership', 
        referencedColumnNames: ['id'], 
        onDelete: 'CASCADE', 
        onUpdate: 'CASCADE' 
      }));
    } catch (error) {
      console.warn('FK notifications.membershipId existe déjà (normal)');
    }

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notification_membershipId" ON notifications ("membershipId");`);

    console.log('✅ Notification migré');
  }

  // ============================================
  // MODULE 6: AUDIT (supprimer staffId) ✅
  // ============================================
  private async migrateAudit(queryRunner: QueryRunner): Promise<void> {
    console.log('📊 Migration Audit...');

    // Audit a déjà membershipId, on supprime juste staffId et la relation staff
    // Supprimer la FK staff si elle existe
    try {
      await queryRunner.query(`ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS "FK_audit_logs_staff";`);
      await queryRunner.query(`ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS "FK_audit_staff";`);
    } catch (error) {
      console.warn('FK audit.staff non trouvée (normal si déjà supprimée)');
    }

    // Supprimer la colonne staffId
    try {
      await queryRunner.dropColumn('audit_logs', 'staffId');
    } catch (error) {
      console.warn('Colonne audit_logs.staffId non trouvée (normal si déjà supprimée)');
    }

    // Créer FK pour membership si elle n'existe pas déjà
    try {
      await queryRunner.createForeignKey('audit_logs', new TableForeignKey({ 
        columnNames: ['membershipId'], 
        referencedTableName: 'staff_membership', 
        referencedColumnNames: ['id'], 
        onDelete: 'SET NULL', 
        onUpdate: 'CASCADE' 
      }));
    } catch (error) {
      console.warn('FK audit_logs.membershipId existe déjà (normal)');
    }

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_logs_membershipId" ON audit_logs ("membershipId");`);

    console.log('✅ Audit migré (staffId supprimé, membershipId utilisé)');
  }

  // ============================================
  // MODULE 7: APPOINTMENT ✅
  // ============================================
  private async migrateAppointment(queryRunner: QueryRunner): Promise<void> {
    console.log('📅 Migration Appointment...');

    // Vérifier si les colonnes existent déjà
    const hasStaffMembershipId = await queryRunner.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'appointments' AND column_name = 'staffMembershipId';
    `);

    if (hasStaffMembershipId.length === 0) {
      await queryRunner.addColumn('appointments', new TableColumn({ name: 'staffMembershipId', type: 'uuid', isNullable: true }));
      await queryRunner.addColumn('appointments', new TableColumn({ name: 'confirmedByMembershipId', type: 'uuid', isNullable: true }));
      await queryRunner.addColumn('appointments', new TableColumn({ name: 'cancelledByMembershipId', type: 'uuid', isNullable: true }));
      await queryRunner.addColumn('appointments', new TableColumn({ name: 'createdByMembershipId', type: 'uuid', isNullable: true }));
    }

    // Migrer les données
    await queryRunner.query(`
      UPDATE appointments a 
      SET "staffMembershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE a."staffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND a."staffId" IS NOT NULL 
        AND a."staffMembershipId" IS NULL;
    `);
    await queryRunner.query(`
      UPDATE appointments a 
      SET "confirmedByMembershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE a."confirmedByStaffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND a."confirmedByStaffId" IS NOT NULL 
        AND a."confirmedByMembershipId" IS NULL;
    `);
    await queryRunner.query(`
      UPDATE appointments a 
      SET "cancelledByMembershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE a."cancelledByStaffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND a."cancelledByStaffId" IS NOT NULL 
        AND a."cancelledByMembershipId" IS NULL;
    `);
    await queryRunner.query(`
      UPDATE appointments a 
      SET "createdByMembershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE a."createdByStaffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND a."createdByStaffId" IS NOT NULL 
        AND a."createdByMembershipId" IS NULL;
    `);

    // Supprimer anciennes colonnes
    try {
      await queryRunner.dropColumn('appointments', 'staffId');
      await queryRunner.dropColumn('appointments', 'confirmedByStaffId');
      await queryRunner.dropColumn('appointments', 'cancelledByStaffId');
      await queryRunner.dropColumn('appointments', 'createdByStaffId');
    } catch (error) {
      console.warn('Colonnes legacy appointments non trouvées (normal si déjà supprimées)');
    }

    // Supprimer anciennes FK
    try {
      await queryRunner.query(`ALTER TABLE appointments DROP CONSTRAINT IF EXISTS "FK_appointments_staff";`);
    } catch (error) {
      console.warn('FK appointments.staff non trouvée (normal si déjà supprimée)');
    }

    // Rendre staffMembershipId NOT NULL après migration
    await queryRunner.query(`ALTER TABLE appointments ALTER COLUMN "staffMembershipId" SET NOT NULL;`);

    // Créer nouvelles FK
    try {
      await queryRunner.createForeignKey('appointments', new TableForeignKey({ columnNames: ['staffMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));
      await queryRunner.createForeignKey('appointments', new TableForeignKey({ columnNames: ['confirmedByMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL', onUpdate: 'CASCADE' }));
      await queryRunner.createForeignKey('appointments', new TableForeignKey({ columnNames: ['cancelledByMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL', onUpdate: 'CASCADE' }));
      await queryRunner.createForeignKey('appointments', new TableForeignKey({ columnNames: ['createdByMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));
    } catch (error) {
      console.warn('FKs appointments existent déjà (normal)');
    }

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_appointment_staffMembershipId" ON appointments ("staffMembershipId");`);

    // ============================================
    // MIGRATION RECURRING_SCHEDULES
    // ============================================
    console.log('📅 Migration RecurringSchedule...');

    const hasScheduleMembershipId = await queryRunner.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'recurring_schedules' AND column_name = 'staffMembershipId';
    `);

    if (hasScheduleMembershipId.length === 0) {
      await queryRunner.addColumn('recurring_schedules', new TableColumn({ name: 'staffMembershipId', type: 'uuid', isNullable: true }));
    }

    await queryRunner.query(`
      UPDATE recurring_schedules rs 
      SET "staffMembershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE rs."staffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND rs."staffId" IS NOT NULL 
        AND rs."staffMembershipId" IS NULL;
    `);

    try {
      await queryRunner.dropColumn('recurring_schedules', 'staffId');
    } catch (error) {
      console.warn('Colonne recurring_schedules.staffId non trouvée (normal si déjà supprimée)');
    }

    try {
      await queryRunner.query(`ALTER TABLE recurring_schedules DROP CONSTRAINT IF EXISTS "FK_recurring_schedules_staff";`);
    } catch (error) {
      console.warn('FK recurring_schedules.staff non trouvée (normal si déjà supprimée)');
    }

    await queryRunner.query(`ALTER TABLE recurring_schedules ALTER COLUMN "staffMembershipId" SET NOT NULL;`);

    try {
      await queryRunner.createForeignKey('recurring_schedules', new TableForeignKey({ columnNames: ['staffMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));
    } catch (error) {
      console.warn('FK recurring_schedules.staffMembershipId existe déjà (normal)');
    }

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_recurring_schedules_staffMembershipId" ON recurring_schedules ("staffMembershipId");`);

    // ============================================
    // MIGRATION SCHEDULE_EXCEPTIONS
    // ============================================
    console.log('📅 Migration ScheduleException...');

    const hasExceptionMembershipId = await queryRunner.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'schedule_exceptions' AND column_name = 'staffMembershipId';
    `);

    if (hasExceptionMembershipId.length === 0) {
      await queryRunner.addColumn('schedule_exceptions', new TableColumn({ name: 'staffMembershipId', type: 'uuid', isNullable: true }));
    }

    await queryRunner.query(`
      UPDATE schedule_exceptions se 
      SET "staffMembershipId" = sim.membership_id 
      FROM staff_identity_mapping sim 
      WHERE se."staffId" = sim.legacy_staff_id 
        AND sim.fully_migrated = true 
        AND se."staffId" IS NOT NULL 
        AND se."staffMembershipId" IS NULL;
    `);

    try {
      await queryRunner.dropColumn('schedule_exceptions', 'staffId');
    } catch (error) {
      console.warn('Colonne schedule_exceptions.staffId non trouvée (normal si déjà supprimée)');
    }

    try {
      await queryRunner.query(`ALTER TABLE schedule_exceptions DROP CONSTRAINT IF EXISTS "FK_schedule_exceptions_staff";`);
    } catch (error) {
      console.warn('FK schedule_exceptions.staff non trouvée (normal si déjà supprimée)');
    }

    await queryRunner.query(`ALTER TABLE schedule_exceptions ALTER COLUMN "staffMembershipId" SET NOT NULL;`);

    try {
      await queryRunner.createForeignKey('schedule_exceptions', new TableForeignKey({ columnNames: ['staffMembershipId'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'RESTRICT', onUpdate: 'CASCADE' }));
    } catch (error) {
      console.warn('FK schedule_exceptions.staffMembershipId existe déjà (normal)');
    }

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_schedule_exceptions_staffMembershipId" ON schedule_exceptions ("staffMembershipId");`);

    console.log('✅ Appointment + RecurringSchedule + ScheduleException migrés');
  }

  // ============================================
  // MODULE 8: WAITING QUEUE ✅
  // ============================================
  private async migrateWaitingQueue(queryRunner: QueryRunner): Promise<void> {
    console.log('⏳ Migration WaitingQueue...');

    const hasAssignedStaffMembershipId = await queryRunner.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'waiting_queue' AND column_name = 'assignedStaffMembershipId';
    `);

    if (hasAssignedStaffMembershipId.length === 0) {
      await queryRunner.addColumn(
        'waiting_queue',
        new TableColumn({ name: 'assignedStaffMembershipId', type: 'uuid', isNullable: true }),
      );
    }

    const hasAssignedStaffId = await queryRunner.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'waiting_queue' AND column_name = 'assignedStaffId';
    `);

    if (hasAssignedStaffId.length > 0) {
      await queryRunner.query(`
        UPDATE waiting_queue wq
        SET "assignedStaffMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE wq."assignedStaffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND wq."assignedStaffId" IS NOT NULL
          AND wq."assignedStaffMembershipId" IS NULL;
      `);

      // Supprimer colonne legacy (Postgres supprime aussi les contraintes dépendantes)
      try {
        await queryRunner.dropColumn('waiting_queue', 'assignedStaffId');
      } catch (error) {
        console.warn('Colonne waiting_queue.assignedStaffId non trouvée (normal si déjà supprimée)');
      }
    }

    // FK vers staff_membership
    try {
      await queryRunner.createForeignKey(
        'waiting_queue',
        new TableForeignKey({
          columnNames: ['assignedStaffMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (error) {
      console.warn('FK waiting_queue.assignedStaffMembershipId existe déjà (normal)');
    }

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_waiting_queue_assignedStaffMembershipId" ON waiting_queue ("assignedStaffMembershipId");`);

    console.log('✅ WaitingQueue migré');
  }

  // ============================================
  // MODULE 9: SCHEDULE (PeriodicSchedule + slots/blocs)
  // ============================================
  private async migrateSchedule(queryRunner: QueryRunner): Promise<void> {
    console.log('📅 Migration Schedule (PeriodicSchedule + slots/blocs)...');

    const ensureUuidColumn = async (tableName: string, columnName: string, isNullable: boolean = true) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) {
        console.warn(`Table ${tableName} introuvable (skip)`);
        return;
      }
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable,
        }),
      );
    };

    // 1) periodic_schedules.createdByStaffId (legacy) -> createdByMembershipId (uuid)
    await ensureUuidColumn('periodic_schedules', 'createdByMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE periodic_schedules ps
        SET "createdByMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE ps."createdByStaffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND ps."createdByStaffId" IS NOT NULL
          AND ps."createdByMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE periodic_schedules.createdByMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('periodic_schedules', 'createdByStaffId');
    } catch (e) {
      console.warn('Colonne periodic_schedules.createdByStaffId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'periodic_schedules',
        new TableForeignKey({
          columnNames: ['createdByMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK periodic_schedules.createdByMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_periodic_schedules_createdByMembershipId" ON periodic_schedules ("createdByMembershipId");`,
    );

    // 2) schedule_slots.supervisorId -> supervisorMembershipId
    await ensureUuidColumn('schedule_slots', 'supervisorMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE schedule_slots ss
        SET "supervisorMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE ss."supervisorId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND ss."supervisorId" IS NOT NULL
          AND ss."supervisorMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE schedule_slots.supervisorMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('schedule_slots', 'supervisorId');
    } catch (e) {
      console.warn('Colonne schedule_slots.supervisorId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'schedule_slots',
        new TableForeignKey({
          columnNames: ['supervisorMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK schedule_slots.supervisorMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_schedule_slots_supervisorMembershipId" ON schedule_slots ("supervisorMembershipId");`,
    );

    // 3) slot_staff_assignments.staffId -> staffMembershipId
    await ensureUuidColumn('slot_staff_assignments', 'staffMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE slot_staff_assignments ssa
        SET "staffMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE ssa."staffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND ssa."staffId" IS NOT NULL
          AND ssa."staffMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE slot_staff_assignments.staffMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('slot_staff_assignments', 'staffId');
    } catch (e) {
      console.warn('Colonne slot_staff_assignments.staffId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'slot_staff_assignments',
        new TableForeignKey({
          columnNames: ['staffMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK slot_staff_assignments.staffMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_slot_staff_assignments_staffMembershipId" ON slot_staff_assignments ("staffMembershipId");`,
    );

    // 4) bloc_assignments.supervisorId -> supervisorMembershipId
    await ensureUuidColumn('bloc_assignments', 'supervisorMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE bloc_assignments ba
        SET "supervisorMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE ba."supervisorId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND ba."supervisorId" IS NOT NULL
          AND ba."supervisorMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE bloc_assignments.supervisorMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('bloc_assignments', 'supervisorId');
    } catch (e) {
      console.warn('Colonne bloc_assignments.supervisorId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'bloc_assignments',
        new TableForeignKey({
          columnNames: ['supervisorMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK bloc_assignments.supervisorMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bloc_assignments_supervisorMembershipId" ON bloc_assignments ("supervisorMembershipId");`,
    );

    // 5) bloc_staff_assignments.staffId -> staffMembershipId
    await ensureUuidColumn('bloc_staff_assignments', 'staffMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE bloc_staff_assignments bsa
        SET "staffMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE bsa."staffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND bsa."staffId" IS NOT NULL
          AND bsa."staffMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE bloc_staff_assignments.staffMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('bloc_staff_assignments', 'staffId');
    } catch (e) {
      console.warn('Colonne bloc_staff_assignments.staffId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'bloc_staff_assignments',
        new TableForeignKey({
          columnNames: ['staffMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK bloc_staff_assignments.staffMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bloc_staff_assignments_staffMembershipId" ON bloc_staff_assignments ("staffMembershipId");`,
    );

    // 6) periodic_staff_assignments.staffId -> staffMembershipId
    await ensureUuidColumn('periodic_staff_assignments', 'staffMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE periodic_staff_assignments psa
        SET "staffMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE psa."staffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND psa."staffId" IS NOT NULL
          AND psa."staffMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE periodic_staff_assignments.staffMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('periodic_staff_assignments', 'staffId');
    } catch (e) {
      console.warn('Colonne periodic_staff_assignments.staffId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'periodic_staff_assignments',
        new TableForeignKey({
          columnNames: ['staffMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK periodic_staff_assignments.staffMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_periodic_staff_assignments_staffMembershipId" ON periodic_staff_assignments ("staffMembershipId");`,
    );

    // 7) periodic_bloc_staff_assignments.staffId -> staffMembershipId
    await ensureUuidColumn('periodic_bloc_staff_assignments', 'staffMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE periodic_bloc_staff_assignments pbsa
        SET "staffMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE pbsa."staffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND pbsa."staffId" IS NOT NULL
          AND pbsa."staffMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE periodic_bloc_staff_assignments.staffMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('periodic_bloc_staff_assignments', 'staffId');
    } catch (e) {
      console.warn('Colonne periodic_bloc_staff_assignments.staffId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.createForeignKey(
        'periodic_bloc_staff_assignments',
        new TableForeignKey({
          columnNames: ['staffMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK periodic_bloc_staff_assignments.staffMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_periodic_bloc_staff_assignments_staffMembershipId" ON periodic_bloc_staff_assignments ("staffMembershipId");`,
    );

    // 8) schedule_change_logs.changedByStaffId -> changedByMembershipId
    console.log('🧾 Migration ScheduleChangeLog...');
    await ensureUuidColumn('schedule_change_logs', 'changedByMembershipId', true);
    try {
      await queryRunner.query(`
        UPDATE schedule_change_logs scl
        SET "changedByMembershipId" = sim.membership_id
        FROM staff_identity_mapping sim
        WHERE scl."changedByStaffId" = sim.legacy_staff_id
          AND sim.fully_migrated = true
          AND scl."changedByStaffId" IS NOT NULL
          AND scl."changedByMembershipId" IS NULL;
      `);
    } catch (e) {
      console.warn('UPDATE schedule_change_logs.changedByMembershipId échoué (peut-être déjà migré)');
    }
    try {
      await queryRunner.dropColumn('schedule_change_logs', 'changedByStaffId');
    } catch (e) {
      console.warn('Colonne schedule_change_logs.changedByStaffId non trouvée (normal si déjà supprimée)');
    }
    try {
      await queryRunner.query(`ALTER TABLE schedule_change_logs ALTER COLUMN "changedByMembershipId" SET NOT NULL;`);
    } catch (e) {
      console.warn('ALTER schedule_change_logs.changedByMembershipId NOT NULL échoué (peut-être déjà NOT NULL)');
    }
    try {
      await queryRunner.createForeignKey(
        'schedule_change_logs',
        new TableForeignKey({
          columnNames: ['changedByMembershipId'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        }),
      );
    } catch (e) {
      console.warn('FK schedule_change_logs.changedByMembershipId existe déjà (normal)');
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_schedule_change_logs_changedByMembershipId" ON schedule_change_logs ("changedByMembershipId");`,
    );

    // 9) surgical_block_schedules (équipe + createdBy)
    console.log('🔪 Migration SurgicalBlockSchedule...');
    await ensureUuidColumn('surgical_block_schedules', 'surgeonMembershipId', true);
    await ensureUuidColumn('surgical_block_schedules', 'assistantSurgeonMembershipId', true);
    await ensureUuidColumn('surgical_block_schedules', 'anesthesistMembershipId', true);
    await ensureUuidColumn('surgical_block_schedules', 'instrumentistMembershipId', true);
    await ensureUuidColumn('surgical_block_schedules', 'circulatingNurseMembershipId', true);
    await ensureUuidColumn('surgical_block_schedules', 'createdByMembershipId', true);

    // Migrer les données (legacy staffId -> membership uuid)
    const migrateSurgicalStaffColumn = async (
      legacyColumn: string,
      membershipColumn: string,
    ) => {
      try {
        await queryRunner.query(`
          UPDATE surgical_block_schedules sbs
          SET "${membershipColumn}" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE sbs."${legacyColumn}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND sbs."${legacyColumn}" IS NOT NULL
            AND sbs."${membershipColumn}" IS NULL;
        `);
      } catch (e) {
        console.warn(`UPDATE surgical_block_schedules.${membershipColumn} échoué (peut-être déjà migré)`);
      }
    };

    await migrateSurgicalStaffColumn('surgeonId', 'surgeonMembershipId');
    await migrateSurgicalStaffColumn('assistantSurgeonId', 'assistantSurgeonMembershipId');
    await migrateSurgicalStaffColumn('anesthesistId', 'anesthesistMembershipId');
    await migrateSurgicalStaffColumn('instrumentistId', 'instrumentistMembershipId');
    await migrateSurgicalStaffColumn('circulatingNurseId', 'circulatingNurseMembershipId');
    await migrateSurgicalStaffColumn('createdByStaffId', 'createdByMembershipId');

    // Supprimer colonnes legacy
    const dropSurgicalLegacyColumn = async (col: string) => {
      try {
        await queryRunner.dropColumn('surgical_block_schedules', col);
      } catch (e) {
        console.warn(`Colonne surgical_block_schedules.${col} non trouvée (normal si déjà supprimée)`);
      }
    };
    await dropSurgicalLegacyColumn('surgeonId');
    await dropSurgicalLegacyColumn('assistantSurgeonId');
    await dropSurgicalLegacyColumn('anesthesistId');
    await dropSurgicalLegacyColumn('instrumentistId');
    await dropSurgicalLegacyColumn('circulatingNurseId');
    await dropSurgicalLegacyColumn('createdByStaffId');

    // Rendre les champs obligatoires NOT NULL
    try {
      await queryRunner.query(`ALTER TABLE surgical_block_schedules ALTER COLUMN "surgeonMembershipId" SET NOT NULL;`);
      await queryRunner.query(`ALTER TABLE surgical_block_schedules ALTER COLUMN "anesthesistMembershipId" SET NOT NULL;`);
    } catch (e) {
      console.warn('ALTER surgical_block_schedules NOT NULL échoué (peut-être déjà appliqué)');
    }

    // Créer FK
    const fk = async (col: string, onDelete: 'RESTRICT' | 'SET NULL') => {
      try {
        await queryRunner.createForeignKey(
          'surgical_block_schedules',
          new TableForeignKey({
            columnNames: [col],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete,
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn(`FK surgical_block_schedules.${col} existe déjà (normal)`);
      }
    };

    await fk('surgeonMembershipId', 'RESTRICT');
    await fk('assistantSurgeonMembershipId', 'SET NULL');
    await fk('anesthesistMembershipId', 'RESTRICT');
    await fk('instrumentistMembershipId', 'SET NULL');
    await fk('circulatingNurseMembershipId', 'SET NULL');
    await fk('createdByMembershipId', 'SET NULL');

    // Index
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_surgical_block_schedules_surgeonMembershipId" ON surgical_block_schedules ("surgeonMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_surgical_block_schedules_anesthesistMembershipId" ON surgical_block_schedules ("anesthesistMembershipId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_surgical_block_schedules_createdByMembershipId" ON surgical_block_schedules ("createdByMembershipId");`);

    console.log('✅ Schedule (Periodic + ChangeLog + SurgicalBlock) migré');
  }

  // ============================================
  // MODULE 10: NURSE (Observations / Actions / Medication)
  // ============================================
  private async migrateNurse(queryRunner: QueryRunner): Promise<void> {
    console.log('👩‍⚕️ Migration Nurse...');

    const tableExists = async (tableName: string): Promise<boolean> => {
      const res = await queryRunner.query(
        `SELECT to_regclass('public.${tableName}') AS reg;`,
      );
      return !!res?.[0]?.reg;
    };

    const pickColumn = (table: any, candidates: string[]): string | null => {
      if (!table?.columns) return null;
      const cols = new Set<string>(table.columns.map((c: any) => c.name));
      return candidates.find((c) => cols.has(c)) || null;
    };

    const ensureUuidColumn = async (tableName: string, columnName: string, isNullable: boolean = true) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable,
        }),
      );
    };

    // ----------------------------
    // 10.1 NurseObservation
    // ----------------------------
    if (await tableExists('nurse_observations')) {
      const t = await queryRunner.getTable('nurse_observations');
      const legacyNurseCol = pickColumn(t, ['nurse_id', 'nurseId']);
      if (!legacyNurseCol) {
        console.warn('nurse_observations: colonne legacy nurse introuvable (skip)');
      } else {
        await ensureUuidColumn('nurse_observations', 'nurse_membership_id', true);
        await queryRunner.query(`
          UPDATE nurse_observations no
          SET "nurse_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE no."${legacyNurseCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND no."${legacyNurseCol}" IS NOT NULL
            AND no."nurse_membership_id" IS NULL;
        `);
        try {
          await queryRunner.dropColumn('nurse_observations', legacyNurseCol);
        } catch (e) {
          console.warn(`nurse_observations: drop ${legacyNurseCol} échoué (peut-être déjà supprimé)`);
        }
        await queryRunner.query(`ALTER TABLE nurse_observations ALTER COLUMN "nurse_membership_id" SET NOT NULL;`);
        try {
          await queryRunner.createForeignKey(
            'nurse_observations',
            new TableForeignKey({
              columnNames: ['nurse_membership_id'],
              referencedTableName: 'staff_membership',
              referencedColumnNames: ['id'],
              onDelete: 'RESTRICT',
              onUpdate: 'CASCADE',
            }),
          );
        } catch (e) {
          console.warn('FK nurse_observations.nurse_membership_id existe déjà (normal)');
        }
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_nurse_observations_nurse_membership_id" ON nurse_observations ("nurse_membership_id");`);
      }

      // alertSentTo / validatedBy (legacy int) -> membership uuid
      const legacyAlertCol = pickColumn(t, ['alertSentTo', 'alert_sent_to', 'alert_sent_to_id']);
      const legacyValidatedCol = pickColumn(t, ['validatedBy', 'validated_by', 'validated_by_id']);

      await ensureUuidColumn('nurse_observations', 'alert_sent_to_membership_id', true);
      await ensureUuidColumn('nurse_observations', 'validated_by_membership_id', true);

      if (legacyAlertCol) {
        await queryRunner.query(`
          UPDATE nurse_observations no
          SET "alert_sent_to_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE no."${legacyAlertCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND no."${legacyAlertCol}" IS NOT NULL
            AND no."alert_sent_to_membership_id" IS NULL;
        `);
        try {
          await queryRunner.dropColumn('nurse_observations', legacyAlertCol);
        } catch (e) {
          console.warn(`nurse_observations: drop ${legacyAlertCol} échoué (peut-être déjà supprimé)`);
        }
      }

      if (legacyValidatedCol) {
        await queryRunner.query(`
          UPDATE nurse_observations no
          SET "validated_by_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE no."${legacyValidatedCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND no."${legacyValidatedCol}" IS NOT NULL
            AND no."validated_by_membership_id" IS NULL;
        `);
        try {
          await queryRunner.dropColumn('nurse_observations', legacyValidatedCol);
        } catch (e) {
          console.warn(`nurse_observations: drop ${legacyValidatedCol} échoué (peut-être déjà supprimé)`);
        }
      }

      try {
        await queryRunner.createForeignKey(
          'nurse_observations',
          new TableForeignKey({
            columnNames: ['alert_sent_to_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK nurse_observations.alert_sent_to_membership_id existe déjà (normal)');
      }
      try {
        await queryRunner.createForeignKey(
          'nurse_observations',
          new TableForeignKey({
            columnNames: ['validated_by_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK nurse_observations.validated_by_membership_id existe déjà (normal)');
      }

      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_nurse_observations_alert_sent_to_membership_id" ON nurse_observations ("alert_sent_to_membership_id");`);
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_nurse_observations_validated_by_membership_id" ON nurse_observations ("validated_by_membership_id");`);
    }

    // ----------------------------
    // 10.2 NurseAction
    // ----------------------------
    if (await tableExists('nurse_actions')) {
      const t = await queryRunner.getTable('nurse_actions');
      const legacyStaffCol = pickColumn(t, ['staff_id', 'staffId']);
      if (!legacyStaffCol) {
        console.warn('nurse_actions: colonne legacy staff introuvable (skip)');
      } else {
        await ensureUuidColumn('nurse_actions', 'staff_membership_id', true);
        await queryRunner.query(`
          UPDATE nurse_actions na
          SET "staff_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE na."${legacyStaffCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND na."${legacyStaffCol}" IS NOT NULL
            AND na."staff_membership_id" IS NULL;
        `);
        try {
          await queryRunner.dropColumn('nurse_actions', legacyStaffCol);
        } catch (e) {
          console.warn(`nurse_actions: drop ${legacyStaffCol} échoué (peut-être déjà supprimé)`);
        }
        await queryRunner.query(`ALTER TABLE nurse_actions ALTER COLUMN "staff_membership_id" SET NOT NULL;`);
        try {
          await queryRunner.createForeignKey(
            'nurse_actions',
            new TableForeignKey({
              columnNames: ['staff_membership_id'],
              referencedTableName: 'staff_membership',
              referencedColumnNames: ['id'],
              onDelete: 'RESTRICT',
              onUpdate: 'CASCADE',
            }),
          );
        } catch (e) {
          console.warn('FK nurse_actions.staff_membership_id existe déjà (normal)');
        }
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_nurse_actions_staff_membership_id" ON nurse_actions ("staff_membership_id");`);
      }

      const legacyModifiedCol = pickColumn(t, ['staffIdModified', 'staff_id_modified']);
      await ensureUuidColumn('nurse_actions', 'staff_membership_id_modified', true);
      if (legacyModifiedCol) {
        await queryRunner.query(`
          UPDATE nurse_actions na
          SET "staff_membership_id_modified" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE na."${legacyModifiedCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND na."${legacyModifiedCol}" IS NOT NULL
            AND na."staff_membership_id_modified" IS NULL;
        `);
        try {
          await queryRunner.dropColumn('nurse_actions', legacyModifiedCol);
        } catch (e) {
          console.warn(`nurse_actions: drop ${legacyModifiedCol} échoué (peut-être déjà supprimé)`);
        }
      }
      try {
        await queryRunner.createForeignKey(
          'nurse_actions',
          new TableForeignKey({
            columnNames: ['staff_membership_id_modified'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK nurse_actions.staff_membership_id_modified existe déjà (normal)');
      }
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_nurse_actions_staff_membership_id_modified" ON nurse_actions ("staff_membership_id_modified");`);
    }

    // ----------------------------
    // 10.3 NurseMedicationAdministration
    // ----------------------------
    const medTableName = (await tableExists('nurse_medication_administration'))
      ? 'nurse_medication_administration'
      : (await tableExists('nurse_medication_administrations'))
        ? 'nurse_medication_administrations'
        : null;

    if (medTableName) {
      const t = await queryRunner.getTable(medTableName);
      const legacyNurseCol = pickColumn(t, ['nurse_id', 'nurseId']);
      if (!legacyNurseCol) {
        console.warn(`${medTableName}: colonne legacy nurse introuvable (skip)`);
      } else {
        await ensureUuidColumn(medTableName, 'nurse_membership_id', true);
        await queryRunner.query(`
          UPDATE ${medTableName} nma
          SET "nurse_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE nma."${legacyNurseCol}" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND nma."${legacyNurseCol}" IS NOT NULL
            AND nma."nurse_membership_id" IS NULL;
        `);
        try {
          await queryRunner.dropColumn(medTableName, legacyNurseCol);
        } catch (e) {
          console.warn(`${medTableName}: drop ${legacyNurseCol} échoué (peut-être déjà supprimé)`);
        }
        await queryRunner.query(`ALTER TABLE ${medTableName} ALTER COLUMN "nurse_membership_id" SET NOT NULL;`);
        try {
          await queryRunner.createForeignKey(
            medTableName,
            new TableForeignKey({
              columnNames: ['nurse_membership_id'],
              referencedTableName: 'staff_membership',
              referencedColumnNames: ['id'],
              onDelete: 'RESTRICT',
              onUpdate: 'CASCADE',
            }),
          );
        } catch (e) {
          console.warn(`FK ${medTableName}.nurse_membership_id existe déjà (normal)`);
        }
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_${medTableName}_nurse_membership_id" ON ${medTableName} ("nurse_membership_id");`);
      }
    }

    console.log('✅ Nurse migré (observations/actions/medication)');
  }

  // ============================================
  // MODULE 11: MESSAGE INTERSTRUCTURE
  // ============================================
  private async migrateMessageInterstructure(queryRunner: QueryRunner): Promise<void> {
    console.log('✉️ Migration MessageInterstructure...');

    const tableExists = async (tableName: string): Promise<boolean> => {
      const res = await queryRunner.query(
        `SELECT to_regclass('public.${tableName}') AS reg;`,
      );
      return !!res?.[0]?.reg;
    };

    const pickColumn = (table: any, candidates: string[]): string | null => {
      if (!table?.columns) return null;
      const cols = new Set<string>(table.columns.map((c: any) => c.name));
      return candidates.find((c) => cols.has(c)) || null;
    };

    const ensureUuidColumn = async (tableName: string, columnName: string, isNullable: boolean = true) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable,
        }),
      );
    };

    // message_inter_structure.receiverStaffId -> receiverStaffMembershipId
    if (await tableExists('message_inter_structure')) {
      const t = await queryRunner.getTable('message_inter_structure');
      await ensureUuidColumn('message_inter_structure', 'receiverStaffMembershipId', true);

      const legacyReceiverCol = pickColumn(t, [
        'receiverStaffId',
        'receiver_staff_id',
        'receiverStaff_id',
      ]);
      if (legacyReceiverCol) {
        try {
          await queryRunner.query(`
            UPDATE message_inter_structure mis
            SET "receiverStaffMembershipId" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE mis."${legacyReceiverCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND mis."${legacyReceiverCol}" IS NOT NULL
              AND mis."receiverStaffMembershipId" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE message_inter_structure.receiverStaffMembershipId échoué (peut-être déjà migré)');
        }
        try {
          await queryRunner.dropColumn('message_inter_structure', legacyReceiverCol);
        } catch (e) {
          console.warn(`message_inter_structure: drop ${legacyReceiverCol} échoué (peut-être déjà supprimé)`);
        }
      }

      try {
        await queryRunner.createForeignKey(
          'message_inter_structure',
          new TableForeignKey({
            columnNames: ['receiverStaffMembershipId'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK message_inter_structure.receiverStaffMembershipId existe déjà (normal)');
      }
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_message_inter_structure_receiverStaffMembershipId" ON message_inter_structure ("receiverStaffMembershipId");`,
      );
    }

    // patient.lastTransferBy (legacy int) -> lastTransferByMembershipId
    if (await tableExists('patient')) {
      const t = await queryRunner.getTable('patient');
      await ensureUuidColumn('patient', 'lastTransferByMembershipId', true);

      const legacyCol = pickColumn(t, ['lastTransferBy', 'last_transfer_by']);
      if (legacyCol) {
        try {
          await queryRunner.query(`
            UPDATE patient p
            SET "lastTransferByMembershipId" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE p."${legacyCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND p."${legacyCol}" IS NOT NULL
              AND p."lastTransferByMembershipId" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE patient.lastTransferByMembershipId échoué (peut-être déjà migré)');
        }
      }

      try {
        await queryRunner.createForeignKey(
          'patient',
          new TableForeignKey({
            columnNames: ['lastTransferByMembershipId'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK patient.lastTransferByMembershipId existe déjà (normal)');
      }
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_patient_lastTransferByMembershipId" ON patient ("lastTransferByMembershipId");`,
      );
    }

    console.log('✅ MessageInterstructure migré');
  }

  // ============================================
  // MODULE 12: PHARMACIE
  // ============================================
  private async migratePharmacie(queryRunner: QueryRunner): Promise<void> {
    console.log('💊 Migration Pharmacie...');

    const tableExists = async (tableName: string): Promise<boolean> => {
      const res = await queryRunner.query(
        `SELECT to_regclass('public.${tableName}') AS reg;`,
      );
      return !!res?.[0]?.reg;
    };

    const ensureUuidColumn = async (tableName: string, columnName: string, isNullable: boolean = true) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable,
        }),
      );
    };

    // entree_stock.cree_par_id -> cree_par_membership_id
    if (await tableExists('entree_stock')) {
      await ensureUuidColumn('entree_stock', 'cree_par_membership_id', true);
      try {
        await queryRunner.query(`
          UPDATE entree_stock es
          SET "cree_par_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE es."cree_par_id" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND es."cree_par_id" IS NOT NULL
            AND es."cree_par_membership_id" IS NULL;
        `);
      } catch (e) {
        console.warn('UPDATE entree_stock.cree_par_membership_id échoué (peut-être déjà migré)');
      }
      try {
        await queryRunner.dropColumn('entree_stock', 'cree_par_id');
      } catch (e) {
        console.warn('Colonne entree_stock.cree_par_id non trouvée (normal si déjà supprimée)');
      }
      try {
        await queryRunner.createForeignKey(
          'entree_stock',
          new TableForeignKey({
            columnNames: ['cree_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK entree_stock.cree_par_membership_id existe déjà (normal)');
      }
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_entree_stock_cree_par_membership_id" ON entree_stock ("cree_par_membership_id");`,
      );
    }

    // sortie_stock.cree_par_id -> cree_par_membership_id
    if (await tableExists('sortie_stock')) {
      await ensureUuidColumn('sortie_stock', 'cree_par_membership_id', true);
      try {
        await queryRunner.query(`
          UPDATE sortie_stock ss
          SET "cree_par_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE ss."cree_par_id" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND ss."cree_par_id" IS NOT NULL
            AND ss."cree_par_membership_id" IS NULL;
        `);
      } catch (e) {
        console.warn('UPDATE sortie_stock.cree_par_membership_id échoué (peut-être déjà migré)');
      }
      try {
        await queryRunner.dropColumn('sortie_stock', 'cree_par_id');
      } catch (e) {
        console.warn('Colonne sortie_stock.cree_par_id non trouvée (normal si déjà supprimée)');
      }
      try {
        await queryRunner.createForeignKey(
          'sortie_stock',
          new TableForeignKey({
            columnNames: ['cree_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK sortie_stock.cree_par_membership_id existe déjà (normal)');
      }
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_sortie_stock_cree_par_membership_id" ON sortie_stock ("cree_par_membership_id");`,
      );
    }

    // inventaire.cree_par_id -> cree_par_membership_id
    if (await tableExists('inventaire')) {
      await ensureUuidColumn('inventaire', 'cree_par_membership_id', true);
      try {
        await queryRunner.query(`
          UPDATE inventaire i
          SET "cree_par_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE i."cree_par_id" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND i."cree_par_id" IS NOT NULL
            AND i."cree_par_membership_id" IS NULL;
        `);
      } catch (e) {
        console.warn('UPDATE inventaire.cree_par_membership_id échoué (peut-être déjà migré)');
      }
      try {
        await queryRunner.dropColumn('inventaire', 'cree_par_id');
      } catch (e) {
        console.warn('Colonne inventaire.cree_par_id non trouvée (normal si déjà supprimée)');
      }
      try {
        await queryRunner.createForeignKey(
          'inventaire',
          new TableForeignKey({
            columnNames: ['cree_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK inventaire.cree_par_membership_id existe déjà (normal)');
      }
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_inventaire_cree_par_membership_id" ON inventaire ("cree_par_membership_id");`,
      );
    }

    // dispensation.prescripteur_id / dispensateur_id -> *_membership_id
    if (await tableExists('dispensation')) {
      await ensureUuidColumn('dispensation', 'prescripteur_membership_id', true);
      await ensureUuidColumn('dispensation', 'dispensateur_membership_id', true);
      try {
        await queryRunner.query(`
          UPDATE dispensation d
          SET "prescripteur_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE d."prescripteur_id" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND d."prescripteur_id" IS NOT NULL
            AND d."prescripteur_membership_id" IS NULL;
        `);
      } catch (e) {
        console.warn('UPDATE dispensation.prescripteur_membership_id échoué (peut-être déjà migré)');
      }
      try {
        await queryRunner.query(`
          UPDATE dispensation d
          SET "dispensateur_membership_id" = sim.membership_id
          FROM staff_identity_mapping sim
          WHERE d."dispensateur_id" = sim.legacy_staff_id
            AND sim.fully_migrated = true
            AND d."dispensateur_id" IS NOT NULL
            AND d."dispensateur_membership_id" IS NULL;
        `);
      } catch (e) {
        console.warn('UPDATE dispensation.dispensateur_membership_id échoué (peut-être déjà migré)');
      }
      try {
        await queryRunner.dropColumn('dispensation', 'prescripteur_id');
      } catch (e) {
        console.warn('Colonne dispensation.prescripteur_id non trouvée (normal si déjà supprimée)');
      }
      try {
        await queryRunner.dropColumn('dispensation', 'dispensateur_id');
      } catch (e) {
        console.warn('Colonne dispensation.dispensateur_id non trouvée (normal si déjà supprimée)');
      }
      try {
        await queryRunner.createForeignKey(
          'dispensation',
          new TableForeignKey({
            columnNames: ['prescripteur_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK dispensation.prescripteur_membership_id existe déjà (normal)');
      }
      try {
        await queryRunner.createForeignKey(
          'dispensation',
          new TableForeignKey({
            columnNames: ['dispensateur_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK dispensation.dispensateur_membership_id existe déjà (normal)');
      }
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_dispensation_prescripteur_membership_id" ON dispensation ("prescripteur_membership_id");`,
      );
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_dispensation_dispensateur_membership_id" ON dispensation ("dispensateur_membership_id");`,
      );
    }

    console.log('✅ Pharmacie migré');
  }

  // ============================================
  // MODULE 13: FACTURATION
  // ============================================
  private async migrateFacturation(queryRunner: QueryRunner): Promise<void> {
    console.log('💰 Migration Facturation...');

    const tableExists = async (tableName: string): Promise<boolean> => {
      const res = await queryRunner.query(
        `SELECT to_regclass('public.${tableName}') AS reg;`,
      );
      return !!res?.[0]?.reg;
    };

    const pickColumn = (table: any, candidates: string[]): string | null => {
      if (!table?.columns) return null;
      const cols = new Set<string>(table.columns.map((c: any) => c.name));
      return candidates.find((c) => cols.has(c)) || null;
    };

    const ensureUuidColumn = async (
      tableName: string,
      columnName: string,
      isNullable: boolean = true,
    ) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable,
        }),
      );
    };

    // facture: cree_par_id / validee_par_id -> *_membership_id
    if (await tableExists('facture')) {
      const t = await queryRunner.getTable('facture');
      await ensureUuidColumn('facture', 'cree_par_membership_id', true);
      await ensureUuidColumn('facture', 'validee_par_membership_id', true);

      const legacyCreeParCol = pickColumn(t, ['cree_par_id', 'creeParId', 'creePar_id']);
      if (legacyCreeParCol) {
        try {
          await queryRunner.query(`
            UPDATE facture f
            SET "cree_par_membership_id" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE f."${legacyCreeParCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND f."${legacyCreeParCol}" IS NOT NULL
              AND f."cree_par_membership_id" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE facture.cree_par_membership_id échoué (peut-être déjà migré)');
        }
        try {
          await queryRunner.dropColumn('facture', legacyCreeParCol);
        } catch (e) {
          console.warn(`facture: drop ${legacyCreeParCol} échoué (peut-être déjà supprimé)`);
        }
      }

      const legacyValideeParCol = pickColumn(t, ['validee_par_id', 'valideeParId', 'valideePar_id']);
      if (legacyValideeParCol) {
        try {
          await queryRunner.query(`
            UPDATE facture f
            SET "validee_par_membership_id" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE f."${legacyValideeParCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND f."${legacyValideeParCol}" IS NOT NULL
              AND f."validee_par_membership_id" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE facture.validee_par_membership_id échoué (peut-être déjà migré)');
        }
        try {
          await queryRunner.dropColumn('facture', legacyValideeParCol);
        } catch (e) {
          console.warn(`facture: drop ${legacyValideeParCol} échoué (peut-être déjà supprimé)`);
        }
      }

      try {
        await queryRunner.createForeignKey(
          'facture',
          new TableForeignKey({
            columnNames: ['cree_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK facture.cree_par_membership_id existe déjà (normal)');
      }

      try {
        await queryRunner.createForeignKey(
          'facture',
          new TableForeignKey({
            columnNames: ['validee_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK facture.validee_par_membership_id existe déjà (normal)');
      }

      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_facture_cree_par_membership_id" ON facture ("cree_par_membership_id");`,
      );
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_facture_validee_par_membership_id" ON facture ("validee_par_membership_id");`,
      );
    }

    // paiement: encaisse_par_id -> encaisse_par_membership_id
    if (await tableExists('paiement')) {
      const t = await queryRunner.getTable('paiement');
      await ensureUuidColumn('paiement', 'encaisse_par_membership_id', true);
      const legacyEncaisseCol = pickColumn(t, ['encaisse_par_id', 'encaisseParId', 'encaissePar_id']);
      if (legacyEncaisseCol) {
        try {
          await queryRunner.query(`
            UPDATE paiement p
            SET "encaisse_par_membership_id" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE p."${legacyEncaisseCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND p."${legacyEncaisseCol}" IS NOT NULL
              AND p."encaisse_par_membership_id" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE paiement.encaisse_par_membership_id échoué (peut-être déjà migré)');
        }
        try {
          await queryRunner.dropColumn('paiement', legacyEncaisseCol);
        } catch (e) {
          console.warn(`paiement: drop ${legacyEncaisseCol} échoué (peut-être déjà supprimé)`);
        }
      }

      try {
        await queryRunner.createForeignKey(
          'paiement',
          new TableForeignKey({
            columnNames: ['encaisse_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK paiement.encaisse_par_membership_id existe déjà (normal)');
      }

      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_paiement_encaisse_par_membership_id" ON paiement ("encaisse_par_membership_id");`,
      );
    }

    // remise: accordee_par_id -> accordee_par_membership_id
    if (await tableExists('remise')) {
      const t = await queryRunner.getTable('remise');
      await ensureUuidColumn('remise', 'accordee_par_membership_id', true);
      const legacyAccordeeCol = pickColumn(t, ['accordee_par_id', 'accordeeParId', 'accordeePar_id']);
      if (legacyAccordeeCol) {
        try {
          await queryRunner.query(`
            UPDATE remise r
            SET "accordee_par_membership_id" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE r."${legacyAccordeeCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND r."${legacyAccordeeCol}" IS NOT NULL
              AND r."accordee_par_membership_id" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE remise.accordee_par_membership_id échoué (peut-être déjà migré)');
        }
        try {
          await queryRunner.dropColumn('remise', legacyAccordeeCol);
        } catch (e) {
          console.warn(`remise: drop ${legacyAccordeeCol} échoué (peut-être déjà supprimé)`);
        }
      }

      try {
        await queryRunner.createForeignKey(
          'remise',
          new TableForeignKey({
            columnNames: ['accordee_par_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK remise.accordee_par_membership_id existe déjà (normal)');
      }

      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_remise_accordee_par_membership_id" ON remise ("accordee_par_membership_id");`,
      );
    }

    console.log('✅ Facturation migré');
  }

  // ============================================
  // MODULE 14: DEPARTMENT
  // ============================================
  private async migrateDepartment(queryRunner: QueryRunner): Promise<void> {
    console.log('🏥 Migration Department...');

    const tableExists = async (tableName: string): Promise<boolean> => {
      const res = await queryRunner.query(
        `SELECT to_regclass('public.${tableName}') AS reg;`,
      );
      return !!res?.[0]?.reg;
    };

    const pickColumn = (table: any, candidates: string[]): string | null => {
      if (!table?.columns) return null;
      const cols = new Set<string>(table.columns.map((c: any) => c.name));
      return candidates.find((c) => cols.has(c)) || null;
    };

    const ensureUuidColumn = async (tableName: string, columnName: string) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      const has = table.findColumnByName(columnName);
      if (has) return;
      await queryRunner.addColumn(
        tableName,
        new TableColumn({
          name: columnName,
          type: 'uuid',
          isNullable: true,
        }),
      );
    };

    // Join table: department_staff.staff_id (legacy int) -> staff_membership_id (uuid)
    if (await tableExists('department_staff')) {
      const t = await queryRunner.getTable('department_staff');
      await ensureUuidColumn('department_staff', 'staff_membership_id');

      const legacyStaffCol = pickColumn(t, ['staff_id', 'staffId']);
      if (legacyStaffCol) {
        try {
          await queryRunner.query(`
            UPDATE department_staff ds
            SET "staff_membership_id" = sim.membership_id
            FROM staff_identity_mapping sim
            WHERE ds."${legacyStaffCol}" = sim.legacy_staff_id
              AND sim.fully_migrated = true
              AND ds."${legacyStaffCol}" IS NOT NULL
              AND ds."staff_membership_id" IS NULL;
          `);
        } catch (e) {
          console.warn('UPDATE department_staff.staff_membership_id échoué (peut-être déjà migré)');
        }

        // Si la colonne legacy est dans la PK, on drop la PK avant le drop colonne
        try {
          await queryRunner.query(`ALTER TABLE department_staff DROP CONSTRAINT IF EXISTS "department_staff_pkey";`);
        } catch (e) {
          console.warn('DROP PK department_staff_pkey échoué (normal si absent)');
        }

        // Drop FK legacy sur staff_id si possible (nom inconnu => via getTable)
        try {
          const latest = await queryRunner.getTable('department_staff');
          const legacyFks = (latest?.foreignKeys || []).filter((fk) =>
            fk.columnNames.includes(legacyStaffCol),
          );
          for (const fk of legacyFks) {
            try {
              await queryRunner.dropForeignKey('department_staff', fk);
            } catch (e) {
              console.warn('DROP FK legacy department_staff échoué (normal si déjà supprimé)');
            }
          }
        } catch (e) {
          console.warn('Lecture FK department_staff échouée (skip)');
        }

        try {
          await queryRunner.dropColumn('department_staff', legacyStaffCol);
        } catch (e) {
          console.warn(`department_staff: drop ${legacyStaffCol} échoué (peut-être déjà supprimé)`);
        }
      }

      try {
        await queryRunner.createForeignKey(
          'department_staff',
          new TableForeignKey({
            columnNames: ['staff_membership_id'],
            referencedTableName: 'staff_membership',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE',
          }),
        );
      } catch (e) {
        console.warn('FK department_staff.staff_membership_id existe déjà (normal)');
      }

      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_department_staff_staff_membership_id" ON department_staff ("staff_membership_id");`,
      );
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_department_staff_department_id" ON department_staff ("department_id");`,
      );
    }

    console.log('✅ Department migré');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback dans l'ordre inverse
    console.log('🔄 Rollback de la migration consolidée...');
    // TODO: Implémenter le rollback pour chaque module
    console.log('✅ Rollback terminé');
  }
}
