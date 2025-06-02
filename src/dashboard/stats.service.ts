import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,

    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,

    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,

    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
  ) {}

  /**
   * Applique un filtre de dates sur un QueryBuilder
   */
  private applyDateFilter<T extends ObjectLiteral>(
    qb: SelectQueryBuilder<T>,
    alias: string,
    startDate?: string,
    endDate?: string,
  ): void {
    if (startDate && endDate) {
      qb.andWhere(`${alias}.createdAt BETWEEN :startDate AND :endDate`, {
        startDate,
        endDate,
      });
    } else if (startDate) {
      qb.andWhere(`${alias}.createdAt >= :startDate`, { startDate });
    } else if (endDate) {
      qb.andWhere(`${alias}.createdAt <= :endDate`, { endDate });
    }
  }

  /**
   * Statistiques de consultations
   */
  async getConsultationStats(
    userId: number,
    startDate?: string,
    endDate?: string,
  ): Promise<{ count: number }> {
    const qb = this.consultationRepo
      .createQueryBuilder('c')
      .where('c.userId = :userId', { userId });

    this.applyDateFilter(qb, 'c', startDate, endDate);
    const count = await qb.getCount();
    return { count };
  }

  /**
   * Statistiques de patients
   */
  async getPatientStats(
    userId: number,
    startDate?: string,
    endDate?: string,
  ): Promise<{ count: number }> {
    const qb = this.patientRepo
      .createQueryBuilder('p')
      .where('p.userId = :userId', { userId });

    this.applyDateFilter(qb, 'p', startDate, endDate);
    const count = await qb.getCount();
    return { count };
  }

  /**
   * Statistiques d'examens
   */
  async getExamStats(
    userId: number,
    startDate?: string,
    endDate?: string,
  ): Promise<{ count: number }> {
    const qb = this.examenRepo
      .createQueryBuilder('e')
      .where('e.userId = :userId', { userId });

    this.applyDateFilter(qb, 'e', startDate, endDate);
    const count = await qb.getCount();
    return { count };
  }

  /**
   * Statistiques d'ordonnances
   */
  async getOrdonnanceStats(
    userId: number,
    startDate?: string,
    endDate?: string,
  ): Promise<{ count: number }> {
    const qb = this.ordonnanceRepo
      .createQueryBuilder('o')
      .where('o.userId = :userId', { userId });

    this.applyDateFilter(qb, 'o', startDate, endDate);
    const count = await qb.getCount();
    return { count };
  }
}
