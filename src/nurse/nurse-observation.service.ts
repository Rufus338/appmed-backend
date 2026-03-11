import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { BaseService } from '../common/services/base.service';
import { NurseObservation, ObservationParameterType, ObservationSeverity } from './nurse-observation.entity';
import { CreateNurseObservationDto } from './dto/create-nurse-observation.dto';
import { UpdateNurseObservationDto } from './dto/update-nurse-observation.dto';
import { GetNurseObservationsDto } from './dto/get-nurse-observations.dto';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { MembershipRole, StaffRole } from '../staff/entities/membership-role.entity';

@Injectable()
export class NurseObservationService extends BaseService<NurseObservation> {
  constructor(
    @InjectRepository(NurseObservation)
    private readonly observationRepository: Repository<NurseObservation>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
  ) {
    super(
      observationRepository,
      new Logger(NurseObservationService.name),
      'NurseObservation',
    );
  }

  async createObservation(
    createDto: CreateNurseObservationDto,
    membership: StaffMembership,
  ): Promise<NurseObservation> {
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

    // ✅ Sécurité: les guards du controller filtrent déjà les rôles.
    // On garde une validation défensive côté service.
    if (!this.canCreateObservation(membership)) {
      throw new ForbiddenException(
        'Rôle insuffisant pour enregistrer des observations infirmières',
      );
    }

    // Calculer automatiquement isAbnormal et severity si non fournis
    const { isAbnormal, severity, valeurReference } = createDto.isAbnormal !== undefined 
      ? { 
          isAbnormal: createDto.isAbnormal, 
          severity: createDto.severity || ObservationSeverity.NORMAL,
          valeurReference: createDto.valeurReference
        }
      : this.calculateAbnormality(createDto.parametre, createDto.valeur);

    const observation = this.observationRepository.create({
      ...createDto,
      patient,
      nurseMembershipId: membership.id,
      dateTime: new Date(createDto.dateTime),
      isAbnormal,
      severity,
      valeurReference: valeurReference || createDto.valeurReference,
    });

    return await this.observationRepository.save(observation);
  }

  async createBatch(
    createDtos: CreateNurseObservationDto[],
    membership: StaffMembership,
  ): Promise<NurseObservation[]> {
    if (createDtos.length > 20) {
      throw new BadRequestException(
        'Maximum 20 observations peuvent être créées en lot',
      );
    }

    if (!this.canCreateObservation(membership)) {
      throw new ForbiddenException(
        'Rôle insuffisant pour enregistrer des observations infirmières',
      );
    }

    // Récupérer tous les patients en une seule requête
    const patientIds = [...new Set(createDtos.map((dto) => dto.patientId))];
    const patients = await this.patientRepository.find({
      where: {
        id: In(patientIds),
        user: { publicId: membership.structureId },
      },
    });
    const patientMap = new Map(patients.map((p) => [p.id, p]));

    const observations = createDtos.map((dto) => {
      const patient = patientMap.get(dto.patientId);
      if (!patient) {
        throw new NotFoundException(
          `Patient avec l'ID ${dto.patientId} non trouvé`,
        );
      }

      // Calculer automatiquement isAbnormal et severity si non fournis
      const { isAbnormal, severity, valeurReference } = dto.isAbnormal !== undefined
        ? {
            isAbnormal: dto.isAbnormal,
            severity: dto.severity || ObservationSeverity.NORMAL,
            valeurReference: dto.valeurReference,
          }
        : this.calculateAbnormality(dto.parametre, dto.valeur);

      return this.observationRepository.create({
        ...dto,
        patient,
        nurseMembershipId: membership.id,
        dateTime: new Date(dto.dateTime),
        isAbnormal,
        severity,
        valeurReference: valeurReference || dto.valeurReference,
      });
    });

    return await this.observationRepository.save(observations);
  }

