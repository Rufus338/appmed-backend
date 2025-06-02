import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Examen } from '../examens/examens.entity';
import { Patient } from '../patient/patient.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Staff } from '../staff/staff.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(ActeChirurgical)
    private readonly acteRepo: Repository<ActeChirurgical>,
    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
  ) {}

  private dateFilter(startDate?: string, endDate?: string) {
    if (startDate && endDate) {
      return Between(new Date(startDate), new Date(endDate));
    } else if (startDate) {
      return Between(new Date(startDate), new Date());
    }
    return undefined;
  }

  async getGlobalStats(userId: number, startDate?: string, endDate?: string) {
    const dateCond = this.dateFilter(startDate, endDate);

    const [patients, consultations, examens, ordonnances, actes, dossiers] =
      await Promise.all([
        this.patientRepo.count({ where: { user: { id: userId } } }),
        this.consultationRepo.count({
          where: {
            patient: { user: { id: userId } },
            ...(dateCond && { createdAt: dateCond }),
          },
        }),
        this.examenRepo.count({
          where: {
            consultation: { patient: { user: { id: userId } } },
            ...(dateCond && { createdAt: dateCond }),
          },
        }),
        this.ordonnanceRepo.count({
          where: {
            consultation: { patient: { user: { id: userId } } },
            ...(dateCond && { createdAt: dateCond }),
          },
        }),
        this.acteRepo.count({
          where: {
            patient: { user: { id: userId } },
            ...(dateCond && { createdAt: dateCond }),
          },
        }),
        this.dossierRepo.count({
          where: {
            patient: { user: { id: userId } },
            ...(dateCond && { createdAt: dateCond }),
          },
        }),
      ]);

    return {
      patients,
      consultations,
      examens,
      ordonnances,
      actesChirurgicaux: actes,
      dossiersMedicaux: dossiers,
    };
  }

  async getStatsParRole(userId: number, startDate?: string, endDate?: string) {
    const staffMembers = await this.staffRepo.find({
      where: { user: { id: userId } },
    });

    const result: Record<string, number> = {};

    for (const staff of staffMembers) {
      const baseWhere = {
        createdAt: this.dateFilter(startDate, endDate),
      };

      const count =
        staff.role === 'MEDECIN'
          ? await this.consultationRepo.count({
              where: {
                patient: { user: { id: userId } },
                ...baseWhere,
              },
            })
          : staff.role === 'LABO'
          ? await this.examenRepo.count({
              where: {
                consultation: { patient: { user: { id: userId } } },
                ...baseWhere,
              },
            })
          : staff.role === 'SECRETAIRE'
          ? await this.patientRepo.count({
              where: { user: { id: userId }, ...baseWhere },
            })
          : 0;

      result[staff.role] = (result[staff.role] ?? 0) + count;
    }

    return result;
  }
}
