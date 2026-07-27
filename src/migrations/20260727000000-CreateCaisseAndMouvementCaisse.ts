import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey, TableIndex } from 'typeorm';

export class CreateCaisseAndMouvementCaisse20260727000000 implements MigrationInterface {
  name = 'CreateCaisseAndMouvementCaisse20260727000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // === CAISSE ===
    const caisseExists = await queryRunner.hasTable('caisse');
    if (!caisseExists) {
      await queryRunner.createTable(
        new Table({
          name: 'caisse',
          columns: [
            { name: 'id', type: 'serial', isPrimary: true },
            { name: 'user_id', type: 'int', isNullable: false },
            { name: 'dateOuverture', type: 'date', isNullable: false },
            { name: 'dateFermeture', type: 'timestamp', isNullable: true },
            { name: 'statut', type: 'varchar', length: '20', default: "'FERMEE'" },
            { name: 'fondInitial', type: 'decimal', precision: 14, scale: 2, default: 0 },
            { name: 'totalRecettes', type: 'decimal', precision: 14, scale: 2, default: 0 },
            { name: 'totalDepenses', type: 'decimal', precision: 14, scale: 2, default: 0 },
            { name: 'soldeTheorique', type: 'decimal', precision: 14, scale: 2, default: 0 },
            { name: 'soldeReel', type: 'decimal', precision: 14, scale: 2, default: 0 },
            { name: 'ecart', type: 'decimal', precision: 14, scale: 2, default: 0 },
            { name: 'notesFermeture', type: 'text', isNullable: true },
            { name: 'ouverte_par_membership_id', type: 'uuid', isNullable: true },
            { name: 'fermee_par_membership_id', type: 'uuid', isNullable: true },
            { name: 'createdAt', type: 'timestamp', default: 'now()' },
            { name: 'updatedAt', type: 'timestamp', default: 'now()' },
          ],
        }),
        true,
      );

      await queryRunner.createIndex(
        'caisse',
        new TableIndex({
          name: 'IDX_caisse_user_date',
          columnNames: ['user_id', 'dateOuverture'],
        }),
      );

      await queryRunner.createForeignKey(
        'caisse',
        new TableForeignKey({
          columnNames: ['user_id'],
          referencedTableName: 'user',
          referencedColumnNames: ['id'],
          onDelete: 'CASCADE',
        }),
      );

      await queryRunner.createForeignKey(
        'caisse',
        new TableForeignKey({
          columnNames: ['ouverte_par_membership_id'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL',
        }),
      );

      await queryRunner.createForeignKey(
        'caisse',
        new TableForeignKey({
          columnNames: ['fermee_par_membership_id'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL',
        }),
      );
    }

    // === MOUVEMENT CAISSE ===
    const mouvementExists = await queryRunner.hasTable('mouvement_caisse');
    if (!mouvementExists) {
      await queryRunner.createTable(
        new Table({
          name: 'mouvement_caisse',
          columns: [
            { name: 'id', type: 'serial', isPrimary: true },
            { name: 'caisse_id', type: 'int', isNullable: false },
            { name: 'type', type: 'varchar', length: '20', isNullable: false },
            { name: 'montant', type: 'decimal', precision: 14, scale: 2, isNullable: false },
            { name: 'description', type: 'text', isNullable: true },
            { name: 'factureId', type: 'int', isNullable: true },
            { name: 'modePaiement', type: 'varchar', length: '20', isNullable: true },
            { name: 'effectue_par_membership_id', type: 'uuid', isNullable: true },
            { name: 'dateMouvement', type: 'timestamp', default: 'now()' },
            { name: 'createdAt', type: 'timestamp', default: 'now()' },
          ],
        }),
        true,
      );

      await queryRunner.createIndex(
        'mouvement_caisse',
        new TableIndex({
          name: 'IDX_mouvement_caisse_caisse',
          columnNames: ['caisse_id'],
        }),
      );

      await queryRunner.createForeignKey(
        'mouvement_caisse',
        new TableForeignKey({
          columnNames: ['caisse_id'],
          referencedTableName: 'caisse',
          referencedColumnNames: ['id'],
          onDelete: 'CASCADE',
        }),
      );

      await queryRunner.createForeignKey(
        'mouvement_caisse',
        new TableForeignKey({
          columnNames: ['effectue_par_membership_id'],
          referencedTableName: 'staff_membership',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL',
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop mouvement_caisse first (FK dependency)
    await queryRunner.dropTable('mouvement_caisse', true, true);
    await queryRunner.dropTable('caisse', true, true);
  }
}
