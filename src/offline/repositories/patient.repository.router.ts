// 📁 src/offline/repositories/patient.repository.router.ts
// Repository routé pour Patient (online/offline)

import { Injectable, Logger } from '@nestjs/common';
import { Repository, FindOptionsWhere, DeepPartial } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Patient } from '../../patient/patient.entity';
import { PatientOffline } from '../entities/patient.sqlite';
import { DatabaseRoutingService } from '../services/database-routing.service';

/**
 * 🔀 Repository routé pour Patient
 * 
 * Bascule automatiquement entre :
 * - PostgreSQL (online) → Patient
 * - SQLite (offline) → PatientOffline
 */
@Injectable()
export class PatientRepositoryRouter {
  private readonly logger = new Logger(PatientRepositoryRouter.name);

  constructor(private readonly databaseRouting: DatabaseRoutingService) {}

  /**
   * Trouve un patient par ID
   */
  async findById(id: string | number, userId: number): Promise<Patient | PatientOffline | null> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Patient>(Patient);
      return await repo.findOne({
        where: { id: Number(id), user: { id: userId } } as FindOptionsWhere<Patient>,
        relations: ['user'],
      });
    } else {
      const repo = this.databaseRouting.getLocalRepository<PatientOffline>(PatientOffline);
      if (!repo) return null;
      return await repo.findOne({
        where: { id: String(id), userId },
      });
    }
  }

  /**
   * Trouve tous les patients d'une structure
   */
  async findByUser(userId: number): Promise<(Patient | PatientOffline)[]> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Patient>(Patient);
      return await repo.find({
        where: { user: { id: userId } } as FindOptionsWhere<Patient>,
        relations: ['user'],
      });
    } else {
      const repo = this.databaseRouting.getLocalRepository<PatientOffline>(PatientOffline);
      if (!repo) return [];
      return await repo.find({
        where: { userId },
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
    }
  }

  /**
   * Crée ou met à jour un patient
   */
  async save(patientData: DeepPartial<Patient | PatientOffline>, userId: number): Promise<Patient | PatientOffline> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Patient>(Patient);
      const patient = repo.create({
        ...patientData,
        user: { id: userId },
      } as DeepPartial<Patient>);
      return await repo.save(patient);
    } else {
      const repo = this.databaseRouting.getLocalRepository<PatientOffline>(PatientOffline);
      if (!repo) {
        throw new Error('SQLite not available');
      }

      // Créer un ID temporaire si nécessaire
      const id = (patientData as PatientOffline).id || uuidv4();
      const syncId = (patientData as PatientOffline).syncId || uuidv4();

      const patient = repo.create({
        ...patientData,
        id,
        userId,
        syncId,
        syncStatus: 'pending',
        isLocalCreation: !(patientData as PatientOffline).cloudId,
        lastModifiedAt: Date.now(),
      } as PatientOffline);

      return await repo.save(patient);
    }
  }

  /**
   * Supprime un patient
   */
  async delete(id: string | number, userId: number): Promise<void> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Patient>(Patient);
      await repo.delete({ id: Number(id), user: { id: userId } } as FindOptionsWhere<Patient>);
    } else {
      const repo = this.databaseRouting.getLocalRepository<PatientOffline>(PatientOffline);
      if (!repo) {
        throw new Error('SQLite not available');
      }
      await repo.delete({ id: String(id), userId });
    }
  }

  /**
   * Recherche de patients
   */
  async search(query: string, userId: number): Promise<(Patient | PatientOffline)[]> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Patient>(Patient);
      return await repo
        .createQueryBuilder('patient')
        .where('patient.userId = :userId', { userId })
        .andWhere(
          '(patient.firstName LIKE :query OR patient.lastName LIKE :query OR patient.phone LIKE :query)',
          { query: `%${query}%` },
        )
        .getMany();
    } else {
      const repo = this.databaseRouting.getLocalRepository<PatientOffline>(PatientOffline);
      if (!repo) return [];
      return await repo
        .createQueryBuilder('patient')
        .where('patient.userId = :userId', { userId })
        .andWhere(
          '(patient.firstName LIKE :query OR patient.lastName LIKE :query OR patient.phone LIKE :query)',
          { query: `%${query}%` },
        )
        .getMany();
    }
  }
}


