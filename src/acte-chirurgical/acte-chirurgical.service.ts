import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { CreateActeChirurgicalDto } from './dto/create-acte-chirurgical.dto';
import { UpdateActeChirurgicalDto } from './dto/update-acte-chirurgical.dto';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';

@Injectable()
export class ActeChirurgicalService {
  constructor(
    @InjectRepository(ActeChirurgical)
    private readonly acteRepo: Repository<ActeChirurgical>,

    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,

    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,

    @InjectRepository(DossierMedical)
    private readonly dossierRepo: Repository<DossierMedical>,
  ) {}

  async create(dto: CreateActeChirurgicalDto, user: User) {
    const patient = await this.patientRepo.findOne({
      where: { id: dto.patientId, user: { id: user.id } },
    });

    if (!patient) {
      throw new NotFoundException('Patient non trouvé');
    }

    let consultation: Consultation | undefined;
    if (dto.consultationId) {
      const found = await this.consultationRepo.findOne({
        where: {
          id: dto.consultationId,
          patient: { id: patient.id },
        },
      });

      if (!found) {
        throw new NotFoundException('Consultation liée non trouvée');
      }

      consultation = found;
    }

    const acte = this.acteRepo.create({
      ...dto,
      dateOperation: new Date(dto.dateOperation),
      patient,
      consultation,
      user,
    });

    return this.acteRepo.save(acte);
  }

  async findAll(
    user: User,
    patientId?: number,
    startDate?: string,
    endDate?: string,
    page: number = 1,
    limit: number = 10,
  ) {
    const query = this.acteRepo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.patient', 'patient')
      .leftJoinAndSelect('a.consultation', 'consultation')
      .where('a.userId = :userId', { userId: user.id });

    if (patientId) {
      query.andWhere('a.patientId = :patientId', { patientId });
    }

    if (startDate) {
      query.andWhere('a.dateOperation >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('a.dateOperation <= :endDate', { endDate });
    }

    const [results, total] = await query
      .orderBy('a.dateOperation', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data: results,
      total,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: number, user: User) {
    const acte = await this.acteRepo.findOne({
      where: { id, user: { id: user.id } },
      relations: ['patient', 'consultation'],
    });

    if (!acte) {
      throw new NotFoundException('Acte chirurgical introuvable');
    }

    return acte;
  }

  async update(id: number, dto: UpdateActeChirurgicalDto, user: User) {
    const acte = await this.findOne(id, user);

    if (dto.dateOperation) {
      dto.dateOperation = new Date(dto.dateOperation) as any;
    }

    Object.assign(acte, dto);
    return this.acteRepo.save(acte);
  }

  async remove(id: number, user: User) {
    const acte = await this.findOne(id, user);
    return this.acteRepo.remove(acte);
  }

  async validate(id: number, user: User) {
    const acte = await this.findOne(id, user);

    let dossier = await this.dossierRepo.findOne({
      where: { patient: { id: acte.patient.id } },
    });

    if (!dossier) {
      dossier = this.dossierRepo.create({
        patient: { id: acte.patient.id } as any,
        user: { id: user.id } as any,
        source: 'chirurgie',
        resume: `${acte.indication} - ${acte.typeIntervention}`,
        priseEnCharge: acte.surveillancePostOp,
        ordonnance: [],
        diagnosticsConfirmes: [acte.constats],
        examensSignificatifs: [acte.actesPoses],
      });
    } else {
      dossier.source = 'chirurgie';
      dossier.resume = `${acte.indication} - ${acte.typeIntervention}`;
      dossier.priseEnCharge = acte.surveillancePostOp;
      dossier.ordonnance = [];

      if (!dossier.diagnosticsConfirmes) {
        dossier.diagnosticsConfirmes = [];
      }
      dossier.diagnosticsConfirmes.push(acte.constats);

      if (!dossier.examensSignificatifs) {
        dossier.examensSignificatifs = [];
      }
      dossier.examensSignificatifs.push(acte.actesPoses);
    }

    await this.dossierRepo.save(dossier);

    return { message: 'Acte validé et injecté dans le dossier médical.' };
  }
  async validerActe(id: number, user: User) {
    const acte = await this.acteRepo.findOne({
      where: { id, user: { id: user.id } },
      relations: ['patient'],
    });

    if (!acte) throw new NotFoundException('Acte non trouvé');

    acte.valide = true;
    acte.injecteDansDossier = true;

    const dossier = this.dossierRepo.create({
      patient: { id: acte.patient.id } as Patient, // ✅ éviter la surcharge stricte
      typeSource: 'ActeChirurgical',
      source: `Acte du ${acte.dateOperation.toLocaleDateString()} - ${
        acte.chirurgienPrincipal
      }`,
      resume: acte.constats,
      priseEnCharge: acte.surveillancePostOp,
      ordonnance: [], // ✅ Mettre un tableau vide car l’acte n’a pas d’ordonnance
    });

    await this.dossierRepo.save(dossier);
    return this.acteRepo.save(acte);
  }
}
