import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🔤 Normalisation de texte pour la recherche médicale.
 *
 * Objectif : rendre la recherche **insensible aux accents et à la casse** côté
 * SQL (« fievre » doit trouver « Fièvre », « paludisme » doit trouver
 * « Paludisme »). Le chiffrement de niveau champ étant désactivé, les champs
 * cliniques sont désormais en clair et donc directement interrogeables.
 *
 * `unaccent()` n'est pas utilisée : elle exige une extension que toutes les
 * instances n'autorisent pas. On utilise `translate()` (déterministe, sans
 * dépendance) avec une table de correspondance limitée aux diacritiques
 * français, puis on réduit toute ponctuation à un espace unique.
 *
 * La fonction est IMMUTABLE : utilisable dans un index d'expression si besoin.
 */
export class AddSearchNormalizeFunction20260918001400
  implements MigrationInterface
{
  name = 'AddSearchNormalizeFunction20260918001400';

  /** 28 caractères accentués → 28 équivalents ASCII (même longueur exigée par translate). */
  private static readonly ACCENTED = 'àáâãäåçèéêëìíîïñòóôõöøùúûüýÿ';
  private static readonly PLAIN = 'aaaaaaceeeeiiiinoooooouuuuyy';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (
      AddSearchNormalizeFunction20260918001400.ACCENTED.length !==
      AddSearchNormalizeFunction20260918001400.PLAIN.length
    ) {
      // Garde-fou : translate() tronquerait silencieusement la table.
      throw new Error(
        'Table de normalisation incohérente : les deux chaînes doivent avoir la même longueur',
      );
    }

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "search_normalize"(input text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE
      AS $$
        SELECT btrim(
          regexp_replace(
            lower(
              translate(
                coalesce(input, ''),
                '${AddSearchNormalizeFunction20260918001400.ACCENTED}',
                '${AddSearchNormalizeFunction20260918001400.PLAIN}'
              )
            ),
            '[^a-z0-9]+',
            ' ',
            'g'
          )
        )
      $$;
    `);

    // Vérification immédiate : si la normalisation ne fonctionne pas, on échoue
    // ici plutôt que de produire des recherches silencieusement fausses.
    const rows: Array<{ ok: boolean }> = await queryRunner.query(
      `SELECT ("search_normalize"('Fièvre, PALUDISME aiguë — Céphalée') = 'fievre paludisme aigue cephalee') AS ok`,
    );
    if (rows[0]?.ok !== true) {
      throw new Error(
        'search_normalize() ne produit pas le résultat attendu : migration annulée',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP FUNCTION IF EXISTS "search_normalize"(text)`);
  }
}
