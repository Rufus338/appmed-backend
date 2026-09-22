import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🔤 Normalisation tolérante au pluriel.
 *
 * Complète `search_normalize()` : en plus des accents et de la casse, le « s »
 * final de chaque mot est neutralisé. Ainsi « Fièvre », « fievre », « Fièvres »
 * et « fièvres » produisent tous `fievre`.
 *
 * Effet de bord assumé : des mots différents peuvent se rejoindre
 * (« les » → « le », « sens » → « sen »). Comme la normalisation est appliquée
 * **des deux côtés** (données stockées et critère recherché), la comparaison
 * reste cohérente — c'est le prix d'une recherche tolérante.
 */
export class NormalizePluralForms20260918001500 implements MigrationInterface {
  name = 'NormalizePluralForms20260918001500';

  private static readonly ACCENTED = 'àáâãäåçèéêëìíîïñòóôõöøùúûüýÿ';
  private static readonly PLAIN = 'aaaaaaceeeeiiiinoooooouuuuyy';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "search_normalize"(input text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE
      AS $$
        SELECT btrim(
          regexp_replace(
            regexp_replace(
              lower(
                translate(
                  coalesce(input, ''),
                  '${NormalizePluralForms20260918001500.ACCENTED}',
                  '${NormalizePluralForms20260918001500.PLAIN}'
                )
              ),
              '[^a-z0-9]+',
              ' ',
              'g'
            ),
            's\\y',
            '',
            'g'
          )
        )
      $$;
    `);

    // Auto-vérification : accents, casse ET pluriel.
    const rows: Array<{ ok: boolean }> = await queryRunner.query(`
      SELECT (
        "search_normalize"('Fièvres élevées') = "search_normalize"('fievre elevee')
        AND "search_normalize"('PALUDISMES') = "search_normalize"('paludisme')
        AND "search_normalize"('Diarrhées aiguës') = "search_normalize"('diarrhee aigue')
      ) AS ok
    `);
    if (rows[0]?.ok !== true) {
      throw new Error(
        'search_normalize() ne neutralise pas correctement accents/casse/pluriel : migration annulée',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Retour à la version sans neutralisation du pluriel (migration 01400).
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
                '${NormalizePluralForms20260918001500.ACCENTED}',
                '${NormalizePluralForms20260918001500.PLAIN}'
              )
            ),
            '[^a-z0-9]+',
            ' ',
            'g'
          )
        )
      $$;
    `);
  }
}
