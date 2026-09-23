import { readFileSync } from 'fs';

/**
 * Construit les options TLS PostgreSQL de manière sûre et configurable.
 *
 * - Par défaut : `rejectUnauthorized: true` (vérification du certificat).
 * - CA personnalisé : `DATABASE_SSL_CA` (PEM ou base64) ou
 *   `DATABASE_SSL_CA_FILE` (chemin). Utile quand le runtime Node ne possède
 *   pas la racine/intermédiaire (ex. image Alpine).
 * - Désactivation explicite uniquement : `DATABASE_SSL_REJECT_UNAUTHORIZED=false`.
 *
 * ✅ Aucune désactivation silencieuse : si la vérification échoue, l'opérateur
 * doit fournir un CA ou désactiver EXPLICITEMENT.
 */
export interface PostgresSslOptions {
  rejectUnauthorized: boolean;
  ca?: string;
}

export function buildPostgresSslOptions(
  rejectUnauthorizedEnv: string | undefined = process.env
    .DATABASE_SSL_REJECT_UNAUTHORIZED,
): PostgresSslOptions {
  const rejectUnauthorized = rejectUnauthorizedEnv !== 'false';

  let ca: string | undefined;

  const inlineCa = process.env.DATABASE_SSL_CA;
  const caFile = process.env.DATABASE_SSL_CA_FILE;

  if (inlineCa) {
    ca = inlineCa.includes('BEGIN CERTIFICATE')
      ? inlineCa
      : Buffer.from(inlineCa, 'base64').toString('utf8');
  } else if (caFile) {
    try {
      ca = readFileSync(caFile, 'utf8');
    } catch {
      ca = undefined;
    }
  }

  const options: PostgresSslOptions = { rejectUnauthorized };
  if (ca) {
    options.ca = ca;
  }
  return options;
}
