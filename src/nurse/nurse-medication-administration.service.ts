import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { BaseService } from '../common/services/base.service';
import { NurseMedicationAdministration } from './nurse-medication-administration.entity';
import { CreateNurseMedicationAdministrationDto } from './dto/create-nurse-medication-administration.dto';
import { UpdateNurseMedicationAdministrationDto } from './dto/update-nurse-medication-administration.dto';
import { GetNurseMedicationAdministrationsDto } from './dto/get-nurse-medication-administrations.dto';
import { Patient } from '../patient/patient.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';

@Injectable()
export class NurseMedicationAdministrationService extends BaseService<NurseMedicationAdministration> {
  constructor(
    @InjectRepository(NurseMedicationAdministration)
    private readonly medicationAdminRepository: Repository<NurseMedicationAdministration>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepository: Repository<Ordonnance>,
  ) {
    super(
      medicationAdminRepository,
      new Logger(NurseMedicationAdministrationService.name),
      'NurseMedicationAdministration',
    );
  }

  async createAdministration(
    createDto: CreateNurseMedicationAdministrationDto,
    membership: StaffMembership,
  ): Promise<NurseMedicationAdministration> {
    // Vérifier que le patient existe
    const patient = await this.patientRepository.findOne({
      where: {
        id: createDto.patientId,
        user: { publicId: membership.structureId },
      },
    });
    if (!patient) {
      throw new NotFoundException(
        `Patient avec l'ID ${createDto.patientId} non trouvé`,
      );
    }

    // Vérifier que l'ordonnance existe
    const ordonnance = await this.ordonnanceRepository.findOne({
      where: {
        id: createDto.ordonnanceId,
        user: { publicId: membership.structureId },
      },
    });
    if (!ordonnance) {
      throw new NotFoundException(
        `Ordonnance avec l'ID ${createDto.ordonnanceId} non trouvée`,
      );
    }

    if (!this.canCreateAdministration(membership)) {
      throw new ForbiddenException(
        'Rôle insuffisant pour enregistrer une administration de médicament',
      );
    }

    const medicationAdminData: any = {
      ...createDto,
      patient,
      ordonnance,
      nurseMembershipId: membership.id,
      heureAdministration: new Date(createDto.heureAdministration),
    };

    if (createDto.heurePrescrite) {
      medicationAdminData.heurePrescrite = new Date(createDto.heurePrescrite);
    }
    if (createDto.datePeremption) {
      medicationAdminData.datePeremption = new Date(createDto.datePeremption);
    }

    const medicationAdmin = this.medicationAdminRepository.create(medicationAdminData);

    const savedMedicationAdmin = await this.medicationAdminRepository.save(medicationAdmin) as unknown as NurseMedicationAdministration;
    return savedMedicationAdmin;
  }

  async findAllPaginated(
    dto: GetNurseMedicationAdministrationsDto,
    membership: StaffMembership,
  ) {
    const whereClause: any = {};

    whereClause.patient = { user: { publicId: membership.structureId } };

    if (dto.patientId) {
      whereClause.patient = {
        id: dto.patientId,
        user: { publicId: membership.structureId },
      };
    }
    if (dto.nurseMembershipId) {
      whereClause.nurseMembershipId = dto.nurseMembershipId;
    }
    if (dto.ordonnanceId) {
      whereClause.ordonnance = { id: dto.ordonnanceId };
    }
    if (dto.statut) {
      whereClause.statut = dto.statut;
    }
    if (dto.dateDebut && dto.dateFin) {
      whereClause.heureAdministration = Between(
        new Date(dto.dateDebut),
        new Date(dto.dateFin),
      );
    }

    return await this.paginate(
      {
        where: whereClause,
        relations: [
          'patient',
          'patient.user',
          'nurseMembership',
          'nurseMembership.identity',
          'ordonnance',
        ],
        order: { heureAdministration: 'DESC' },
      },
      dto,
    );
  }

  async findOne(
    id: number,
    membership: StaffMembership,
  ): Promise<NurseMedicationAdministration> {
    const medicationAdmin = await this.medicationAdminRepository.findOne({
      where: {
        id,
        patient: { user: { publicId: membership.structureId } },
      },
      relations: [
        'patient',
        'patient.user',
        'nurseMembership',
        'nurseMembership.identity',
        'ordonnance',
      ],
    });
    if (!medicationAdmin) {
      throw new NotFoundException(
        `Administration de médicament avec l'ID ${id} non trouvée`,
      );
    }
    return medicationAdmin;
  }

  async updateAdministration(
    id: number,
    updateDto: UpdateNurseMedicationAdministrationDto,
    membership: StaffMembership,
  ): Promise<NurseMedicationAdministration> {
    const medicationAdmin = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut modifier cette administration
    if (medicationAdmin.nurseMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que vos propres administrations',
      );
    }

    // Mettre à jour les champs
    Object.assign(medicationAdmin, updateDto);

    if (updateDto.heureAdministration) {
      medicationAdmin.heureAdministration = new Date(updateDto.heureAdministration);
    }
    if (updateDto.heurePrescrite) {
      medicationAdmin.heurePrescrite = new Date(updateDto.heurePrescrite);
    }
    if (updateDto.datePeremption) {
      medicationAdmin.datePeremption = new Date(updateDto.datePeremption);
    }

    const savedMedicationAdmin = await this.medicationAdminRepository.save(medicationAdmin) as unknown as NurseMedicationAdministration;
    return savedMedicationAdmin;
  }

  async removeAdministration(id: number, membership: StaffMembership): Promise<void> {
    const medicationAdmin = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut supprimer cette administration
    if (medicationAdmin.nurseMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez supprimer que vos propres administrations',
      );
    }

    await this.medicationAdminRepository.remove(medicationAdmin);
  }

  async findByPatientAndDate(
    patientId: number,
    date: string,
    membership: StaffMembership,
  ): Promise<NurseMedicationAdministration[]> {
    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);

    return await this.medicationAdminRepository.find({
      where: {
        patient: {
          id: patientId,
          user: { publicId: membership.structureId },
        },
        heureAdministration: Between(startDate, endDate),
      },
      relations: [
        'nurseMembership',
        'nurseMembership.identity',
        'patient',
        'ordonnance',
      ],
      order: { heureAdministration: 'ASC' },
    });
  }

  async findByOrdonnance(
    ordonnanceId: number,
    membership: StaffMembership,
  ): Promise<NurseMedicationAdministration[]> {
    return await this.medicationAdminRepository.find({
      where: {
        ordonnance: { id: ordonnanceId },
        patient: { user: { publicId: membership.structureId } },
      },
      relations: [
        'nurseMembership',
        'nurseMembership.identity',
        'patient',
        'patient.user',
      ],
      order: { heureAdministration: 'DESC' },
    });
  }

  private canCreateAdministration(membership: StaffMembership): boolean {
    const roles = Array.isArray(membership.roles) ? membership.roles : [];
    const allowed = new Set<string>([
      StaffRole.ADMIN_HOPITAL,
      StaffRole.INFIRMIER_CHEF,
      StaffRole.INFIRMIER_SUPERVISEUR,
      StaffRole.INFIRMIER_SIMPLE,
      StaffRole.PHARMACIEN,
    ]);
    return roles.some((r) => allowed.has(r.role));
  }
}
