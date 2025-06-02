import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Patient } from './patient.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { plainToInstance } from 'class-transformer';
import { PatientResponseDto } from './dto/patient-response.dto';
import { Staff } from '../staff/staff.entity';
import { StaffRole } from '../staff/staff.entity';

import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { User } from '../user/user.entity';
import { TransferPatientDto } from './dto/transfer-patient.dto';

@Injectable()
export class PatientService {
  constructor(
    @InjectRepository(Patient) private patientRepo: Repository<Patient>,
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Consultation)
    private consultationRepo: Repository<Consultation>,
    @InjectRepository(Examen) private examenRepo: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(ActeChirurgical)
    private acteChirurgicalRepo: Repository<ActeChirurgical>,
    @InjectRepository(DossierMedical)
    private dossierMedicalRepo: Repository<DossierMedical>,
  ) {}

  async create(createPatientDto: CreatePatientDto, staff: Staff) {
    let dto: Partial<CreatePatientDto> = { ...createPatientDto };
    if (staff.role === StaffRole.SECRETAIRE) {
      const {
        lastName,
        firstName,
        dateOfBirth,
        gender,
        address,
        phone,
        allergies,
      } = createPatientDto;
      dto = {
        lastName,
        firstName,
        dateOfBirth,
        gender,
        address,
        phone,
        allergies,
      };
    }

    const patient = this.patientRepo.create({
      ...dto,
      user: { id: staff.user.id },
    });
    const savedPatient = await this.patientRepo.save(patient);

    return {
      message: 'Patient successfully created',
      data: plainToInstance(PatientResponseDto, savedPatient, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async findAllPaginated(
    userId: number,
    page: number,
    limit: number,
    search?: string,
    sort: 'ASC' | 'DESC' = 'DESC',
  ) {
    const query = this.patientRepo
      .createQueryBuilder('patient')
      .where('patient.userId = :userId AND patient.isArchived = false', {
        userId,
      });

    if (search) {
      query.andWhere(
        '(patient.lastName ILIKE :search OR patient.firstName ILIKE :search OR patient.gender::text ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    query.orderBy('patient.createdAt', sort);
    query.skip((page - 1) * limit).take(limit);

    const [patients, total] = await query.getManyAndCount();

    return {
      message: 'Paginated list of patients',
      total,
      page,
      limit,
      data: plainToInstance(PatientResponseDto, patients, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async findOne(id: number, userId: number) {
    const patient = await this.patientRepo.findOne({
      where: { id, user: { id: userId }, isArchived: false },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    return {
      message: 'Patient details',
      data: plainToInstance(PatientResponseDto, patient, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async update(id: number, updatePatientDto: UpdatePatientDto, staff: Staff) {
    const patient = await this.patientRepo.findOne({
      where: { id, user: { id: staff.user.id }, isArchived: false },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    let dto: Partial<UpdatePatientDto> = { ...updatePatientDto };
    if (staff.role === StaffRole.SECRETAIRE) {
      const { address, phone, allergies } = updatePatientDto;
      dto = { address, phone, allergies };
    }

    Object.assign(patient, dto);
    const updated = await this.patientRepo.save(patient);

    return {
      message: 'Patient successfully updated',
      data: plainToInstance(PatientResponseDto, updated, {
        excludeExtraneousValues: true,
      }),
    };
  }

  async remove(id: number, userId: number) {
    const patient = await this.patientRepo.findOne({
      where: { id, user: { id: userId }, isArchived: false },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    patient.isArchived = true;
    await this.patientRepo.save(patient);

    return { message: 'Patient successfully archived' };
  }

  // 💡 Fonction de transfert avec clonage complet
  async transferPatientWithHistory(
    patientId: number,
    staff: Staff,
    dto: TransferPatientDto,
  ) {
    // Création du queryRunner
    const queryRunner = this.patientRepo.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      // 1. Trouver le patient source et vérifier droits
      const patient = await queryRunner.manager.findOne(Patient, {
        where: {
          id: patientId,
          user: { id: staff.user.id },
          isArchived: false,
        },
        relations: ['user'],
      });
      if (!patient) throw new NotFoundException('Patient not found');

      // 2. Trouver la structure de destination
      const targetUser = await queryRunner.manager.findOne(User, {
        where: { id: dto.targetUserId },
      });
      if (!targetUser)
        throw new NotFoundException('Destination structure not found');

      // 3. Archiver le patient d'origine
      patient.isArchived = true;
      await queryRunner.manager.save(Patient, patient);

      // 4. Cloner le patient
      const { id, user, ...patientData } = patient;
      const newPatient = this.patientRepo.create({
        ...patientData,
        user: targetUser,
        isArchived: false,
      });
      const savedPatient = await queryRunner.manager.save(Patient, newPatient);

      // 5. Cloner les consultations
      const consultations = await queryRunner.manager.find(Consultation, {
        where: { patient: { id: patient.id } },
        relations: ['patient'],
      });

      const consultationMap = new Map<number, Consultation>();

      for (const cons of consultations) {
        const { id, patient, user, ...rest } = cons;
        const newCons = this.consultationRepo.create({
          ...rest,
          user: targetUser,
          patient: savedPatient,
        });
        const savedCons = await queryRunner.manager.save(Consultation, newCons);
        consultationMap.set(cons.id, savedCons);
      }

      // 6. Cloner les examens
      const examens = await queryRunner.manager.find(Examen, {
        where: { consultation: { patient: { id: patient.id } } },
        relations: ['consultation'],
      });
      for (const ex of examens) {
        const { id, consultation, ...rest } = ex;
        const newEx = this.examenRepo.create({
          ...rest,
          consultation: consultationMap.get(consultation.id),
        });
        await queryRunner.manager.save(Examen, newEx);
      }

      // 7. Cloner les ordonnances
      const ordonnances = await queryRunner.manager.find(Ordonnance, {
        where: { consultation: { patient: { id: patient.id } } },
        relations: ['consultation'],
      });
      for (const ord of ordonnances) {
        const { id, consultation, ...rest } = ord;
        const newOrd = this.ordonnanceRepo.create({
          ...rest,
          consultation: consultationMap.get(consultation.id),
        });
        await queryRunner.manager.save(Ordonnance, newOrd);
      }

      // 8. Cloner les actes chirurgicaux
      const actes = await queryRunner.manager.find(ActeChirurgical, {
        where: { patient: { id: patient.id } },
        relations: ['patient'],
      });
      for (const acte of actes) {
        const { id, patient, ...rest } = acte;
        const newActe = this.acteChirurgicalRepo.create({
          ...rest,
          patient: savedPatient,
        });
        await queryRunner.manager.save(ActeChirurgical, newActe);
      }

      // 9. Cloner les dossiers médicaux
      const dossiers = await queryRunner.manager.find(DossierMedical, {
        where: { patient: { id: patient.id } },
        relations: ['patient'],
      });
      for (const dos of dossiers) {
        const { id, patient, ...rest } = dos;
        const newDos = this.dossierMedicalRepo.create({
          ...rest,
          patient: savedPatient,
        });
        await queryRunner.manager.save(DossierMedical, newDos);
      }

      // Commit transaction
      await queryRunner.commitTransaction();
      await queryRunner.release();

      return {
        message: 'Patient et historique transférés avec succès',
        data: {
          oldPatientId: patient.id,
          newPatientId: savedPatient.id,
          fromUserId: staff.user.id,
          toUserId: targetUser.id,
        },
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      await queryRunner.release();
      throw err;
    }
  }
  async getPatientById(id: number): Promise<Patient> {
    const patient = await this.patientRepo.findOne({ where: { id } });
    if (!patient) throw new NotFoundException('Patient non trouvé');
    return patient;
  }
}
