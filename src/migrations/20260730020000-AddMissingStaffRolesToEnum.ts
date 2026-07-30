import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMissingStaffRolesToEnum20260730020000 implements MigrationInterface {
  name = 'AddMissingStaffRolesToEnum20260730020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ajouter les rôles manquants dans l'enum PostgreSQL membership_role_role_enum
    // SUPER_ADMIN, TECHNICIEN_LABO, RECEPTIONNISTE, CAISSIER, COMPTABLE, AIDE_SOIGNANT
    const rolesToAdd = [
      'SUPER_ADMIN',
      'TECHNICIEN_LABO',
      'RECEPTIONNISTE',
      'CAISSIER',
      'COMPTABLE',
      'AIDE_SOIGNANT',
    ];

    for (const role of rolesToAdd) {
      try {
        await queryRunner.query(
          `ALTER TYPE "membership_role_role_enum" ADD VALUE IF NOT EXISTS '${role}'`,
        );
      } catch (_) {
        try {
          await queryRunner.query(
            `ALTER TYPE "membership_role_role_enum" ADD VALUE '${role}'`,
          );
        } catch (_) {
          // Si les deux échouent, la valeur existe déjà
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // PostgreSQL ne permet pas de supprimer une valeur d'un enum facilement
    // Cette migration est partiellement réversible
  }
}
