import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department, DepartmentType, DepartmentName } from './department.entity';

@Injectable()
export class DepartmentSeeder {
  private readonly logger = new Logger(DepartmentSeeder.name);

  constructor(
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
  ) {}

  /**
   * Initialise tous les départements prédéfinis
   */
  async seed(): Promise<void> {
    // Initialisation silencieuse pour la sécurité

    const departments = [
      {
        name: DepartmentName.MEDECINE_INTERNE,
        code: 'MED_INT',
        type: DepartmentType.BOTH,
        description: 'Département de médecine interne pour consultations et hospitalisations',
        capacity: 50,
      },
      {
        name: DepartmentName.PEDIATRIE,
        code: 'PED',
        type: DepartmentType.BOTH,
        description: 'Département de pédiatrie pour les enfants et adolescents',
        capacity: 30,
      },
      {
        name: DepartmentName.GYNECO_OBSTETRIQUE,
        code: 'GYN_OBST',
        type: DepartmentType.BOTH,
        description: 'Département de gynécologie et obstétrique',
        capacity: 40,
      },
      {
        name: DepartmentName.CHIRURGIE,
        code: 'CHIR',
        type: DepartmentType.BOTH,
        description: 'Département de chirurgie générale et spécialisée',
        capacity: 60,
      },
      {
        name: DepartmentName.ORL,
        code: 'ORL',
        type: DepartmentType.BOTH,
        description: 'Département d\'oto-rhino-laryngologie',
        capacity: 25,
      },
      {
        name: DepartmentName.OPHTALMOLOGIE,
        code: 'OPHT',
        type: DepartmentType.BOTH,
        description: 'Département d\'ophtalmologie',
        capacity: 20,
      },
      {
        name: DepartmentName.DERMATOLOGIE,
        code: 'DERM',
        type: DepartmentType.CONSULTATION,
        description: 'Département de dermatologie (consultations uniquement)',
        capacity: 15,
      },
      {
        name: DepartmentName.NEUROLOGIE,
        code: 'NEURO',
        type: DepartmentType.BOTH,
        description: 'Département de neurologie',
        capacity: 35,
      },
      {
        name: DepartmentName.PSYCHIATRIE,
        code: 'PSYCH',
        type: DepartmentType.BOTH,
        description: 'Département de psychiatrie',
        capacity: 45,
      },
      {
        name: DepartmentName.ONCOLOGIE,
        code: 'ONCO',
        type: DepartmentType.BOTH,
        description: 'Département d\'oncologie',
        capacity: 40,
      },
      {
        name: DepartmentName.ANESTHESIE,
        code: 'ANEST',
        type: DepartmentType.HOSPITALIZATION,
        description: 'Département d\'anesthésie-réanimation (hospitalisations uniquement)',
        capacity: 25,
      },
      {
        name: DepartmentName.STOMATOLOGIE,
        code: 'STOM',
        type: DepartmentType.CONSULTATION,
        description: 'Département de stomatologie (consultations uniquement)',
        capacity: 10,
      },
      {
        name: DepartmentName.DENTISTERIE,
        code: 'DENT',
        type: DepartmentType.CONSULTATION,
        description: 'Département de dentisterie (consultations uniquement)',
        capacity: 15,
      },
      {
        name: DepartmentName.KINESITHERAPIE,
        code: 'KINE',
        type: DepartmentType.CONSULTATION,
        description: 'Département de kinésithérapie (consultations uniquement)',
        capacity: 20,
      },
      {
        name: DepartmentName.URGENCES,
        code: 'URG',
        type: DepartmentType.BOTH,
        description: 'Service des urgences',
        capacity: 100,
      },
      {
        name: DepartmentName.CONSULTATION_GENERALE,
        code: 'CONS_GEN',
        type: DepartmentType.CONSULTATION,
        description: 'Consultation générale — serviceConcerne lié au tarif CONSULTATION_GENERALE',
        capacity: 100,
      },
      {
        name: DepartmentName.AUTRE,
        code: 'AUTRE',
        type: DepartmentType.BOTH,
        description: 'Département pour cas non classés',
        capacity: 10,
      },
    ];

    let createdCount = 0;
    let skippedCount = 0;

    for (const deptData of departments) {
      try {
        // Vérifier si le département existe déjà
        const existingDept = await this.departmentRepository.findOne({
          where: { code: deptData.code },
        });

        if (existingDept) {
          skippedCount++;
          continue;
        }

        // Créer le département
        const department = this.departmentRepository.create({
          ...deptData,
          isActive: true,
        });

        await this.departmentRepository.save(department);
        createdCount++;

      } catch (error) {
        this.logger.error(`❌ Erreur lors de la création du département ${deptData.name}:`, (error as Error).message);
      }
    }

    // Seeding terminé - log minimal pour sécurité
  }

  /**
   * Supprime tous les départements (pour les tests)
   */
  async clear(): Promise<void> {
    this.logger.log('🧹 Suppression de tous les départements...');
    await this.departmentRepository.clear();
    this.logger.log('✅ Tous les départements supprimés');
  }

  /**
   * Affiche le statut des départements
   */
  async getStatus(): Promise<void> {
    // Logs supprimés pour la sécurité
    const total = await this.departmentRepository.count();
    const active = await this.departmentRepository.count({ where: { isActive: true } });
    const inactive = await this.departmentRepository.count({ where: { isActive: false } });
    // Retourner les stats sans logger pour sécurité
  }
} 