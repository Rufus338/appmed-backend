import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 📈 Index de base pour la couche analytique.
 *
 * Uniquement sur les tables de base (jamais sur les vues). Tous `IF NOT EXISTS`
 * et réversibles. Aucun index existant n'est supprimé.
 */
export class AddAnalyticsIndexes20260918000300 implements MigrationInterface {
  name = 'AddAnalyticsIndexes20260918000300';

  private readonly indexes: Array<{ name: string; sql: string }> = [
    {
      name: 'IDX_analytics_hospitalization_user_dept_admission',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_hospitalization_user_dept_admission" ON "hospitalization" ("userId", "departmentId", "admissionDate")`,
    },
    {
      name: 'IDX_analytics_hospitalization_user_status_discharge',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_hospitalization_user_status_discharge" ON "hospitalization" ("userId", "status", "dischargeDate")`,
    },
    {
      name: 'IDX_analytics_ordonnance_patient_created',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_ordonnance_patient_created" ON "ordonnance" ("patientId", "createdAt")`,
    },
    {
      name: 'IDX_analytics_patient_user_dob',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_patient_user_dob" ON "patient" ("userId", "dateOfBirth")`,
    },
    {
      name: 'IDX_analytics_patient_user_gender',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_patient_user_gender" ON "patient" ("userId", "gender")`,
    },
    {
      name: 'IDX_analytics_acte_chirurgical_user_date',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_acte_chirurgical_user_date" ON "acte_chirurgical" ("userId", "dateOperation")`,
    },
    {
      name: 'IDX_analytics_acte_chirurgical_patient_date',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_acte_chirurgical_patient_date" ON "acte_chirurgical" ("patientId", "dateOperation")`,
    },
    {
      name: 'IDX_analytics_dispensation_user_date',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_dispensation_user_date" ON "dispensation" ("user_id", "dateDispensation")`,
    },
    {
      name: 'IDX_analytics_ligne_dispensation_medicament',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_ligne_dispensation_medicament" ON "ligne_dispensation" ("medicament_id")`,
    },
    {
      name: 'IDX_analytics_nurse_observations_param_date',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_nurse_observations_param_date" ON "nurse_observations" ("parametre", "dateTime")`,
    },
    {
      name: 'IDX_analytics_catalogue_examen_user_active',
      sql: `CREATE INDEX IF NOT EXISTS "IDX_analytics_catalogue_examen_user_active" ON "catalogue_examen" ("userId", "isActive")`,
    },
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const index of this.indexes) {
      try {
        await queryRunner.query(index.sql);
      } catch {
        // Table ou colonne absente dans un environnement partiel : on ignore.
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const index of this.indexes) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index.name}"`);
    }
  }
}
