import {
  IsEmail,
  IsString,
  Length,
  IsIn,
  MinLength,
  Matches,
  MaxLength,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { VALID_COUNTRY_CODES } from '../../common/valid-countries';
import { IsValidCityForCountry } from '../../common/is-valid-city-for-country.decorator';

export class CreateUserDto {
  @ApiProperty({ description: 'Nom d\'utilisateur unique' })
  @IsNotEmpty()
  @IsString()
  readonly username!: string;

  @ApiProperty({ description: 'Adresse e-mail' })
  @IsNotEmpty()
  @IsEmail()
  readonly email!: string;

  @ApiProperty({ description: 'Mot de passe (6–20 caractères)' })
  @IsNotEmpty()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*\W)/, {
    message: 'Password too weak',
  })
  readonly password!: string;

  @ApiProperty({
    description: 'Pays (code ISO 3166-1 alpha-2, ex: CD, FR, BE, SN)',
    enum: VALID_COUNTRY_CODES,
  })
  @IsNotEmpty()
  @IsString()
  @IsIn(VALID_COUNTRY_CODES, {
    message: 'Pays non valide. Utilisez un code ISO (ex: CD, FR, BE)',
  })
  readonly country!: string;

  @ApiProperty({ description: 'Ville (doit exister dans le pays sélectionné)' })
  @IsNotEmpty()
  @IsString()
  @IsValidCityForCountry('country', {
    message: 'Ville non valide pour ce pays',
  })
  readonly city!: string;
}
