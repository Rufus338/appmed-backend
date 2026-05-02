import {
  IsEmail,
  IsString,
  Length,
  IsIn,
  MinLength,
  Matches,
  MaxLength,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { VALID_COUNTRY_CODES } from '../../common/valid-countries';
import { IsValidCityForCountry } from '../../common/is-valid-city-for-country.decorator';
import { LegalForm, StructureType } from '../user.entity';

export class CreateUserDto {
  @ApiProperty({ description: "Nom d'utilisateur unique" })
  @IsNotEmpty()
  @IsString()
  @MinLength(3, { message: "Le nom d'utilisateur doit contenir au moins 3 caractères" })
  @MaxLength(50, { message: "Le nom d'utilisateur ne peut pas dépasser 50 caractères" })
  readonly username!: string;

  @ApiProperty({ description: 'Adresse e-mail' })
  @IsNotEmpty()
  @IsEmail()
  readonly email!: string;

  @ApiProperty({
    description:
      'Mot de passe (minimum 8 caractères avec majuscule, minuscule, chiffre et caractère spécial)',
    example: 'MySecureP@ssw0rd123',
  })
  @IsNotEmpty({ message: 'Le mot de passe est obligatoire' })
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères' })
  @MinLength(12, {
    message: 'Le mot de passe doit contenir au moins 12 caractères',
  })
  @MaxLength(128, {
    message: 'Le mot de passe ne peut pas dépasser 128 caractères',
  })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/, {
    message:
      'Le mot de passe doit contenir au moins une majuscule, une minuscule, un chiffre et un caractère spécial (@$!%*?&)',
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

  // ✅ CHAMPS OBLIGATOIRES pour la structure de santé
  @ApiProperty({
    description: 'Nom légal de la structure de santé',
    example: 'Hôpital Central de Kinshasa',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  readonly legalName!: string;

  @ApiProperty({
    description: "Numéro d'enregistrement/autorisation de la structure",
    example: 'REG-2024-001',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  readonly registrationNumber!: string;

  @ApiProperty({
    description: 'Type de structure de santé',
    enum: StructureType,
    example: StructureType.HOSPITAL,
  })
  @IsNotEmpty()
  @IsEnum(StructureType)
  readonly structureType!: StructureType;

  @ApiProperty({
    description: 'Forme juridique de la structure',
    enum: LegalForm,
    example: LegalForm.SARL,
  })
  @IsNotEmpty()
  @IsEnum(LegalForm)
  readonly legalForm!: LegalForm;

  @ApiProperty({
    description: 'Adresse complète de la structure',
    example: '123 Avenue de la Paix, Commune de Gombe, Kinshasa',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(500)
  readonly address!: string;

  @ApiProperty({
    description: 'Téléphone principal de la structure',
    example: '+243900000000',
  })
  @IsNotEmpty()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message:
      'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly phone!: string;

  // ✅ CHAMPS FACULTATIFS pour la structure de santé
  @ApiProperty({
    description: 'Numéro de licence médicale',
    example: 'LIC-MED-2024-001',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly licenseNumber?: string;

  @ApiProperty({
    description: "Numéro d'identification fiscale",
    example: 'TAX-123456789',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  readonly taxId?: string;

  @ApiProperty({
    description: 'Numéro de fax',
    example: '+243900000001',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message:
      'Le fax doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly fax?: string;

  @ApiProperty({
    description: 'Site web de la structure',
    example: 'https://www.hopital-central-kinshasa.com',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^https?:\/\/.+\..+/, {
    message: "L'URL doit commencer par http:// ou https://",
  })
  readonly website?: string;

  @ApiProperty({
    description: 'Spécialités médicales (séparées par des virgules)',
    example: 'Cardiologie, Neurologie, Chirurgie générale',
    required: false,
  })
  @IsOptional()
  @IsString()
  readonly specialties?: string;

  @ApiProperty({
    description: 'Services offerts (séparés par des virgules)',
    example: 'Consultations, Hospitalisation, Urgences, Laboratoire',
    required: false,
  })
  @IsOptional()
  @IsString()
  readonly services?: string;

  @ApiProperty({
    description: "Capacité d'accueil (nombre de lits, etc.)",
    example: 150,
    required: false,
  })
  @IsOptional()
  @IsNumber()
  readonly capacity?: number;

  @ApiProperty({
    description: 'Équipements disponibles (séparés par des virgules)',
    example: 'Scanner, IRM, Échographe, Laboratoire complet',
    required: false,
  })
  @IsOptional()
  @IsString()
  readonly equipment?: string;

  // ✅ Informations du directeur médical
  @ApiProperty({
    description: 'Nom du directeur médical',
    example: 'Dr. Jean Mutombo',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly directorName?: string;

  @ApiProperty({
    description: 'Téléphone du directeur médical',
    example: '+243900000002',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message:
      'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly directorPhone?: string;

  @ApiProperty({
    description: 'Email du directeur médical',
    example: 'directeur@hopital-central.com',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  readonly directorEmail?: string;

  // ✅ Contact pour la facturation
  @ApiProperty({
    description: 'Nom du contact pour la facturation',
    example: 'Marie Dubois',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly billingContactName?: string;

  @ApiProperty({
    description: 'Email du contact pour la facturation',
    example: 'facturation@hopital-central.com',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  readonly billingContactEmail?: string;

  @ApiProperty({
    description: 'Téléphone du contact pour la facturation',
    example: '+243900000003',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message:
      'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly billingContactPhone?: string;
}
