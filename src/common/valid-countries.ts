import { Country } from 'country-state-city';

export const VALID_COUNTRY_CODES = Country.getAllCountries().map(
  (c) => c.isoCode,
); // Ex: ['FR', 'CD', ...]
export const VALID_COUNTRY_NAMES = Country.getAllCountries().map((c) => c.name); // Si besoin d'affichage
