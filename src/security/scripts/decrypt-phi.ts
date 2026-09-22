/**
 * 🔓 Déchiffrement des données PHI déjà stockées (passage au stockage en clair).
 *
 * Contexte : le chiffrement de niveau champ empêchait toute recherche SQL sur
 * les champs cliniques. Le chiffrement au repos est désormais **désactivé par
 * défaut** (`PHI_ENCRYPTION_ENABLED`) ; ce script réécrit en clair les valeurs
 * déjà chiffrées, sans toucher aux autres colonnes.
 *
 * Usage (dry-run par défaut : aucun écrit) :
 *   npm run phi:decrypt
 *   npm run phi:decrypt -- --apply
 *   npm run phi:decrypt -- --apply --table=consultation
 *   npm run phi:decrypt -- --apply --batch=500
 *
 * Garanties :
 * - sélection uniquement des lignes dont la colonne ressemble à une enveloppe
 *   chiffrée (`mediqora:enc:`), jamais de réécriture aveugle ;
 * - une valeur non déchiffrable est **comptée et listée** (id + colonne), jamais
 *   silencieusement ignorée ;
 * - aucune suppression : seule la valeur de la colonne est remplacée ;
 * - écriture par lots, avec progression.
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { appendFileSync, writeFileSync } from 'fs';
import { DataSource, EntityMetadata } from 'typeorm';
import { AppModule } from '../../app.module';
import { EncryptionService } from '../encryption/encryption.service';
import { PhiEncryptionSubscriber } from '../encryption/phi-encryption.subscriber';

interface Target {
  table: string;
  columns: Array<{ name: string; json: boolean }>;
}

function readArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function main(): Promise<void> {
  const logger = new Logger('PhiDecryptCli');
  const apply = hasFlag('apply');
  const onlyTable = readArg('table');
  const backupPath = readArg('backup');
  const batchSize = Math.min(Math.max(Number(readArg('batch') ?? 500), 1), 5000);

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const dataSource = app.get(DataSource);
    const encryption = app.get(EncryptionService);
    const subscriber = app.get(PhiEncryptionSubscriber);

    const targets = buildTargets(dataSource, subscriber.getEncryptionTargets())
      .filter((target) => !onlyTable || target.table === onlyTable);

    if (targets.length === 0) {
      logger.error(
        `Aucune table à traiter${onlyTable ? ` pour --table=${onlyTable}` : ''}.`,
      );
      process.exitCode = 1;
      return;
    }

    logger.log(
      apply
        ? `Mode ÉCRITURE — tables : ${targets.map((t) => t.table).join(', ')}`
        : `Mode simulation (ajoutez --apply pour écrire) — tables : ${targets
            .map((t) => t.table)
            .join(', ')}`,
    );

    let totalDecrypted = 0;
    let totalFailed = 0;

    if (backupPath) {
      writeFileSync(backupPath, '');
      logger.log(`Sauvegarde des valeurs chiffrées avant réécriture : ${backupPath}`);
    }

    for (const target of targets) {
      for (const column of target.columns) {
        const result = await processColumn(
          dataSource,
          encryption,
          target.table,
          column,
          { apply, batchSize, logger, backupPath },
        );
        totalDecrypted += result.decrypted;
        totalFailed += result.failed.length;
        for (const failure of result.failed.slice(0, 20)) {
          logger.warn(
            `NON DÉCHIFFRABLE ${target.table}.${column.name} id=${failure.id} : ${failure.reason}`,
          );
        }
        if (result.failed.length > 20) {
          logger.warn(
            `… ${result.failed.length - 20} autre(s) échec(s) sur ${target.table}.${column.name}`,
          );
        }
      }
    }

    logger.log(
      `Terminé : ${totalDecrypted} valeur(s) ${apply ? 'réécrite(s) en clair' : 'déchiffrable(s)'}, ${totalFailed} échec(s).`,
    );
    if (totalFailed > 0) {
      logger.warn(
        `${totalFailed} valeur(s) restent chiffrées et illisibles : clé de chiffrement d’origine indisponible. Elles devront être ressaisies.`,
      );
    }
  } finally {
    await app.close();
  }
}

/** Construit la liste table/colonnes à partir des métadonnées TypeORM. */
function buildTargets(
  dataSource: DataSource,
  configs: Array<{ entity: new () => unknown; fields: string[] }>,
): Target[] {
  const targets: Target[] = [];

  for (const config of configs) {
    const metadata: EntityMetadata | undefined = dataSource.entityMetadatas.find(
      (item) => item.target === config.entity,
    );
    if (!metadata) {
      continue;
    }

    const columns = config.fields
      .map((field) => {
        const column = metadata.columns.find(
          (item) => item.propertyName === field,
        );
        if (!column) {
          return null;
        }
        const type = String(column.type).toLowerCase();
        return { name: column.databaseName, json: type === 'json' || type === 'jsonb' };
      })
      .filter((value): value is { name: string; json: boolean } => value !== null);

    if (columns.length > 0) {
      targets.push({ table: metadata.tableName, columns });
    }
  }

  return targets;
}

