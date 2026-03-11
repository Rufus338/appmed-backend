// src/patient/domain/patient.domain.ts
// ✅ MOYEN #11: Domain layer pour logique métier (DDD)
import { StaffRole } from '../../staff/staff.entity';
import { CreatePatientDto } from '../dto/create-patient.dto';

export class PatientDomain {
  /**
   * Filtre les champs autorisés selon le rôle du staff
   */
  static filterFieldsByRole(role: StaffRole, dto: CreatePatientDto): Partial<CreatePatientDto> {
    if (role === StaffRole.SECRETAIRE) {
      const { lastName, firstName, dateOfBirth, gender, address, phone, allergies } = dto;
      const filtered: Partial<CreatePatientDto> = {
        lastName,
        firstName,
        dateOfBirth,
        gender,
      };
      
      if (address) filtered.address = address;
      if (phone) filtered.phone = phone;
      if (allergies) filtered.allergies = allergies;
      
      return filtered;
    }
    
    return dto;
  }

  /**
   * Valide les données du patient selon les règles métier
   */
  static validate(dto: CreatePatientDto): void {
    if (!dto.firstName || dto.firstName.trim().length < 2) {
      throw new Error('Le prénom doit contenir au moins 2 caractères');
    }
    
    if (!dto.lastName || dto.lastName.trim().length < 2) {
      throw new Error('Le nom doit contenir au moins 2 caractères');
    }
    
    // Validation de la date de naissance
    const birthDate = new Date(dto.dateOfBirth);
    if (birthDate > new Date()) {
      throw new Error('La date de naissance ne peut pas être dans le futur');
    }
    
    const age = new Date().getFullYear() - birthDate.getFullYear();
    if (age > 150) {
      throw new Error('La date de naissance est invalide');
    }
  }
}

