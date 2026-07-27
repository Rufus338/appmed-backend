import { MigrationInterface, QueryRunner, TableIndex, TableUnique } from 'typeorm';

export class AddFinancesIndexesAndConstraints20260725100000 implements MigrationInterface {
  name = 'AddFinancesIndexesAndConstraints20260725100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Index sur facture(user_id) ──
    const factureTable = await queryRunner.getTable('facture');
    if (factureTable && !factureTable.findColumnByName('user_id')) {
      // s'assurer que la colonne existe (elle existe déjà)
    }
    const idxFactureUser = factureTable?.indices.find(i => i.name === 'IDX_facture_user_id');
    if (!idxFactureUser && factureTable) {
      await queryRunner.createIndex('facture', new TableIndex({
        name: 'IDX_facture_user_id',
        columnNames: ['user_id'],
      }));
    }

    // ── Index sur facture(type) ──
    const idxFactureType = factureTable?.indices.find(i => i.name === 'IDX_facture_type');
    if (!idxFactureType && factureTable) {
      await queryRunner.createIndex('facture', new TableIndex({
        name: 'IDX_facture_type',
        columnNames: ['type'],
      }));
    }

    // ── Index sur facture(dateFacture) ──
    const idxFactureDate = factureTable?.indices.find(i => i.name === 'IDX_facture_date_facture');
    if (!idxFactureDate && factureTable) {
      await queryRunner.createIndex('facture', new TableIndex({
        name: 'IDX_facture_date_facture',
        columnNames: ['dateFacture'],
      }));
    }

    // ── Index sur facture(assurance_id) ──
    const idxFactureAssurance = factureTable?.indices.find(i => i.name === 'IDX_facture_assurance_id');
    if (!idxFactureAssurance && factureTable) {
      await queryRunner.createIndex('facture', new TableIndex({
        name: 'IDX_facture_assurance_id',
        columnNames: ['assurance_id'],
      }));
    }

    // ── Index sur paiement(statut) ──
    const paiementTable = await queryRunner.getTable('paiement');
    const idxPaiementStatut = paiementTable?.indices.find(i => i.name === 'IDX_paiement_statut');
    if (!idxPaiementStatut && paiementTable) {
      await queryRunner.createIndex('paiement', new TableIndex({
        name: 'IDX_paiement_statut',
        columnNames: ['statut'],
      }));
    }

    // ── Index sur paiement(modePaiement) ──
    const idxPaiementMode = paiementTable?.indices.find(i => i.name === 'IDX_paiement_mode_paiement');
    if (!idxPaiementMode && paiementTable) {
      await queryRunner.createIndex('paiement', new TableIndex({
        name: 'IDX_paiement_mode_paiement',
        columnNames: ['modePaiement'],
      }));
    }

    // ── Index sur prise_en_charge(user_id) ──
    const pecTable = await queryRunner.getTable('prise_en_charge');
    const idxPecUser = pecTable?.indices.find(i => i.name === 'IDX_pec_user_id');
    if (!idxPecUser && pecTable) {
      await queryRunner.createIndex('prise_en_charge', new TableIndex({
        name: 'IDX_pec_user_id',
        columnNames: ['user_id'],
      }));
    }

    // ── Index sur devis(user_id + numeroDevis) pour la contrainte UNIQUE ──
    const devisTable = await queryRunner.getTable('devis');
    const uniqueDevisNumero = devisTable?.uniques.find(u => u.name === 'UQ_devis_numero');
    if (!uniqueDevisNumero && devisTable) {
      await queryRunner.createUniqueConstraint('devis', new TableUnique({
        name: 'UQ_devis_numero',
        columnNames: ['user_id', 'numeroDevis'],
      }));
    }

    // ── Index sur devis(user_id) ──
    const idxDevisUser = devisTable?.indices.find(i => i.name === 'IDX_devis_user_id');
    if (!idxDevisUser && devisTable) {
      await queryRunner.createIndex('devis', new TableIndex({
        name: 'IDX_devis_user_id',
        columnNames: ['user_id'],
      }));
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Supprimer les index et contraintes dans l'ordre inverse
    const devisTable = await queryRunner.getTable('devis');
    if (devisTable) {
      const uq = devisTable.uniques.find(u => u.name === 'UQ_devis_numero');
      if (uq) await queryRunner.dropUniqueConstraint('devis', uq);
      const idx = devisTable.indices.find(i => i.name === 'IDX_devis_user_id');
      if (idx) await queryRunner.dropIndex('devis', 'IDX_devis_user_id');
    }

    const pecTable = await queryRunner.getTable('prise_en_charge');
    if (pecTable) {
      const idx = pecTable.indices.find(i => i.name === 'IDX_pec_user_id');
      if (idx) await queryRunner.dropIndex('prise_en_charge', 'IDX_pec_user_id');
    }

    const paiementTable = await queryRunner.getTable('paiement');
    if (paiementTable) {
      let idx = paiementTable.indices.find(i => i.name === 'IDX_paiement_statut');
      if (idx) await queryRunner.dropIndex('paiement', 'IDX_paiement_statut');
      idx = paiementTable.indices.find(i => i.name === 'IDX_paiement_mode_paiement');
      if (idx) await queryRunner.dropIndex('paiement', 'IDX_paiement_mode_paiement');
    }

    const factureTable = await queryRunner.getTable('facture');
    if (factureTable) {
      const indexNames = ['IDX_facture_user_id', 'IDX_facture_type', 'IDX_facture_date_facture', 'IDX_facture_assurance_id'];
      for (const name of indexNames) {
        const idx = factureTable.indices.find(i => i.name === name);
        if (idx) await queryRunner.dropIndex('facture', name);
      }
    }
  }
}
