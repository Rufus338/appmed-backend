import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateCatalogueExamen20260724000000 implements MigrationInterface {
  name = 'CreateCatalogueExamen20260724000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'catalogue_examen',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'code', type: 'varchar', length: '50', isUnique: true },
          { name: 'nom', type: 'varchar', length: '255' },
          { name: 'type', type: 'varchar', length: '50' },
          { name: 'nature', type: 'varchar', length: '100' },
          { name: 'categorie', type: 'varchar', length: '100' },
          { name: 'prix', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'delaiEstime', type: 'varchar', length: '50', isNullable: true },
          { name: 'prerequis', type: 'varchar', length: '255', isNullable: true },
          { name: 'valeurNormale', type: 'varchar', length: '255', isNullable: true },
          { name: 'unite', type: 'varchar', length: '50', isNullable: true },
          { name: 'disponible', type: 'boolean', default: true },
          { name: 'isActive', type: 'boolean', default: true },
          { name: 'userId', type: 'int', isNullable: true },
          { name: 'createdAt', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updatedAt', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    // Seed — données initiales
    await queryRunner.query(`
      INSERT INTO "catalogue_examen" (code, nom, type, nature, categorie, prix, "delaiEstime", prerequis, "valeurNormale", unite, disponible) VALUES
      -- HÉMATOLOGIE
      ('NFS', 'Numération Formule Sanguine', 'BIOLOGIE', 'NFS', 'Hématologie', 15000, '2h', 'Aucun', 'Variable selon âge/sexe', 'G/L, %', true),
      ('VS', 'Vitesse de Sédimentation', 'BIOLOGIE', 'VS', 'Hématologie', 8000, '1h', 'Aucun', '< 20 mm/h', 'mm/h', true),
      -- BIOCHIMIE
      ('GLYC', 'Glycémie à jeun', 'BIOLOGIE', 'GLUCOSE', 'Biochimie', 8000, '1h', 'À jeun 8h', '0,70 - 1,10', 'g/L', true),
      ('CREAT', 'Créatinine', 'BIOLOGIE', 'CREATININE', 'Biochimie', 10000, '2h', 'Aucun', '7 - 13', 'mg/L', true),
      ('ALAT', 'Transaminases ALAT', 'BIOLOGIE', 'ALAT', 'Biochimie', 10000, '2h', 'Aucun', '< 40', 'UI/L', true),
      ('ASAT', 'Transaminases ASAT', 'BIOLOGIE', 'ASAT', 'Biochimie', 10000, '2h', 'Aucun', '< 40', 'UI/L', true),
      ('CHOL', 'Cholestérol Total', 'BIOLOGIE', 'CHOLESTEROL', 'Biochimie', 12000, '3h', 'À jeun 12h', '< 2,00', 'g/L', true),
      ('TRIG', 'Triglycérides', 'BIOLOGIE', 'TRIGLYCERIDES', 'Biochimie', 12000, '3h', 'À jeun 12h', '< 1,50', 'g/L', true),
      ('UREE', 'Urée', 'BIOLOGIE', 'UREE', 'Biochimie', 8000, '2h', 'Aucun', '0,15 - 0,45', 'g/L', true),
      ('IONO', 'Ionogramme (Na, K, Cl)', 'BIOLOGIE', 'SODIUM', 'Biochimie', 15000, '2h', 'Aucun', 'Na:135-145, K:3,5-5', 'mmol/L', true),
      ('CRP', 'Protéine C-Réactive', 'BIOLOGIE', 'CRP', 'Biochimie', 12000, '2h', 'Aucun', '< 6', 'mg/L', true),
      ('CALC', 'Calcémie', 'BIOLOGIE', 'CALCIUM', 'Biochimie', 10000, '2h', 'Aucun', '85 - 105', 'mg/L', true),
      ('ACUR', 'Acide Urique', 'BIOLOGIE', 'ACIDE_URIQUE', 'Biochimie', 10000, '2h', 'Aucun', '25 - 60', 'mg/L', true),
      ('FERR', 'Ferritine', 'BIOLOGIE', 'FERRITINE', 'Biochimie', 15000, '4h', 'Aucun', '20 - 250', 'ng/mL', true),
      -- HORMONOLOGIE
      ('TSH', 'Hormone Thyroïdienne TSH', 'BIOLOGIE', 'TSH', 'Hormonologie', 25000, '4h', 'Aucun', '0,4 - 4,0', 'mUI/L', true),
      ('PSA', 'Antigène Prostatique Spécifique', 'BIOLOGIE', 'PSA', 'Hormonologie', 20000, '4h', 'Aucun', '< 4', 'ng/mL', true),
      ('VITD', 'Vitamine D (25-OH)', 'BIOLOGIE', 'VITAMINE_D', 'Hormonologie', 30000, '4h', 'Aucun', '30 - 100', 'ng/mL', true),
      -- MICROBIOLOGIE
      ('HEMOC', 'Hémoculture', 'MICROBIOLOGIE', 'HEMOCULTURE', 'Microbiologie', 30000, '48-72h', 'Prélèvement stérile', 'Stérile', '—', true),
      ('ECBU', 'Examen Cytobactériologique Urines', 'MICROBIOLOGIE', 'ECBU', 'Microbiologie', 18000, '24-48h', '1ère urine du matin', '< 10⁴ UFC/mL', 'UFC/mL', true),
      ('COPRO', 'Coproculture', 'MICROBIOLOGIE', 'CULTURE_SELLES', 'Microbiologie', 20000, '48-72h', 'Selles fraîches', 'Pas de germes pathogènes', '—', true),
      ('ATB', 'Antibiogramme', 'MICROBIOLOGIE', 'ANTIBIOGRAMME', 'Microbiologie', 25000, '48-72h', 'Culture positive', 'Variable', '—', true),
      -- RADIOGRAPHIE
      ('RX-THX', 'Radiographie Thorax', 'IMAGERIE', 'RADIO_THORAX', 'Radiographie', 25000, '30min', 'Aucun', '—', '—', true),
      ('RX-ABD', 'Radiographie Abdomen', 'IMAGERIE', 'RADIO_ABDOMEN', 'Radiographie', 25000, '30min', 'À jeun', '—', '—', true),
      ('RX-COL', 'Radiographie Colonne', 'IMAGERIE', 'RADIO_COLONNE', 'Radiographie', 25000, '30min', 'Aucun', '—', '—', true),
      ('RX-MEM', 'Radiographie Membres', 'IMAGERIE', 'RADIO_MEMBRES', 'Radiographie', 20000, '30min', 'Aucun', '—', '—', true),
      -- ÉCHOGRAPHIE
      ('ECHO-ABD', 'Échographie Abdominale', 'IMAGERIE', 'ECHO_ABDOMINALE', 'Échographie', 40000, '30min', 'À jeun 6h', '—', '—', true),
      ('ECHO-CARD', 'Échographie Cardiaque', 'IMAGERIE', 'ECHO_CARDIAQUE', 'Échographie', 50000, '30min', 'Aucun', '—', '—', true),
      ('ECHO-THY', 'Échographie Thyroïdienne', 'IMAGERIE', 'ECHO_THYROIDIENNE', 'Échographie', 35000, '30min', 'Aucun', '—', '—', true),
      ('ECHO-OBS', 'Échographie Obstétricale', 'IMAGERIE', 'ECHO_OBSTETRICALE', 'Échographie', 45000, '30min', 'Vessie pleine', '—', '—', true),
      -- SCANNER
      ('SC-CER', 'Scanner Cérébral', 'IMAGERIE', 'SCANNER_CEREBRAL', 'Scanner', 120000, '1h', 'Aucun', '—', '—', true),
      ('SC-ABD', 'Scanner Abdominal', 'IMAGERIE', 'SCANNER_ABDOMEN', 'Scanner', 120000, '1h', 'À jeun 4h', '—', '—', true),
      ('SC-PEL', 'Scanner Pelvien', 'IMAGERIE', 'SCANNER_PELVIEN', 'Scanner', 120000, '1h', 'Vessie pleine', '—', '—', true);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('catalogue_examen', true);
  }
}
