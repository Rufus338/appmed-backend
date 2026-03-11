import { Injectable, BadRequestException } from '@nestjs/common';
import { validate, ValidationError } from 'class-validator';
import { plainToClass } from 'class-transformer';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

@Injectable()
export class SecurityValidationService {
  /**
   * Valide strictement les données d'entrée
   */
  async validateInput<T extends object>(
    dto: any,
    dtoClass: new () => T,
    context?: string,
  ): Promise<ValidationResult> {
    try {
      // Conversion en classe DTO
      const dtoInstance = plainToClass(dtoClass, dto);
      
      // Validation avec class-validator
      const errors = await validate(dtoInstance, {
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: true,
        skipMissingProperties: false,
      });

      if (errors.length > 0) {
        const errorMessages = this.formatValidationErrors(errors);
        return {
          isValid: false,
          errors: errorMessages,
        };
      }

      return { isValid: true, errors: [] };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      return {
        isValid: false,
        errors: [`Erreur de validation: ${errorMessage}`],
      };
    }
  }

  /**
   * Valide les données médicales sensibles
   */
  validateMedicalData(data: any): ValidationResult {
    const errors: string[] = [];

    // Validation des signes vitaux
    if (data.signesVitaux) {
      const signesErrors = this.validateSignesVitaux(data.signesVitaux);
      errors.push(...signesErrors);
    }

    // Validation des diagnostics
    if (data.diagnostics) {
      const diagnosticErrors = this.validateDiagnostics(data.diagnostics);
      errors.push(...diagnosticErrors);
    }

    // Validation des médicaments
    if (data.medicaments) {
      const medicamentErrors = this.validateMedicaments(data.medicaments);
      errors.push(...medicamentErrors);
    }

    // Validation des données personnelles
    if (data.patient) {
      const patientErrors = this.validatePatientData(data.patient);
      errors.push(...patientErrors);
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Valide les signes vitaux
   */
  private validateSignesVitaux(signesVitaux: any): string[] {
    const errors: string[] = [];

    if (signesVitaux.tensionArterielle) {
      const { systolique, diastolique } = signesVitaux.tensionArterielle;
      
      if (systolique < 70 || systolique > 200) {
        errors.push('Tension artérielle systolique invalide (70-200 mmHg)');
      }
      
      if (diastolique < 40 || diastolique > 120) {
        errors.push('Tension artérielle diastolique invalide (40-120 mmHg)');
      }
      
      if (systolique <= diastolique) {
        errors.push('Tension systolique doit être supérieure à la diastolique');
      }
    }

    if (signesVitaux.frequenceCardiaque) {
      const { valeur } = signesVitaux.frequenceCardiaque;
      if (valeur < 40 || valeur > 200) {
        errors.push('Fréquence cardiaque invalide (40-200 bpm)');
      }
    }

    if (signesVitaux.temperature) {
      const { valeur } = signesVitaux.temperature;
      if (valeur < 30 || valeur > 45) {
        errors.push('Température invalide (30-45°C)');
      }
    }

    if (signesVitaux.saturationOxygene) {
      const { valeur } = signesVitaux.saturationOxygene;
      if (valeur < 70 || valeur > 100) {
        errors.push('Saturation en oxygène invalide (70-100%)');
      }
    }

    return errors;
  }

  /**
   * Valide les diagnostics
   */
  private validateDiagnostics(diagnostics: any): string[] {
    const errors: string[] = [];

    if (Array.isArray(diagnostics)) {
      diagnostics.forEach((diagnostic, index) => {
        if (typeof diagnostic !== 'string' || diagnostic.length < 3) {
          errors.push(`Diagnostic ${index + 1} invalide`);
        }
        
        // Vérification des caractères dangereux
        if (/[<>\"'&]/.test(diagnostic)) {
          errors.push(`Diagnostic ${index + 1} contient des caractères dangereux`);
        }
      });
    } else {
      errors.push('Les diagnostics doivent être un tableau');
    }

    return errors;
  }

  /**
   * Valide les médicaments
   */
  private validateMedicaments(medicaments: any): string[] {
    const errors: string[] = [];

    if (Array.isArray(medicaments)) {
      medicaments.forEach((medicament, index) => {
        if (!medicament.nom || typeof medicament.nom !== 'string') {
          errors.push(`Nom du médicament ${index + 1} invalide`);
        }
        
        if (!medicament.dose || typeof medicament.dose !== 'string') {
          errors.push(`Dose du médicament ${index + 1} invalide`);
        }
        
        if (!medicament.frequence || typeof medicament.frequence !== 'string') {
          errors.push(`Fréquence du médicament ${index + 1} invalide`);
        }
      });
    } else {
      errors.push('Les médicaments doivent être un tableau');
    }

    return errors;
  }

  /**
   * Valide les données patient
   */
  private validatePatientData(patient: any): string[] {
    const errors: string[] = [];

    if (patient.firstName) {
      if (typeof patient.firstName !== 'string' || patient.firstName.length < 2) {
        errors.push('Prénom invalide');
      }
      
      if (/[<>\"'&]/.test(patient.firstName)) {
        errors.push('Prénom contient des caractères dangereux');
      }
    }

    if (patient.lastName) {
      if (typeof patient.lastName !== 'string' || patient.lastName.length < 2) {
        errors.push('Nom invalide');
      }
      
      if (/[<>\"'&]/.test(patient.lastName)) {
        errors.push('Nom contient des caractères dangereux');
      }
    }

    if (patient.dateOfBirth) {
      const birthDate = new Date(patient.dateOfBirth);
      const today = new Date();
      const age = today.getFullYear() - birthDate.getFullYear();
      
      if (isNaN(birthDate.getTime())) {
        errors.push('Date de naissance invalide');
      } else if (age < 0 || age > 150) {
        errors.push('Âge invalide (0-150 ans)');
      }
    }

    if (patient.phone) {
      const phoneRegex = /^[\+]?[0-9\s\-\(\)]{8,15}$/;
      if (!phoneRegex.test(patient.phone)) {
        errors.push('Numéro de téléphone invalide');
      }
    }

    return errors;
  }

  /**
   * Formate les erreurs de validation
   */
  private formatValidationErrors(errors: ValidationError[]): string[] {
    const errorMessages: string[] = [];

    const extractErrors = (validationErrors: ValidationError[], prefix = '') => {
      validationErrors.forEach(error => {
        if (error.constraints) {
          Object.values(error.constraints).forEach(constraint => {
            errorMessages.push(`${prefix}${error.property}: ${constraint}`);
          });
        }
        
        if (error.children && error.children.length > 0) {
          extractErrors(error.children, `${prefix}${error.property}.`);
        }
      });
    };

    extractErrors(errors);
    return errorMessages;
  }

  /**
   * Valide les paramètres d'URL
   */
  validateUrlParams(params: any): ValidationResult {
    const errors: string[] = [];

    Object.entries(params).forEach(([key, value]) => {
      if (typeof value === 'string') {
        // Vérification des injections SQL basiques
        const sqlInjectionPattern = /(\b(union|select|insert|update|delete|drop|create|alter)\b)/i;
        if (sqlInjectionPattern.test(value)) {
          errors.push(`Paramètre ${key} contient des mots-clés SQL dangereux`);
        }

        // Vérification des caractères spéciaux
        if (/[<>\"'&]/.test(value)) {
          errors.push(`Paramètre ${key} contient des caractères dangereux`);
        }
      }
    });

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
} 