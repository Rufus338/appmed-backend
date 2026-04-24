import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddNumeroOrdreToIdentity1777099200000 implements MigrationInterface {
    name = 'AddNumeroOrdreToIdentity1777099200000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // ✅ Vérifier si la colonne existe déjà avant de l'ajouter
        const table = await queryRunner.getTable('identity');
        const columnExists = table?.columns.some(col => col.name === 'numero_ordre');

        if (!columnExists) {
            // ✅ Ajouter la colonne numero_ordre à la table identity
            await queryRunner.addColumn('identity', new TableColumn({
                name: 'numero_ordre',
                type: 'varchar',
                length: '50',
                isNullable: true,
                default: null,
            }));
        }

        // ✅ Vérifier et corriger l'index unique (doit avoir WHERE IS NOT NULL)
        // D'abord, vérifier si l'index existe
        const indexCheckResult = await queryRunner.query(
            `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'identity' AND indexname = 'IDX_IDENTITY_NUMERO_ORDRE_UNIQUE'`
        );

        if (indexCheckResult && indexCheckResult.length > 0) {
            // L'index existe - le supprimer
            await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_IDENTITY_NUMERO_ORDRE_UNIQUE" CASCADE`);
        }

        // ✅ Créer l'index unique avec WHERE IS NOT NULL pour permettre les NULLs multiples
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_IDENTITY_NUMERO_ORDRE_UNIQUE" ON "identity" ("numero_ordre") WHERE "numero_ordre" IS NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // ✅ Supprimer l'index seulement
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_IDENTITY_NUMERO_ORDRE_UNIQUE" CASCADE`);

        // ✅ Supprimer la colonne si elle existe
        const table = await queryRunner.getTable('identity');
        const columnExists = table?.columns.some(col => col.name === 'numero_ordre');

        if (columnExists) {
            await queryRunner.dropColumn('identity', 'numero_ordre');
        }
    }

}
