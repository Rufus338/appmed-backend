import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

/**
 * Migration 2026-08-11 — Alignement du schéma `facture` avec l'entité TypeORM.
 *
 * Contexte : le PC de développement a été réinitialisé et la base n'a pas été
 * alignée avec le code. L'entité Facture référence des colonnes qui n'existaient
 * pas en base, ce qui provoquait :
 *   - `column facture.source_revenu does not exist`
 *   - `column facture.billing_anchor does not exist`
 *   - `column facture.followup_id does not exist`
 *
 * Cette migration est IDEMPOTENTE (ADD COLUMN IF NOT EXISTS) et NON DESTRUCTIVE :
 * elle ajoute les colonnes manquantes puis fait un backfill de `source_revenu`
 * depuis la colonne `type` pour les factures existantes (attribution automatique).
 */
export class AddFactureSourceRevenuBillingAnchor20260811000000 implements MigrationInterface {
  name = 'AddFactureSourceRevenuBillingAnchor20260811000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('facture');

    // ── Colonne source_revenu (CA par activité) ────────────────────────────
    if (table && !table.findColumnByName('source_revenu')) {
      await queryRunner.addColumn(
        'facture',
        new TableColumn({ name: 'source_revenu', type: 'varchar', length: '30', isNullable: true }),
      );
    }

    // ── Colonne billing_anchor (idempotence ADMISSION | JOUR_<n> | SORTIE) ─
    if (table && !table.findColumnByName('billing_anchor')) {
      await queryRunner.addColumn(
        'facture',
        new TableColumn({ name: 'billing_anchor', type: 'varchar', length: '50', isNullable: true }),
      );
    }

    // ── Colonne followup_id (lien suivi d'hospitalisation) ─────────────────
    if (table && !table.findColumnByName('followup_id')) {
      await queryRunner.addColumn(
        'facture',
        new TableColumn({ name: 'followup_id', type: 'int', isNullable: true }),
      );
    }

    // ── Colonne currency (devise) ──────────────────────────────────────────
    if (table && !table.findColumnByName('currency')) {
      await queryRunner.addColumn(
        'facture',
        new TableColumn({ name: 'currency', type: 'varchar', length: '10', isNullable: false, default: "'FC'" }),
      );
    }

    // ── Index pour les agrégations par activité ────────────────────────────
    const idx = table?.indices.find((i) => i.name === 'IDX_facture_source_revenu');
    if (!idx) {
      await queryRunner.createIndex(
        'facture',
        new TableIndex({
          name: 'IDX_facture_source_revenu',
          columnNames: ['user_id', 'source_revenu', 'dateFacture'],
        }),
      );
    }

    // ── Backfill : attribuer la source depuis le type (uniquement si NULL) ──
    await queryRunner.query(`
      UPDATE facture
      SET source_revenu = CASE
        WHEN type = 'CONSULTATION' THEN 'CONSULTATION'
        WHEN type = 'PHARMACIE'    THEN 'PHARMACIE'
        WHEN type = 'HOSPITALISATION' THEN 'HOSPITALISATION'
        WHEN type = 'ACTE_CHIRURGICAL' THEN 'ACTES_CHIRURGICAUX'
        WHEN type = 'EXAMEN' THEN 'LABORATOIRE'
        WHEN type = 'MIXTE' THEN 'AUTRE'
        ELSE 'AUTRE'
      END
      WHERE source_revenu IS NULL;
    `);

    // ── Backfill : billing_anchor pour les admissions existantes ───────────
    await queryRunner.query(`
      UPDATE facture
      SET billing_anchor = 'ADMISSION'
      WHERE hospitalization_id IS NOT NULL
        AND type = 'HOSPITALISATION'
        AND billing_anchor IS NULL
        AND followup_id IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Non destructif : on ne retire pas les colonnes (elles contiennent des données)
    // Si nécessaire, la restauration se fait via le backfill inverse.
  }
}
