import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { Country, City } from 'country-state-city';

@ApiTags('Location')
@Controller('countries')
export class CountryController {
  /** Liste paginée et filtrée des pays */
  @Get()
  @ApiQuery({ name: 'search', required: false, description: 'Recherche par nom ou code pays (ex: congo, fr, be)' })
  @ApiQuery({ name: 'page', required: false, description: 'Page courante', type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, description: 'Nombre de résultats/page', type: Number, example: 50 })
  getCountries(
    @Query('search') search?: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '50',
  ) {
    let countries = Country.getAllCountries();

    // Filtre par recherche (nom ou code ISO)
    if (search) {
      const searchLower = search.toLowerCase();
      countries = countries.filter(
        c =>
          c.name.toLowerCase().includes(searchLower) ||
          c.isoCode.toLowerCase().includes(searchLower)
      );
    }

    // Tri alphabétique
    countries = countries.sort((a, b) => a.name.localeCompare(b.name));

    // Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
    const start = (pageNum - 1) * pageSize;
    const end = start + pageSize;
    const paginated = countries.slice(start, end);

    return {
      total: countries.length,
      page: pageNum,
      limit: pageSize,
      data: paginated.map(c => ({
        code: c.isoCode,
        name: c.name,
        flag: c.flag,
        phoneCode: c.phonecode,
        currency: c.currency,
      })),
    };
  }

  /** Liste paginée et filtrée des villes d’un pays */
  @Get('cities')
  @ApiQuery({ name: 'country', required: true, description: 'Code ISO du pays (ex: CD, FR, BE)' })
  @ApiQuery({ name: 'search', required: false, description: 'Recherche par nom de ville (ex: kin)' })
  @ApiQuery({ name: 'page', required: false, description: 'Page courante', type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, description: 'Nombre de résultats/page', type: Number, example: 20 })
  getCities(
    @Query('country') countryCode: string,
    @Query('search') search?: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    if (!countryCode || typeof countryCode !== 'string') {
      throw new BadRequestException('Code pays requis. Exemple: CD, FR, BE');
    }
    let cities = City.getCitiesOfCountry(countryCode);
    if (!cities || cities.length === 0) {
      throw new BadRequestException('Aucune ville trouvée pour ce pays ou code invalide.');
    }

    // Tri alphabétique
    cities = cities.sort((a, b) => a.name.localeCompare(b.name));

    // Filtre par nom si search fourni
    if (search) {
      const searchLower = search.toLowerCase();
      cities = cities.filter(city =>
        city.name.toLowerCase().includes(searchLower)
      );
    }

    // Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.max(1, Math.min(100, parseInt(limit, 10) || 20)); // max 100/page
    const start = (pageNum - 1) * pageSize;
    const end = start + pageSize;
    const paginated = cities.slice(start, end);

    return {
      total: cities.length,
      page: pageNum,
      limit: pageSize,
      data: paginated.map(c => ({
        name: c.name,
        stateCode: c.stateCode,
      })),
    };
  }
}
