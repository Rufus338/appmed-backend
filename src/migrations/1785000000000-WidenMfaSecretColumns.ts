import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Élargit les colonnes de secrets 2FA pour le chiffrement applicatif.
 *
 * Contexte:
 * - Les secrets TOTP sont désormais chiffrés au repos via `EncryptionTransformer`
 *   (enveloppe `mediqora:enc:v2:...`, plus longue que 255 caractères).
 * - `auth_account.mfa_secret` était `varchar(255)` → élargi en `text`.
 * - `user.twoFactorSecret` (pas de naming strategy snake_case → camelCase) est
 *   élargi en `text` s'il existe ; la migration tolère aussi le nom
 *   `two_factor_secret` selon l'historique de schéma.
 *
 * Idempotence / compatibilité ascendante:
 * - On n'altère une colonne que si elle existe (aucune erreur si absente).
 * - Élargir une colonne est non destructif : les valeurs en clair existantes
 *   restent lisibles (lecture duale) et seront chiffrées au prochain écrit.
 */
export class WidenMfaSecretColumns1785000000000
  implements MigrationInterface
{
  name = 'WidenMfaSecretColumns1785000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. auth_account.mfa_secret (nom explicite dans l'entité)
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema()
            AND table_name = 'auth_account'
            AND column_name = 'mfa_secret'
        ) THEN
          ALTER TABLE "auth_account" ALTER COLUMN "mfa_secret" TYPE text;
        END IF;
      END $$;
    `);

    // 2. user : le nom réel dépend de l'absence de naming strategy.
    await queryRunner.query(`
      DO $$
      DECLARE col text;
      BEGIN
        SELECT column_name INTO col
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'user'
          AND column_name IN ('twoFactorSecret', 'two_factor_secret')
        LIMIT 1;

        IF col IS NOT NULL THEN
          EXECUTE format('ALTER TABLE "user" ALTER COLUMN %I TYPE text', col);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ⚠️ Élargissement volontairement NON réversible automatiquement :
    // rétrécir en varchar(255) échouerait sur les secrets chiffrés (valeur trop
    // longue). La lecture duale garantit qu'aucun déploiement n'a besoin d'un
    // rollback de schéma.
  }
}
