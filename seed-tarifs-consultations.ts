/**
 * Script de seed : Tarifs de consultation par département
 *
 * Usage :
 *   npx ts-node seed-tarifs-consultations.ts
 *   OU (via NestJS)
 *   npx nest build && node dist/seed-tarifs-consultations.js
 *
 * Ce script crée automatiquement les tarifs de consultation pour
 * TOUS les départements de TOUS les établissements (userId).
 */
import { DataSource } from 'typeorm';

const tariffSeeds = [
  // Tarif par défaut (fallback)
  {
    type: 'CONSULTATION_GENERALE',
    categorie: 'CONSULTATION',
    code: 'CONS-GEN',
    libelle: 'Consultation générale',
    description: null,
    prixHT: 50.00,
    tauxTVA: 16.00,
    prixTTC: 58.00,
    serviceConcerne: null,
  },
  // Tarifs spécialisés par département
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-MEDINT', libelle: 'Consultation spécialisée - Médecine Interne', prixHT: 80.00, prixTTC: 92.80, serviceConcerne: 'Médecine Interne' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-PED', libelle: 'Consultation spécialisée - Pédiatrie', prixHT: 75.00, prixTTC: 87.00, serviceConcerne: 'Pédiatrie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-GYN', libelle: 'Consultation spécialisée - Gynéco-Obstétrique', prixHT: 100.00, prixTTC: 116.00, serviceConcerne: 'Gynéco-Obstétrique' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-CHIR', libelle: 'Consultation spécialisée - Chirurgie', prixHT: 100.00, prixTTC: 116.00, serviceConcerne: 'Chirurgie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-ORL', libelle: 'Consultation spécialisée - ORL', prixHT: 70.00, prixTTC: 81.20, serviceConcerne: 'ORL' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-OPHT', libelle: 'Consultation spécialisée - Ophtalmologie', prixHT: 80.00, prixTTC: 92.80, serviceConcerne: 'Ophtalmologie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-DERM', libelle: 'Consultation spécialisée - Dermatologie', prixHT: 70.00, prixTTC: 81.20, serviceConcerne: 'Dermatologie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-NEURO', libelle: 'Consultation spécialisée - Neurologie', prixHT: 100.00, prixTTC: 116.00, serviceConcerne: 'Neurologie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-PSYCH', libelle: 'Consultation spécialisée - Psychiatrie', prixHT: 85.00, prixTTC: 98.60, serviceConcerne: 'Psychiatrie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-ONCO', libelle: 'Consultation spécialisée - Oncologie', prixHT: 120.00, prixTTC: 139.20, serviceConcerne: 'Oncologie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-STOM', libelle: 'Consultation spécialisée - Stomatologie', prixHT: 60.00, prixTTC: 69.60, serviceConcerne: 'Stomatologie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-DENT', libelle: 'Consultation spécialisée - Dentisterie', prixHT: 50.00, prixTTC: 58.00, serviceConcerne: 'Dentisterie' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-KINE', libelle: 'Consultation spécialisée - Kinésithérapie', prixHT: 50.00, prixTTC: 58.00, serviceConcerne: 'Kinésithérapie' },
  { type: 'CONSULTATION_URGENCE', categorie: 'CONSULTATION', code: 'CONS-URG', libelle: 'Consultation - Urgences', prixHT: 150.00, prixTTC: 174.00, serviceConcerne: 'Urgences' },
  { type: 'CONSULTATION_SPECIALISEE', categorie: 'CONSULTATION', code: 'CONS-SPE-AUTRE', libelle: 'Consultation spécialisée - Autre', prixHT: 70.00, prixTTC: 81.20, serviceConcerne: 'Autre' },
  // Suivi
  { type: 'CONSULTATION_SUIVI', categorie: 'CONSULTATION', code: 'CONS-SUIVI', libelle: 'Consultation de suivi', prixHT: 35.00, prixTTC: 40.60, serviceConcerne: null },
];

async function seedTarifs() {
  console.log('🔌 Connexion à la base de données...');

  const ds = new DataSource({
    type: 'postgres',
    host: process.env.DATABASE_HOST || 'ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech',
    port: Number(process.env.DATABASE_PORT) || 5432,
    username: process.env.DATABASE_USERNAME || 'neondb_owner',
    password: process.env.DATABASE_PASSWORD || 'npg_EA9MIfFu3xbm',
    database: process.env.DATABASE_NAME || 'neondb',
    ssl: { rejectUnauthorized: false },
  });

  await ds.initialize();
  console.log('✅ Connecté à Neon PostgreSQL');

  // Récupérer tous les utilisateurs (établissements)
  const users = await ds.query(`SELECT id, email FROM "user" ORDER BY id`);
  console.log(`👥 ${users.length} établissement(s) trouvé(s)\n`);

  let totalCreated = 0;
  let totalSkipped = 0;

  for (const user of users) {
    console.log(`━━━ Établissement #${user.id} — ${user.email || 'N/A'} ━━━`);

    for (const tariff of tariffSeeds) {
      // Vérifier si le tarif existe déjà pour cet utilisateur
      const existing = await ds.query(
        `SELECT id FROM tarif WHERE user_id = $1 AND code = $2`,
        [user.id, tariff.code],
      );

      if (existing.length > 0) {
        console.log(`  ⏭️  ${tariff.code} — déjà existant`);
        totalSkipped++;
        continue;
      }

      await ds.query(
        `INSERT INTO tarif (user_id, type, categorie, code, libelle, description, "prixHT", "tauxTVA", "prixTTC", "serviceConcerne", "isActive")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)`,
        [
          user.id,
          tariff.type,
          tariff.categorie,
          tariff.code,
          tariff.libelle,
          tariff.description || null,
          tariff.prixHT,
          16.00,
          tariff.prixTTC,
          tariff.serviceConcerne || null,
        ],
      );
      console.log(`  ✅ ${tariff.code} — ${tariff.libelle} (${tariff.prixHT} FC)`);
      totalCreated++;
    }
    console.log('');
  }

  console.log(`📊 Bilan : ${totalCreated} créés, ${totalSkipped} déjà existants`);

  // Vérification
  const count = await ds.query(
    `SELECT COUNT(*) as cnt FROM tarif WHERE type LIKE 'CONSULTATION%'`,
  );
  console.log(`📋 Total tarifs consultation en base : ${count[0]?.cnt || 0}`);

  await ds.destroy();
  console.log('✅ Seed terminé !');
}

seedTarifs().catch((err) => {
  console.error('❌ Erreur :', err.message);
  process.exit(1);
});
