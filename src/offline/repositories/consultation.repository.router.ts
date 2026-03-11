// 📁 src/offline/repositories/consultation.repository.router.ts
// Repository routé pour Consultation (online/offline)

import { Injectable, Logger } from '@nestjs/common';
import { Repository, FindOptionsWhere, DeepPartial } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Consultation } from '../../consultation/consultation.entity';
import { ConsultationOffline } from '../entities/consultation.sqlite';
import { DatabaseRoutingService } from '../services/database-routing.service';

/**
 * 🔀 Repository routé pour Consultation
 * 
 * Bascule automatiquement entre :
 * - PostgreSQL (online) → Consultation
 * - SQLite (offline) → ConsultationOffline
 */
@Injectable()
export class ConsultationRepositoryRouter {
  private readonly logger = new Logger(ConsultationRepositoryRouter.name);

  constructor(private readonly databaseRouting: DatabaseRoutingService) {}

  /**
   * Trouve une consultation par ID
   */
  async findById(id: string | number, userId: number): Promise<Consultation | ConsultationOffline | null> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Consultation>(Consultation);
      return await repo.findOne({
        where: { id: Number(id), user: { id: userId } } as FindOptionsWhere<Consultation>,
        relations: ['user', 'patient', 'medecin'],
      });
    } else {
      const repo = this.databaseRouting.getLocalRepository<ConsultationOffline>(ConsultationOffline);
      if (!repo) return null;
      return await repo.findOne({
        where: { id: String(id), userId },
      });
    }
  }

  /**
   * Trouve toutes les consultations d'un patient
   */
  async findByPatient(patientId: string | number, userId: number): Promise<(Consultation | ConsultationOffline)[]> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Consultation>(Consultation);
      return await repo
        .createQueryBuilder('consultation')
        .where('consultation.patientId = :patientId', { patientId: Number(patientId) })
        .andWhere('consultation.userId = :userId', { userId })
        .leftJoinAndSelect('consultation.patient', 'patient')
        .leftJoinAndSelect('consultation.medecin', 'medecin')
        .orderBy('consultation.createdAt', 'DESC')
        .getMany();
    } else {
      const repo = this.databaseRouting.getLocalRepository<ConsultationOffline>(ConsultationOffline);
      if (!repo) return [];
      return await repo.find({
        where: { patientId: String(patientId), userId },
        order: { createdAt: 'DESC' },
      });
    }
  }

  /**
   * Trouve toutes les consultations d'une structure
   */
  async findByUser(userId: number, limit?: number): Promise<(Consultation | ConsultationOffline)[]> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Consultation>(Consultation);
      const queryBuilder = repo
        .createQueryBuilder('consultation')
        .where('consultation.userId = :userId', { userId })
        .leftJoinAndSelect('consultation.patient', 'patient')
        .leftJoinAndSelect('consultation.medecin', 'medecin')
        .orderBy('consultation.createdAt', 'DESC');
      if (limit) {
        queryBuilder.take(limit);
      }
      return await queryBuilder.getMany();
    } else {
      const repo = this.databaseRouting.getLocalRepository<ConsultationOffline>(ConsultationOffline);
      if (!repo) return [];
      const queryBuilder = repo
        .createQueryBuilder('consultation')
        .where('consultation.userId = :userId', { userId })
        .orderBy('consultation.createdAt', 'DESC');
      if (limit) {
        queryBuilder.take(limit);
      }
      return await queryBuilder.getMany();
    }
  }

  /**
   * Crée ou met à jour une consultation
   */
  async save(
    consultationData: DeepPartial<Consultation | ConsultationOffline>,
    userId: number,
  ): Promise<Consultation | ConsultationOffline> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Consultation>(Consultation);
      const consultation = repo.create({
        ...consultationData,
        user: { id: userId },
      } as DeepPartial<Consultation>);
      return await repo.save(consultation);
    } else {
      const repo = this.databaseRouting.getLocalRepository<ConsultationOffline>(ConsultationOffline);
      if (!repo) {
        throw new Error('SQLite not available');
      }

      // Créer un ID temporaire si nécessaire
      const id = (consultationData as ConsultationOffline).id || uuidv4();
      const syncId = (consultationData as ConsultationOffline).syncId || uuidv4();

      const consultation = repo.create({
        ...consultationData,
        id,
        userId,
        syncId,
        syncStatus: 'pending',
        isLocalCreation: !(consultationData as ConsultationOffline).cloudId,
        lastModifiedAt: Date.now(),
      } as ConsultationOffline);

      return await repo.save(consultation);
    }
  }

  /**
   * Supprime une consultation
   */
  async delete(id: string | number, userId: number): Promise<void> {
    if (this.databaseRouting.isOnline()) {
      const repo = this.databaseRouting.getCloudRepository<Consultation>(Consultation);
      await repo.delete({ id: Number(id), user: { id: userId } } as FindOptionsWhere<Consultation>);
    } else {
      const repo = this.databaseRouting.getLocalRepository<ConsultationOffline>(ConsultationOffline);
      if (!repo) {
        throw new Error('SQLite not available');
      }
      await repo.delete({ id: String(id), userId });
    }
  }
}

