import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class PharmaciePhase0Foundations20260721000000 implements MigrationInterface {
  name = 'PharmaciePhase0Foundations20260721000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // =====================================================
    // 1. Table depot — Dépôts multi-site
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'depot',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'nom', type: 'varchar', length: '100' },
          { name: 'code', type: 'varchar', length: '50' },
          { name: 'emplacement', type: 'varchar', length: '200', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('depot', new TableIndex({ name: 'IDX_depot_user', columnNames: ['user_id'] }));

    await queryRunner.createForeignKey('depot', new TableForeignKey({
      columnNames: ['user_id'],
      referencedTableName: '"user"',
      referencedColumnNames: ['id'],
      onDelete: 'CASCADE',
    }));

    // =====================================================
    // 2. Table lot_medicament — Traçabilité réglementaire
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'lot_medicament',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'numero_lot', type: 'varchar', length: '100' },
          { name: 'medicament_id', type: 'int' },
          { name: 'depot_id', type: 'int' },
          { name: 'quantite_initiale', type: 'int' },
          { name: 'quantite_disponible', type: 'int' },
          { name: 'date_peremption', type: 'date' },
          { name: 'date_reception', type: 'date' },
          { name: 'prix_achat_unitaire', type: 'decimal', precision: 10, scale: 2, isNullable: true },
          { name: 'fournisseur', type: 'varchar', length: '100', isNullable: true },
          { name: 'statut', type: 'varchar', length: '20', default: "'ACTIF'" },
          { name: 'motif_rappel', type: 'text', isNullable: true },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('lot_medicament', new TableIndex({ name: 'IDX_lot_numero', columnNames: ['numero_lot'] }));
    await queryRunner.createIndex('lot_medicament', new TableIndex({ name: 'IDX_lot_peremption', columnNames: ['date_peremption'] }));
    await queryRunner.createIndex('lot_medicament', new TableIndex({ name: 'IDX_lot_medicament', columnNames: ['medicament_id'] }));
    await queryRunner.createIndex('lot_medicament', new TableIndex({ name: 'IDX_lot_depot', columnNames: ['depot_id'] }));

    await queryRunner.createForeignKey('lot_medicament', new TableForeignKey({
      columnNames: ['medicament_id'], referencedTableName: 'medicament', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('lot_medicament', new TableForeignKey({
      columnNames: ['depot_id'], referencedTableName: 'depot', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('lot_medicament', new TableForeignKey({
      columnNames: ['user_id'], referencedTableName: '"user"', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // =====================================================
    // 3. Table ligne_ordonnance — Prescription structurée
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'ligne_ordonnance',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'ordonnance_id', type: 'int' },
          { name: 'medicament_id', type: 'int', isNullable: true },
          { name: 'nom_medicament', type: 'varchar', length: '200', isNullable: true },
          { name: 'dosage', type: 'varchar', length: '100', isNullable: true },
          { name: 'frequence', type: 'varchar', length: '100', isNullable: true },
          { name: 'duree', type: 'varchar', length: '100', isNullable: true },
          { name: 'voie_administration', type: 'varchar', length: '50', isNullable: true },
          { name: 'quantite_prescrite', type: 'int' },
          { name: 'quantite_delivree', type: 'int', default: 0 },
          { name: 'statut', type: 'varchar', length: '30', default: "'EN_ATTENTE'" },
          { name: 'commentaire_validation', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('ligne_ordonnance', new TableIndex({ name: 'IDX_ligne_ordo_ordonnance', columnNames: ['ordonnance_id'] }));
    await queryRunner.createIndex('ligne_ordonnance', new TableIndex({ name: 'IDX_ligne_ordo_medicament', columnNames: ['medicament_id'] }));

    await queryRunner.createForeignKey('ligne_ordonnance', new TableForeignKey({
      columnNames: ['ordonnance_id'], referencedTableName: 'ordonnance', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('ligne_ordonnance', new TableForeignKey({
      columnNames: ['medicament_id'], referencedTableName: 'medicament', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    // =====================================================
    // 4. Table mouvement_stock_historique — Audit trail
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'mouvement_stock_historique',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'type', type: 'varchar', length: '30' },
          { name: 'medicament_id', type: 'int' },
          { name: 'lot_id', type: 'int', isNullable: true },
          { name: 'depot_id', type: 'int' },
          { name: 'quantite_avant', type: 'int' },
          { name: 'quantite_apres', type: 'int' },
          { name: 'quantite_mouvement', type: 'int' },
          { name: 'motif', type: 'text', isNullable: true },
          { name: 'effectue_par_membership_id', type: 'uuid', isNullable: true },
          { name: 'adresse_ip', type: 'varchar', length: '50', isNullable: true },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mouvement_stock_historique', new TableIndex({ name: 'IDX_mvt_medicament_date', columnNames: ['medicament_id', 'created_at'] }));
    await queryRunner.createIndex('mouvement_stock_historique', new TableIndex({ name: 'IDX_mvt_depot_date', columnNames: ['depot_id', 'created_at'] }));
    await queryRunner.createIndex('mouvement_stock_historique', new TableIndex({ name: 'IDX_mvt_user_date', columnNames: ['user_id', 'created_at'] }));

    await queryRunner.createForeignKey('mouvement_stock_historique', new TableForeignKey({
      columnNames: ['medicament_id'], referencedTableName: 'medicament', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('mouvement_stock_historique', new TableForeignKey({
      columnNames: ['lot_id'], referencedTableName: 'lot_medicament', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('mouvement_stock_historique', new TableForeignKey({
      columnNames: ['depot_id'], referencedTableName: 'depot', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('mouvement_stock_historique', new TableForeignKey({
      columnNames: ['effectue_par_membership_id'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('mouvement_stock_historique', new TableForeignKey({
      columnNames: ['user_id'], referencedTableName: '"user"', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // =====================================================
    // 5. Seed — Créer un dépôt par défaut pour les structures existantes
    // =====================================================
    await queryRunner.query(`
      INSERT INTO depot (nom, code, is_active, user_id)
      SELECT 'Pharmacie Centrale', 'PH-CENTRALE', TRUE, u.id
      FROM "user" u
      WHERE u."isActive" = TRUE
        AND u."isDeleted" = FALSE
        AND NOT EXISTS (SELECT 1 FROM depot d WHERE d.user_id = u.id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('mouvement_stock_historique', true);
    await queryRunner.dropTable('ligne_ordonnance', true);
    await queryRunner.dropTable('lot_medicament', true);
    await queryRunner.dropTable('depot', true);
  }
}