  async findAllPaginated(
    dto: GetNurseObservationsDto,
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
    if (dto.parametre) {
      whereClause.parametre = dto.parametre;
    }
    if (dto.isAbnormal !== undefined) {
      whereClause.isAbnormal = dto.isAbnormal;
    }
    if (dto.dateDebut && dto.dateFin) {
      whereClause.dateTime = Between(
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
          'alertSentToMembership',
          'alertSentToMembership.identity',
          'validatedByMembership',
          'validatedByMembership.identity',
        ],
        order: { dateTime: 'DESC' },
      },
      dto,
    );
  }

  async findOne(
    id: number,
    membership: StaffMembership,
  ): Promise<NurseObservation> {
    const observation = await this.observationRepository.findOne({
      where: {
        id,
        patient: { user: { publicId: membership.structureId } },
      },
      relations: [
        'patient',
        'patient.user',
        'nurseMembership',
        'nurseMembership.identity',
        'alertSentToMembership',
        'alertSentToMembership.identity',
        'validatedByMembership',
        'validatedByMembership.identity',
      ],
    });
    if (!observation) {
      throw new NotFoundException(`Observation avec l'ID ${id} non trouvée`);
    }
    return observation;
  }

  async updateObservation(
    id: number,
    updateDto: UpdateNurseObservationDto,
    membership: StaffMembership,
  ): Promise<NurseObservation> {
    const observation = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut modifier cette observation
    if (
      observation.nurseMembershipId !== membership.id &&
      !this.canManageAnyObservation(membership)
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que vos propres observations',
      );
    }

    // Si on change de patient, vérifier qu'il existe
    if (updateDto.patientId && updateDto.patientId !== observation.patient.id) {
      const patient = await this.patientRepository.findOne({
        where: {
          id: updateDto.patientId,
          user: { publicId: membership.structureId },
        },
      });
      if (!patient) {
        throw new NotFoundException(
          `Patient avec l'ID ${updateDto.patientId} non trouvé`,
        );
      }
      observation.patient = patient;
    }

    // Si la valeur ou le paramètre change, recalculer isAbnormal et severity
    if (updateDto.valeur || updateDto.parametre) {
      const valeur = updateDto.valeur || observation.valeur;
      const parametre = updateDto.parametre || observation.parametre;
      const { isAbnormal, severity, valeurReference } = this.calculateAbnormality(parametre, valeur);
      
      updateDto.isAbnormal = updateDto.isAbnormal !== undefined ? updateDto.isAbnormal : isAbnormal;
      updateDto.severity = updateDto.severity || severity;
      if (!updateDto.valeurReference) {
        updateDto.valeurReference = valeurReference;
      }
    }

    // Mettre à jour les autres champs
    Object.assign(observation, {
      ...updateDto,
      dateTime: updateDto.dateTime
        ? new Date(updateDto.dateTime)
        : observation.dateTime,
    });

    return await this.observationRepository.save(observation);
  }

  async removeObservation(id: number, membership: StaffMembership): Promise<void> {
    const observation = await this.findOne(id, membership);

    // Vérifier que l'infirmier peut supprimer cette observation
    if (
      observation.nurseMembershipId !== membership.id &&
      !this.canManageAnyObservation(membership)
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez supprimer que vos propres observations',
      );
    }

    await this.observationRepository.remove(observation);
  }

  async findByPatientAndDate(
    patientId: number,
    date: string,
    membership: StaffMembership,
  ): Promise<NurseObservation[]> {
    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);

    return await this.observationRepository.find({
      where: {
        patient: {
          id: patientId,
          user: { publicId: membership.structureId },
        },
        dateTime: Between(startDate, endDate),
      },
      relations: [
        'nurseMembership',
        'nurseMembership.identity',
        'patient',
        'patient.user',
      ],
      order: { dateTime: 'ASC' },
    });
  }

  async findAbnormalByPatient(
    patientId: number,
    membership: StaffMembership,
  ): Promise<NurseObservation[]> {
    return await this.repository.find({
      where: {
        patient: {
          id: patientId,
          user: { publicId: membership.structureId },
        },
        isAbnormal: true,
      },
      relations: [
        'patient',
        'patient.user',
        'nurseMembership',
        'nurseMembership.identity',
      ],
      order: { dateTime: 'DESC' },
    });
  }

  async findVitalSignsHistory(
    patientId: number,
    parametre: string,
    days: number = 7,
    membership: StaffMembership,
  ): Promise<NurseObservation[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    return await this.observationRepository.find({
      where: {
        patient: {
          id: patientId,
          user: { publicId: membership.structureId },
        },
        parametre: parametre as any,
        dateTime: Between(startDate, endDate),
      },
      relations: ['nurseMembership', 'nurseMembership.identity', 'patient.user'],
      order: { dateTime: 'ASC' },
    });
  }

  async findAbnormalObservations(
    patientId?: number,
  ): Promise<NurseObservation[]> {
    const whereClause: any = { isAbnormal: true };

    if (patientId) {
      whereClause.patient = { id: patientId };
    }

    return await this.observationRepository.find({
      where: whereClause,
      relations: ['patient', 'nurseMembership', 'nurseMembership.identity'],
      order: { dateTime: 'DESC' },
      take: 50, // Limiter pour la performance
    });
  }

  private canCreateObservation(membership: StaffMembership): boolean {
    const roles: MembershipRole[] = Array.isArray(membership.roles)
      ? membership.roles
      : [];
    const allowed = new Set<string>([
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.MEDECIN_SUPERVISEUR,
      StaffRole.MEDECIN_SIMPLE,
      StaffRole.INFIRMIER_CHEF,
      StaffRole.INFIRMIER_SUPERVISEUR,
      StaffRole.INFIRMIER_SIMPLE,
    ]);
    return roles.some((r: MembershipRole) => allowed.has(r.role));
  }

  private canManageAnyObservation(membership: StaffMembership): boolean {
    const roles: MembershipRole[] = Array.isArray(membership.roles)
      ? membership.roles
      : [];
    const allowed = new Set<string>([
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.MEDECIN_SUPERVISEUR,
    ]);
    return roles.some((r: MembershipRole) => allowed.has(r.role));
  }

  /**
   * Calcule automatiquement isAbnormal et severity basé sur le type de paramètre et la valeur
   */
  private calculateAbnormality(
    parametre: ObservationParameterType,
    valeur: string,
  ): { isAbnormal: boolean; severity: ObservationSeverity; valeurReference: string } {
    const normalRange = this.getNormalRange(parametre);
    
    // Si pas de plage normale définie pour ce paramètre, considérer comme normal
    if (!normalRange) {
      return {
        isAbnormal: false,
        severity: ObservationSeverity.NORMAL,
        valeurReference: 'N/A',
      };
    }

    // Extraire la valeur numérique (gérer les formats comme "120/80" pour la tension)
    let numericValue: number | null = null;
    if (parametre === ObservationParameterType.BLOOD_PRESSURE) {
      // Pour la tension, prendre la valeur systolique (avant le "/")
      const parts = valeur.split('/');
      numericValue = parts[0] ? parseFloat(parts[0]) : null;
    } else {
      numericValue = parseFloat(valeur);
    }

    // Si la valeur n'est pas numérique, considérer comme normal
    if (numericValue === null || isNaN(numericValue)) {
      return {
        isAbnormal: false,
        severity: ObservationSeverity.NORMAL,
        valeurReference: `${normalRange.min} - ${normalRange.max}`,
      };
    }

    // Déterminer si la valeur est anormale et sa sévérité
    const isAbnormal = numericValue < normalRange.min || numericValue > normalRange.max;
    let severity = ObservationSeverity.NORMAL;
    let valeurReference = `${normalRange.min} - ${normalRange.max}`;

    if (isAbnormal) {
      // Calculer l'écart par rapport à la normale
      const minDeviation = normalRange.min - numericValue > 0 ? normalRange.min - numericValue : 0;
      const maxDeviation = numericValue - normalRange.max > 0 ? numericValue - normalRange.max : 0;
      const maxDev = Math.max(minDeviation, maxDeviation);
      
      // Pour la température, seuil de fièvre à 37.5°C
      if (parametre === ObservationParameterType.TEMPERATURE) {
        if (numericValue >= 40 || numericValue <= 35) {
          severity = ObservationSeverity.CRITICAL;
        } else if (numericValue >= 38.5 || numericValue <= 35.5) {
          severity = ObservationSeverity.SEVERE;
        } else if (numericValue >= 37.5 || numericValue <= 36) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
        valeurReference = '36.1 - 37.2°C (Fièvre: ≥37.5°C)';
      }
      // Pour la tension artérielle
      else if (parametre === ObservationParameterType.BLOOD_PRESSURE) {
        if (numericValue >= 180 || numericValue <= 70) {
          severity = ObservationSeverity.CRITICAL;
        } else if (numericValue >= 160 || numericValue <= 80) {
          severity = ObservationSeverity.SEVERE;
        } else if (numericValue >= 140 || numericValue <= 90) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
        valeurReference = '90-140 mmHg (systolique)';
      }
      // Pour la fréquence cardiaque
      else if (parametre === ObservationParameterType.HEART_RATE) {
        if (numericValue >= 150 || numericValue <= 40) {
          severity = ObservationSeverity.CRITICAL;
        } else if (numericValue >= 120 || numericValue <= 50) {
          severity = ObservationSeverity.SEVERE;
        } else if (numericValue >= 100 || numericValue <= 60) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
        valeurReference = '60-100 bpm';
      }
      // Pour la saturation en oxygène
      else if (parametre === ObservationParameterType.OXYGEN_SATURATION) {
        if (numericValue < 90) {
          severity = ObservationSeverity.CRITICAL;
        } else if (numericValue < 92) {
          severity = ObservationSeverity.SEVERE;
        } else if (numericValue < 95) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
        valeurReference = '95-100%';
      }
      // Pour la fréquence respiratoire
      else if (parametre === ObservationParameterType.RESPIRATORY_RATE) {
        if (numericValue >= 30 || numericValue <= 8) {
          severity = ObservationSeverity.CRITICAL;
        } else if (numericValue >= 25 || numericValue <= 10) {
          severity = ObservationSeverity.SEVERE;
        } else if (numericValue >= 20 || numericValue <= 12) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
        valeurReference = '12-20 /min';
      }
      // Pour l'échelle de douleur
      else if (parametre === ObservationParameterType.PAIN_SCALE) {
        if (numericValue >= 8) {
          severity = ObservationSeverity.SEVERE;
        } else if (numericValue >= 5) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
        valeurReference = '0-4 (échelle 0-10)';
      }
      // Pour les autres paramètres avec plages définies
      else {
        // Calculer l'écart en pourcentage par rapport à la normale
        const range = normalRange.max - normalRange.min;
        const deviationPercent = (maxDev / range) * 100;

        if (deviationPercent >= 50) {
          severity = ObservationSeverity.CRITICAL;
        } else if (deviationPercent >= 30) {
          severity = ObservationSeverity.SEVERE;
        } else if (deviationPercent >= 15) {
          severity = ObservationSeverity.MODERATE;
        } else {
          severity = ObservationSeverity.MILD;
        }
      }
    }

    return {
      isAbnormal,
      severity,
      valeurReference,
    };
  }

  /**
   * Retourne les plages de valeurs normales pour chaque type de paramètre
   */
  private getNormalRange(
    parametre: ObservationParameterType,
  ): { min: number; max: number } | null {
    const ranges: Record<ObservationParameterType, { min: number; max: number } | null> = {
      [ObservationParameterType.TEMPERATURE]: { min: 36.1, max: 37.2 }, // Fièvre à partir de 37.5°C
      [ObservationParameterType.HEART_RATE]: { min: 60, max: 100 }, // bpm
      [ObservationParameterType.BLOOD_PRESSURE]: { min: 90, max: 140 }, // Systolique (mmHg)
      [ObservationParameterType.OXYGEN_SATURATION]: { min: 95, max: 100 }, // %
      [ObservationParameterType.RESPIRATORY_RATE]: { min: 12, max: 20 }, // /min
      [ObservationParameterType.PAIN_SCALE]: { min: 0, max: 4 }, // Échelle 0-10, normal < 5
      [ObservationParameterType.WEIGHT]: null, // Dépend de l'âge, taille, etc.
      [ObservationParameterType.HEIGHT]: null, // Dépend de l'âge, etc.
      [ObservationParameterType.BLOOD_GLUCOSE]: { min: 4.0, max: 7.8 }, // mmol/L (à jeun)
      [ObservationParameterType.URINE_OUTPUT]: { min: 0.5, max: 2.0 }, // mL/kg/h
      [ObservationParameterType.CONSCIOUSNESS_LEVEL]: { min: 13, max: 15 }, // Glasgow (15 = normal)
      [ObservationParameterType.SKIN_CONDITION]: null, // Qualitatif
      [ObservationParameterType.MOBILITY]: null, // Qualitatif
      [ObservationParameterType.APPETITE]: null, // Qualitatif
      [ObservationParameterType.SLEEP]: null, // Qualitatif
      [ObservationParameterType.HYDRATION]: null, // Qualitatif
      [ObservationParameterType.BREATHING]: null, // Qualitatif
      [ObservationParameterType.CIRCULATION]: null, // Qualitatif
      [ObservationParameterType.NEUROLOGICAL]: null, // Qualitatif
      [ObservationParameterType.VITAL_SIGNS]: null, // Générique
      [ObservationParameterType.OTHER]: null, // Autre
    };

    return ranges[parametre] || null;
  }
}
