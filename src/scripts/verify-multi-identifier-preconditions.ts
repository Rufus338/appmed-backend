/**
 * 🔎 verify-multi-identifier-preconditions
 *
 * À exécuter AVANT la migration `AddMultiIdentifierStaffSupport`.
 * Vérifie les préconditions de données pour l'ajout de l'email nullable
 * et des index uniques partiels sur `email` / `phone_e164`.
 *
 * Usage: npm run verify:multi-identifier
 *
 * Sortie: code 1 si un blocage est détecté (doublons d'identifiants),
 * code 0 sinon. Les avertissements n'empêchent pas la migration.
 */
import AppDataSource from '../data-source';

interface CountRow {
  count: string;
}

interface DuplicateRow {
  value: string;
  count: string;
}

async function main(): Promise<void> {
  await AppDataSource.initialize();
  const runner = AppDataSource.createQueryRunner();
  const blocking: string[] = [];
  const warnings: string[] = [];

  try {
    // 1. AuthAccount sans email (bloquant avec l'ancien NOT NULL, attendu = 0)
    const nullEmailRows = (await runner.query(`
      SELECT COUNT(*)::text AS count FROM auth_account WHERE email IS NULL
    `)) as CountRow[];
    const nullEmailAuth = nullEmailRows[0]?.count ?? '0';
    console.log(`- auth_account avec email NULL : ${nullEmailAuth}`);
    if (Number(nullEmailAuth) > 0) {
      warnings.push(
        `${nullEmailAuth} AuthAccount déjà sans email (migration email nullable cohérente)`,
      );
    }

    // 2. Doublons email (insensible casse) — bloquant avant index unique partiel
    const dupEmails = (await runner.query(`
      SELECT lower(email) AS value, COUNT(*)::text AS count
      FROM identity
      WHERE email IS NOT NULL AND deleted_at IS NULL
      GROUP BY lower(email)
      HAVING COUNT(*) > 1
    `)) as DuplicateRow[];
    if (dupEmails.length > 0) {
      blocking.push(
        `${dupEmails.length} email(s) en doublon dans identity : ${dupEmails
          .slice(0, 10)
          .map((d) => d.value)
          .join(', ')}`,
      );
    }
    console.log(`- doublons email (identity) : ${dupEmails.length}`);

    const dupAuthEmails = (await runner.query(`
      SELECT lower(email) AS value, COUNT(*)::text AS count
      FROM auth_account
      WHERE email IS NOT NULL
      GROUP BY lower(email)
      HAVING COUNT(*) > 1
    `)) as DuplicateRow[];
    if (dupAuthEmails.length > 0) {
      blocking.push(
        `${dupAuthEmails.length} email(s) en doublon dans auth_account : ${dupAuthEmails
          .slice(0, 10)
          .map((d) => d.value)
          .join(', ')}`,
      );
    }
    console.log(`- doublons email (auth_account) : ${dupAuthEmails.length}`);

    // 3. Doublons téléphone E.164 (normalisation légère : suppression espaces)
    const dupPhones = (await runner.query(`
      SELECT regexp_replace(phone, '\\s', '', 'g') AS value, COUNT(*)::text AS count
      FROM identity
      WHERE phone IS NOT NULL
        AND deleted_at IS NULL
        AND regexp_replace(phone, '\\s', '', 'g') ~ '^\\+[1-9][0-9]{6,14}$'
      GROUP BY regexp_replace(phone, '\\s', '', 'g')
      HAVING COUNT(*) > 1
    `)) as DuplicateRow[];
    if (dupPhones.length > 0) {
      warnings.push(
        `${dupPhones.length} téléphone(s) E.164 en doublon (non bloquant tant que phone_verified=false) : ${dupPhones
          .slice(0, 10)
          .map((d) => d.value)
          .join(', ')}`,
      );
    }
    console.log(`- doublons téléphone E.164 (identity) : ${dupPhones.length}`);

    // 4. Une identity avec plusieurs memberships ACTIVE sur la même structure
    //    (violerait UQ_MEMBERSHIP_ACTIVE)
    const dupActiveMemberships = (await runner.query(`
      SELECT identity_id || ':' || structure_id AS value, COUNT(*)::text AS count
      FROM staff_membership
      WHERE status = 'ACTIVE' AND deleted_at IS NULL
      GROUP BY identity_id, structure_id
      HAVING COUNT(*) > 1
    `)) as DuplicateRow[];
    if (dupActiveMemberships.length > 0) {
      blocking.push(
        `${dupActiveMemberships.length} membership(s) ACTIVE en doublon (identity+structure)`,
      );
    }
    console.log(
      `- memberships ACTIVE en doublon : ${dupActiveMemberships.length}`,
    );

    // 5. Memberships avec plus d'un rôle actif (incohérence règle "un seul rôle")
    const multiRole = (await runner.query(`
      SELECT membership_id AS value, COUNT(*)::text AS count
      FROM membership_role
      WHERE is_revoked = false
        AND valid_from <= now()
        AND (valid_to IS NULL OR valid_to > now())
      GROUP BY membership_id
      HAVING COUNT(*) > 1
    `)) as DuplicateRow[];
    if (multiRole.length > 0) {
      warnings.push(
        `${multiRole.length} membership(s) ont plusieurs rôles actifs (à normaliser avant createDirectStaff)`,
      );
    }
    console.log(`- memberships multi-rôles actifs : ${multiRole.length}`);

    // 6. Identifiants manquants : ni email ni téléphone exploitable
    const noIdentifierRows = (await runner.query(`
      SELECT COUNT(*)::text AS count
      FROM identity
      WHERE deleted_at IS NULL
        AND (email IS NULL OR email = '')
        AND (phone IS NULL OR phone = '')
    `)) as CountRow[];
    const noIdentifier = noIdentifierRows[0]?.count ?? '0';
    if (Number(noIdentifier) > 0) {
      warnings.push(
        `${noIdentifier} identity(ies) sans aucun identifiant (email/téléphone)`,
      );
    }
    console.log(`- identity sans identifiant : ${noIdentifier}`);
  } finally {
    await runner.release();
    await AppDataSource.destroy();
  }

  console.log('\n============================');
  if (warnings.length > 0) {
    console.log('⚠️  Avertissements:');
    warnings.forEach((w) => console.log(`   - ${w}`));
  }
  if (blocking.length > 0) {
    console.error('\n❌ BLOCAGES — corriger avant migration:');
    blocking.forEach((b) => console.error(`   - ${b}`));
    process.exitCode = 1;
    return;
  }
  console.log('✅ Préconditions OK — migration possible.');
}

main().catch((error) => {
  console.error('❌ Erreur vérification préconditions:', error);
  process.exit(1);
});
