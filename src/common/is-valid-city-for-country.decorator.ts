import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import { City } from 'country-state-city';

/**
 * Valide que la ville appartient bien au pays (code ISO).
 * @param countryProperty Nom de la propriété pays dans le DTO (ex: 'country')
 */
export function IsValidCityForCountry(
  countryProperty: string,
  validationOptions?: ValidationOptions,
) {
  return function (object: any, propertyName: string) {
    registerDecorator({
      name: 'IsValidCityForCountry',
      target: object.constructor,
      propertyName,
      constraints: [countryProperty],
      options: validationOptions || {},
      validator: {
        validate(city: any, args: ValidationArguments) {
          const [countryPropName] = args.constraints;
          const countryCode = (args.object as any)[countryPropName]; // code ISO: 'FR', 'CD', etc.
          if (!countryCode || !city || typeof city !== 'string') return false;
          const cities = City.getCitiesOfCountry(countryCode);
          return (
            Array.isArray(cities) &&
            cities.some((c) => c.name.toLowerCase() === city.toLowerCase())
          );
        },
        defaultMessage(args: ValidationArguments) {
          const [countryPropName] = args.constraints;
          const countryCode = (args.object as any)[countryPropName];
          return `La ville "${args.value}" n'est pas valide pour le pays "${countryCode}".`;
        },
      },
    });
  };
}
