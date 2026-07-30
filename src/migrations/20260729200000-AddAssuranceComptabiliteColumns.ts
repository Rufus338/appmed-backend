import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

export class AddAssuranceComptabiliteColumns20260729200000 implements MigrationInterface {
  name = 'AddAssuranceComptabiliteColumns20260729200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ajouter les colonnes comptables sur la table assurance
    const tableAssurance = await queryRunner.getTable('assurance');
    if (tableAssurance) {
      const colonnesAAjouter = [
        { name: 'montantTotalFacture', type: 'decimal', precision: 14, scale: 2, default: 0 },
        { name: 'montantTotalPaye', type: 'decimal', precision: 14, scale: 2, default: 0 },
        { name: 'montantRestantDu', type: 'decimal', precision: 14, scale: 2, default: 0 },
      ];

      for (const col of colonnesAAjouter) {
        const existe = tableAssurance.columns.find((c) => c.name === col.name);
        if (!existe) {
          await queryRunner.addColumn('assurance', new TableColumn({
            ...col,
            isNullable: true,
          }));
        }
      }
    }

    // 2. Vérifier que la colonne facture_id existe sur mouvement_caution
    const tableMvt = await queryRunner.getTable('mouvement_caution');
    if (tableMvt) {
      const colFactureId = tableMvt.columns.find((c) => c.name === 'facture_id');
      if (!colFactureId) {
        await queryRunner.addColumn('mouvement_caution', new TableColumn({
          name: 'facture_id',
          type: 'int',
          isNullable: true,
        }));

        // Ajouter la FK si la colonne vient d'être créée
        const fkExists = tableMvt.foreignKeys.find((fk) => 
          fk.columnNames.indexOf('facture_id') >= 0
        );
        if (!fkExists) {
          await queryRunner.createForeignKey('mouvement_caution', new TableForeignKey({
            columnNames: ['facture_id'],
            referencedTableName: 'facture',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          }));
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Supprimer les colonnes dans l'ordre inverse
    try { await queryRunner.dropColumn('mouvement_caution', 'facture_id'); } catch {}
    try { await queryRunner.dropColumn('assurance', 'montantRestantDu'); } catch {}
    try { await queryRunner.dropColumn('assurance', 'montantTotalPaye'); } catch {}
    try { await queryRunner.dropColumn('assurance', 'montantTotalFacture'); } catch {}
  }
}
