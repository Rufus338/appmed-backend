import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Migration: Enrichissement de l'entité Identity avec profession, dateOfBirth, diplomaYear, specialities
 * 
 * OBJECTIFS:
 * - Ajouter les champs manquants pour l'identité professionnelle globale
 * - Migrer speciality → specialities[] (array)
 * - Migrer numeroOrdre vers ProfessionalCredential
 * 
 * DATE: 21/01/2026
 */
export class EnrichIdentityWithProfession1737500000000 implements MigrationInterface {
  name = 'EnrichIdentityWithProfession1737500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ajouter dateOfBirth
    await queryRunner.addColumn(
      'identity',
      new TableColumn({
        name: 'date_of_birth',
        type: 'date',
        isNullable: true,
      }),
    );

    // 2. Créer type enum pour profession (si PostgreSQL)
    // Note: TypeORM gère automatiquement les enums pour PostgreSQL
    // Pour MySQL, utiliser VARCHAR avec contrainte CHECK
    const dbType = queryRunner.connection.options.type;
    
    if (dbType === 'postgres') {
      await queryRunner.query(`
        DO $$ BEGIN
          CREATE TYPE "staff_profession_enum" AS ENUM(
            'MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF'
          );
        EXCEPTION
          WHEN duplicate_object THEN null;
        END $$;
      `);
    }

    // 3. Ajouter profession
    if (dbType === 'postgres') {
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'profession',
          type: 'enum',
          enum: ['MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF'],
          isNullable: true,
        }),
      );
    } else {
      // MySQL/MariaDB
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'profession',
          type: 'varchar',
          length: '50',
          isNullable: true,
        }),
      );
      await queryRunner.query(`
        ALTER TABLE identity 
        ADD CONSTRAINT CHK_IDENTITY_PROFESSION 
        CHECK (profession IN ('MEDECIN', 'INFIRMIER', 'PHARMACIEN', 'TECHNICIEN', 'ADMINISTRATIF') OR profession IS NULL);
      `);
    }

    // 4. Ajouter diplomaYear
    await queryRunner.addColumn(
      'identity',
      new TableColumn({
        name: 'diploma_year',
        type: 'integer',
        isNullable: true,
      }),
    );

    // 5. Ajouter specialities (array pour PostgreSQL, TEXT pour MySQL)
    if (dbType === 'postgres') {
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'specialities',
          type: 'text',
          isNullable: true,
          isArray: true,
        }),
      );
    } else {
      // MySQL: utiliser TEXT avec séparateur
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'specialities',
          type: 'text',
          isNullable: true,
        }),
      );
    }

    // 6. Migrer speciality → specialities (array)
    if (dbType === 'postgres') {
      await queryRunner.query(`
        UPDATE identity 
        SET specialities = ARRAY[speciality] 
        WHERE speciality IS NOT NULL AND speciality != '';
      `);
    } else {
      // MySQL: utiliser CONCAT ou simplement copier
      await queryRunner.query(`
        UPDATE identity 
        SET specialities = speciality 
        WHERE speciality IS NOT NULL AND speciality != '';
      `);
    }

    // 7. Ajouter numeroOrdre dans ProfessionalCredential
    await queryRunner.addColumn(
      'professional_credential',
      new TableColumn({
        name: 'numero_ordre',
        type: 'varchar',
        length: '100',
        isNullable: true,
      }),
    );

    // 8. Migrer numeroOrdre depuis Identity vers ProfessionalCredential
    // Associer aux credentials MEDICAL, NURSING, PHARMACY
    await queryRunner.query(`
      UPDATE professional_credential pc
      SET numero_ordre = i.numero_ordre
      FROM identity i
      WHERE pc.identity_id = i.id 
        AND i.numero_ordre IS NOT NULL
        AND i.numero_ordre != ''
        AND pc.type IN ('MEDICAL', 'NURSING', 'PHARMACY')
        AND (pc.numero_ordre IS NULL OR pc.numero_ordre = '');
    `);

    console.log('✅ Migration EnrichIdentityWithProfession terminée');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback dans l'ordre inverse
    await queryRunner.dropColumn('professional_credential', 'numero_ordre');
    await queryRunner.dropColumn('identity', 'specialities');
    await queryRunner.dropColumn('identity', 'diploma_year');
    await queryRunner.dropColumn('identity', 'profession');
    await queryRunner.dropColumn('identity', 'date_of_birth');
    
    const dbType = queryRunner.connection.options.type;
    if (dbType === 'postgres') {
      await queryRunner.query(`DROP TYPE IF EXISTS "staff_profession_enum";`);
    } else {
      await queryRunner.query(`ALTER TABLE identity DROP CONSTRAINT IF EXISTS CHK_IDENTITY_PROFESSION;`);
    }
  }
}