async function processColumn(
  dataSource: DataSource,
  encryption: EncryptionService,
  table: string,
  column: { name: string; json: boolean },
  options: {
    apply: boolean;
    batchSize: number;
    logger: Logger;
    backupPath?: string;
  },
): Promise<{ decrypted: number; failed: Array<{ id: number; reason: string }> }> {
  const failed: Array<{ id: number; reason: string }> = [];
  let decrypted = 0;
  let lastId = 0;

  for (;;) {
    const rows: Array<{ id: number; value: unknown }> = await dataSource.query(
      `SELECT "id" AS id, "${column.name}" AS value
         FROM "${table}"
        WHERE "id" > $1
          AND "${column.name}" IS NOT NULL
          AND "${column.name}"::text LIKE '%mediqora:enc:%'
        ORDER BY "id" ASC
        LIMIT ${options.batchSize}`,
      [lastId],
    );

    if (rows.length === 0) {
      break;
    }
    lastId = Number(rows[rows.length - 1]!.id);

    // Réécriture par lots : un seul UPDATE multi-lignes par batch, sinon des
    // dizaines de milliers de requêtes unitaires rendent l'opération impraticable.
    const updates: Array<{ id: number; text: string }> = [];

    for (const row of rows) {
      const raw = row.value;
      const serialized =
        typeof raw === 'string' ? raw : JSON.stringify(raw ?? null);

      // Sauvegarde du chiffré AVANT toute réécriture : réécrire en clair est
      // irréversible, cette trace permet un retour arrière manuel.
      if (options.backupPath && options.apply) {
        appendFileSync(
          options.backupPath,
          `${JSON.stringify({
            table,
            column: column.name,
            id: Number(row.id),
            ciphertext: serialized,
          })}\n`,
        );
      }

      let plain: unknown;
      try {
        plain = encryption.decryptFromStorage(serialized as never);
      } catch (error) {
        failed.push({
          id: Number(row.id),
          reason: error instanceof Error ? error.message : String(error),
        });
        continue;
      }

      if (plain === null || plain === undefined) {
        failed.push({ id: Number(row.id), reason: 'Valeur déchiffrée vide' });
        continue;
      }

      const text = typeof plain === 'string' ? plain : JSON.stringify(plain);
      if (text.startsWith('mediqora:enc:') || /^"?mediqora:enc:/.test(text)) {
        failed.push({ id: Number(row.id), reason: 'Encore chiffré après déchiffrement' });
        continue;
      }

      decrypted += 1;

      if (options.apply) {
        updates.push({ id: Number(row.id), text });
      }
    }

    if (options.apply && updates.length > 0) {
      // Le type doit être explicite dans le VALUES, sinon PostgreSQL infère
      // `text` et refuse l'affectation vers jsonb.
      const cast = column.json ? '::jsonb' : '::text';
      const values = updates
        .map(
          (_, index) =>
            `($${index * 2 + 1}::int, $${index * 2 + 2}${cast})`,
        )
        .join(', ');
      const params = updates.flatMap((update) => [update.id, update.text]);
      await dataSource.query(
        `UPDATE "${table}" AS t
            SET "${column.name}" = v.text
           FROM (VALUES ${values}) AS v(id, text)
          WHERE t."id" = v.id`,
        params,
      );
    }

    options.logger.log(
      `${table}.${column.name} : ${decrypted} traitée(s), ${failed.length} échec(s) (id jusqu’à ${lastId})`,
    );
  }

  return { decrypted, failed };
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  });
