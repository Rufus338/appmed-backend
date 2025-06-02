import { registerDecorator, ValidationOptions, ValidationArguments } from 'class-validator';
import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

/**
 * Options pour la validation des données sensibles
 */
export interface IsSensitiveDataOptions {
  type: 'email' | 'phone' | 'address' | 'medical';
}

/**
 * Décorateur de validation pour les données sensibles
 * Vérifie que les données respectent les règles de confidentialité
 * @param options Type de donnée sensible à valider
 * @param validationOptions Options de validation standards
 */
export function IsSensitiveData(
  options: IsSensitiveDataOptions,
  validationOptions?: ValidationOptions,
) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'isSensitiveData',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          if (value === null || value === undefined) {
            return true; // Les champs optionnels sont valides
          }

          switch (options.type) {
            case 'email':
              return validateEmail(value);
            case 'phone':
              return validatePhone(value);
            case 'address':
              return validateAddress(value);
            case 'medical':
              return validateMedicalData(value);
            default:
              return false;
          }
        },

        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid ${options.type}`;
        },
      },
    });
  };
}

// Validateurs spécifiques pour chaque type de donnée sensible
function validateEmail(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email);
}

function validatePhone(phone: string): boolean {
  // Format international avec ou sans +
  const phoneRegex = /^(\+?\d{1,3}[- ]?)?\d{9,15}$/;
  return phoneRegex.test(phone);
}

function validateAddress(address: string): boolean {
  // Vérifie la longueur minimale et les caractères spéciaux dangereux
  return address.length >= 5 && !/[<>{}]/.test(address);
}

function validateMedicalData(data: string): boolean {
  // Vérifie la présence de données médicales sensibles
  const sensitiveTerms = ['HIV', 'SIDA', 'cancer', 'psychiatrique'];
  return !sensitiveTerms.some(term => 
    data.toLowerCase().includes(term.toLowerCase())
  );
}

@Injectable()
export class SensitiveDataInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map(data => {
        // Logic to mask sensitive data
        if (data && typeof data === 'object') {
          for (const key in data) {
            if (data[key] && data[key].isSensitive) {
              data[key] = '***';
            }
          }
        }
        return data;
      }),
    );
  }
}

// Usage example
// In your module
// providers: [
//   {
//     provide: APP_INTERCEPTOR,
//     useClass: SensitiveDataInterceptor,
//   },
// ], 