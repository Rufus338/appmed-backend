import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';

@ApiTags('Countries')
@Controller('countries')
export class CountryController {
  @Get()
  @ApiOperation({ summary: 'Liste des pays supportés' })
  async getCountries() {
    return {
      message: 'Liste des pays',
      data: [
        { code: 'FR', name: 'France' },
        { code: 'BE', name: 'Belgique' },
        { code: 'CH', name: 'Suisse' },
        { code: 'CA', name: 'Canada' },
        { code: 'MA', name: 'Maroc' },
        { code: 'TN', name: 'Tunisie' },
        { code: 'DZ', name: 'Algérie' },
        { code: 'SN', name: 'Sénégal' },
        { code: 'CI', name: "Côte d'Ivoire" },
        { code: 'CM', name: 'Cameroun' },
      ],
    };
  }

  @Get('cities')
  @ApiOperation({ summary: 'Liste des villes par pays' })
  @ApiQuery({
    name: 'country',
    required: true,
    description: 'Code pays (ex: FR)',
    example: 'FR',
  })
  async getCities(@Query('country') country: string) {
    if (!country) {
      return {
        statusCode: 400,
        message: 'Le paramètre country est requis',
        error: 'Bad Request',
      };
    }

    const citiesByCountry = {
      FR: ['Paris', 'Lyon', 'Marseille', 'Toulouse', 'Nice', 'Nantes'],
      BE: ['Bruxelles', 'Anvers', 'Gand', 'Charleroi', 'Liège', 'Bruges'],
      CH: ['Zürich', 'Genève', 'Bâle', 'Berne', 'Lausanne', 'Winterthour'],
      CA: ['Toronto', 'Montréal', 'Vancouver', 'Calgary', 'Ottawa', 'Edmonton'],
      MA: ['Casablanca', 'Rabat', 'Fès', 'Marrakech', 'Agadir', 'Tanger'],
      TN: ['Tunis', 'Sfax', 'Sousse', 'Kairouan', 'Bizerte', 'Gabès'],
      DZ: ['Alger', 'Oran', 'Constantine', 'Annaba', 'Blida', 'Batna'],
      SN: [
        'Dakar',
        'Thiès',
        'Kaolack',
        'Saint-Louis',
        'Ziguinchor',
        'Diourbel',
      ],
      CI: ['Abidjan', 'Bouaké', 'Daloa', 'Yamoussoukro', 'San-Pédro', 'Divo'],
      CM: ['Douala', 'Yaoundé', 'Garoua', 'Maroua', 'Bamenda', 'Bafoussam'],
    };

    const cities = (citiesByCountry as any)[country.toUpperCase()] || [];

    return {
      message: `Villes pour ${country}`,
      data: cities.map((city: string) => ({ name: city, country })),
    };
  }
}
