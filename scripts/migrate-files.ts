/**
 * Script autonome de migration des fichiers locaux vers Cloudflare R2
 * Usage: npm run migrate:files
 *
 * Variables d'environnement requises:
 *   CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_ACCESS_KEY_ID,
 *   CLOUDFLARE_SECRET_ACCESS_KEY, CLOUDFLARE_R2_BUCKET_NAME, DATABASE_URL
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { DataSource } from 'typeorm';

// Charger le .env depuis la racine du projet (cwd lors de l'exécution avec ts-node)
const envPath = path.resolve(process.cwd(), '.env');
dotenv.config({ path: envPath });

// ─── Config ──────────────────────────────────────────────────────────────────

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID!;
const ACCESS_KEY = process.env.CLOUDFLARE_ACCESS_KEY_ID!;
const SECRET_KEY = process.env.CLOUDFLARE_SECRET_ACCESS_KEY!;
const BUCKET     = process.env.CLOUDFLARE_R2_BUCKET_NAME ?? 'mediqora-files';

if (!ACCOUNT_ID || !ACCESS_KEY || !SECRET_KEY) {
  console.error('❌ Variables Cloudflare R2 manquantes dans .env');
  process.exit(1);
}

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: ACCESS_KEY, secretAccessKey: SECRET_KEY },
});

const R2_BASE = `https://${ACCOUNT_ID}.r2.cloudflarestorage.com/${BUCKET}`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function mimeOf(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const map: Record<string, string> = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.png': 'image/png',  '.webp': 'image/webp',
    '.gif': 'image/gif',  '.pdf': 'application/pdf',
  };
  return map[ext] ?? 'application/octet-stream';
}

async function uploadToR2(localPath: string, folder: string): Promise<string> {
  const filename = path.basename(localPath);
  const key      = `${folder}/${filename}`;
  const body     = fs.readFileSync(localPath);

  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: mimeOf(filename),
    ACL: 'public-read' as any,
  }));

  return `${R2_BASE}/${key}`;
}

function isLocalPath(url: string | null | undefined): boolean {
  if (!url) return false;
  return url.startsWith('./') || url.startsWith('uploads/') ||
         url.startsWith('/uploads/') || (url.startsWith('/') && !url.startsWith('//'));
}

// ─── Database ────────────────────────────────────────────────────────────────

async function createDataSource(): Promise<DataSource> {
  const dbUrl = process.env.DATABASE_URL;
  const ds = new DataSource(
    dbUrl
      ? { type: 'postgres', url: dbUrl, ssl: { rejectUnauthorized: false } }
      : {
          type: 'postgres',
          host: process.env.DATABASE_HOST ?? 'localhost',
          port: Number(process.env.DATABASE_PORT ?? 5432),
          username: process.env.DATABASE_USERNAME ?? 'postgres',
          password: process.env.DATABASE_PASSWORD ?? '',
          database: process.env.DATABASE_NAME ?? 'mediqora_db',
        }
  );
  await ds.initialize();
  return ds;
}

// ─── Migration tasks ─────────────────────────────────────────────────────────

async function migrateColumn(
  ds: DataSource,
  table: string,
  idCol: string,
  urlCol: string,
  folder: string,
  label: string,
): Promise<void> {
  console.log(`\n── ${label} ──`);
  const rows: Array<{ id: any; url: string }> = await ds.query(
    `SELECT "${idCol}" AS id, "${urlCol}" AS url FROM "${table}"
     WHERE "${urlCol}" IS NOT NULL AND "${urlCol}" != ''`,
  );

  let migrated = 0, skipped = 0, errors = 0;

  for (const row of rows) {
    if (!isLocalPath(row.url)) { skipped++; continue; }

    // Resolve absolute path from URL like "/uploads/staff-photos/x.jpg"
    const relative = row.url.replace(/^\//, '');
    const localPath = path.resolve(process.cwd(), relative);

    if (!fs.existsSync(localPath)) {
      console.warn(`  ⚠️  Fichier introuvable (${row.id}): ${localPath}`);
      errors++;
      continue;
    }

    try {
      const r2Url = await uploadToR2(localPath, folder);
      await ds.query(
        `UPDATE "${table}" SET "${urlCol}" = $1 WHERE "${idCol}" = $2`,
        [r2Url, row.id],
      );
      fs.unlinkSync(localPath);
      console.log(`  ✅ ${row.id} → ${r2Url}`);
      migrated++;
    } catch (err: any) {
      console.error(`  ❌ Erreur (${row.id}): ${err.message}`);
      errors++;
    }
  }

  console.log(`  Résultat: ${migrated} migrés, ${skipped} déjà R2, ${errors} erreurs`);
}

async function migrateExamenFiles(ds: DataSource): Promise<void> {
  console.log('\n── Fichiers d\'examens ──');
  const rows: Array<{ id: number; fichiersResultats: any }> = await ds.query(
    `SELECT id, "fichiersResultats" FROM examens
     WHERE "fichiersResultats" IS NOT NULL`,
  );

  let migrated = 0, skipped = 0, errors = 0;

  for (const row of rows) {
    let fichiers: any[] = [];
    try {
      fichiers = typeof row.fichiersResultats === 'string'
        ? JSON.parse(row.fichiersResultats)
        : row.fichiersResultats;
    } catch { continue; }

    if (!Array.isArray(fichiers) || fichiers.length === 0) continue;

    let changed = false;
    for (const f of fichiers) {
      if (!f || !isLocalPath(f.chemin)) { skipped++; continue; }

      const relative = f.chemin.replace(/^\//, '');
      const localPath = path.resolve(process.cwd(), relative);

      if (!fs.existsSync(localPath)) {
        console.warn(`  ⚠️  Fichier introuvable (examen ${row.id}): ${localPath}`);
        errors++;
        continue;
      }

      try {
        const r2Url = await uploadToR2(localPath, 'examens');
        f.chemin = r2Url;
        fs.unlinkSync(localPath);
        console.log(`  ✅ examen ${row.id}: ${path.basename(localPath)} → R2`);
        migrated++;
        changed = true;
      } catch (err: any) {
        console.error(`  ❌ examen ${row.id}: ${err.message}`);
        errors++;
      }
    }

    if (changed) {
      await ds.query(
        `UPDATE examens SET "fichiersResultats" = $1 WHERE id = $2`,
        [JSON.stringify(fichiers), row.id],
      );
    }
  }

  console.log(`  Résultat: ${migrated} migrés, ${skipped} déjà R2, ${errors} erreurs`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log('🚀 Migration des fichiers vers Cloudflare R2');
  console.log(`   Bucket: ${BUCKET}\n`);

  const ds = await createDataSource();
  console.log('✅ Connexion base de données OK');

  try {
    // 1. Photos de profil staff (table identity)
    await migrateColumn(ds, 'identity', 'id', 'photo_url',  'staff-photos',   'Photos staff (identity)');

    // 2. Photos de profil structure (table user)
    await migrateColumn(ds, 'user',     'id', 'profilePhoto', 'profile-photos', 'Photos structures (user)');

    // 3. Fichiers d'examens (JSON array dans la colonne)
    await migrateExamenFiles(ds);

    console.log('\n✅ Migration complète terminée avec succès!');
  } finally {
    await ds.destroy();
  }
}

main().catch((err) => {
  console.error('\n❌ Erreur fatale:', err);
  process.exit(1);
});