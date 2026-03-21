import { IsEmail, IsNotEmpty, IsString, MinLength, IsOptional, IsEnum, MaxLength, Matches, IsNumber, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VALID_COUNTRY_CODES } from '../../common/valid-countries';
import { IsValidCityForCountry } from '../../common/is-valid-city-for-country.decorator';
import { LegalForm, StructureType } from '../../user/user.entity';

export class RegisterDto {
  @ApiProperty({ description: "Nom d'utilisateur unique" })
  @IsNotEmpty()
  @IsString()
  readonly username!: string;

  @ApiProperty({
    example: 'john.doe@example.com',
    description: 'Email address for registration'
  })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({
    example: 'secureP@ssword123',
    description: 'Password (minimum 12 characters)',
    minLength: 12
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#.,\-_+])[A-Za-z\d@$!%*?&#.,\-_+]+$/, {
    message: 'Le mot de passe doit contenir au moins 12 caractères, incluant une majuscule, une minuscule, un chiffre et un caractère spécial',
  })
  password!: string;

  @ApiPropertyOptional({
    example: 'John Doe',
    description: 'Full name of the user'
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({
    description: 'Pays (code ISO 3166-1 alpha-2, ex: CD, FR, BE, SN)',
    enum: VALID_COUNTRY_CODES,
  })
  @IsNotEmpty()
  @IsString()
  @IsIn(VALID_COUNTRY_CODES, {
    message: 'Pays non valide. Utilisez un code ISO (ex: CD, FR, BE)',
  })
  country!: string;

  @ApiProperty({ description: 'Ville (doit exister dans le pays sélectionné)' })
  @IsNotEmpty()
  @IsString()
  @IsValidCityForCountry('country', {
    message: 'Ville non valide pour ce pays',
  })
  city!: string;

  // ✅ CHAMPS OBLIGATOIRES pour la structure de santé
  @ApiProperty({ 
    description: 'Nom légal de la structure de santé',
    example: 'Hôpital Central de Kinshasa'
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  readonly legalName!: string;

  @ApiProperty({ 
    description: 'Numéro d\'enregistrement/autorisation de la structure',
    example: 'REG-2024-001'
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  readonly registrationNumber!: string;

  @ApiProperty({ 
    description: 'Type de structure de santé',
    enum: StructureType,
    example: StructureType.HOSPITAL
  })
  @IsNotEmpty()
  @IsEnum(StructureType)
  readonly structureType!: StructureType;

  @ApiProperty({ 
    description: 'Forme juridique de la structure',
    enum: LegalForm,
    example: LegalForm.SARL
  })
  @IsNotEmpty()
  @IsEnum(LegalForm)
  readonly legalForm!: LegalForm;

  @ApiProperty({ 
    description: 'Adresse complète de la structure',
    example: '123 Avenue de la Paix, Commune de Gombe, Kinshasa'
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(500)
  readonly address!: string;

  @ApiProperty({ 
    description: 'Téléphone principal de la structure',
    example: '+243900000000'
  })
  @IsNotEmpty()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message: 'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly phone!: string;

  // ✅ CHAMPS FACULTATIFS pour la structure de santé
  @ApiPropertyOptional({ 
    description: 'Numéro de licence médicale',
    example: 'LIC-MED-2024-001'
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly licenseNumber?: string;

  @ApiPropertyOptional({ 
    description: 'Numéro d\'identification fiscale',
    example: 'TAX-123456789'
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  readonly taxId?: string;

  @ApiPropertyOptional({ 
    description: 'Numéro de fax',
    example: '+243900000001'
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message: 'Le fax doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly fax?: string;

  @ApiPropertyOptional({ 
    description: 'Site web de la structure',
    example: 'https://www.hopital-central-kinshasa.com'
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^https?:\/\/.+\..+/, {
    message: 'L\'URL doit commencer par http:// ou https://',
  })
  readonly website?: string;

  @ApiPropertyOptional({ 
    description: 'Spécialités médicales (séparées par des virgules)',
    example: 'Cardiologie, Neurologie, Chirurgie générale'
  })
  @IsOptional()
  @IsString()
  readonly specialties?: string;

  @ApiPropertyOptional({ 
    description: 'Services offerts (séparés par des virgules)',
    example: 'Consultations, Hospitalisation, Urgences, Laboratoire'
  })
  @IsOptional()
  @IsString()
  readonly services?: string;

  @ApiPropertyOptional({ 
    description: 'Capacité d\'accueil (nombre de lits, etc.)',
    example: 150
  })
  @IsOptional()
  @IsNumber()
  readonly capacity?: number;

  @ApiPropertyOptional({ 
    description: 'Équipements disponibles (séparés par des virgules)',
    example: 'Scanner, IRM, Échographe, Laboratoire complet'
  })
  @IsOptional()
  @IsString()
  readonly equipment?: string;

  // ✅ Informations du directeur médical
  @ApiPropertyOptional({ 
    description: 'Nom du directeur médical',
    example: 'Dr. Jean Mutombo'
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly directorName?: string;

  @ApiPropertyOptional({ 
    description: 'Téléphone du directeur médical',
    example: '+243900000002'
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message: 'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly directorPhone?: string;

  @ApiPropertyOptional({ 
    description: 'Email du directeur médical',
    example: 'directeur@hopital-central.com'
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  readonly directorEmail?: string;

  // ✅ Contact pour la facturation
  @ApiPropertyOptional({ 
    description: 'Nom du contact pour la facturation',
    example: 'Marie Dubois'
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly billingContactName?: string;

  @ApiPropertyOptional({ 
    description: 'Email du contact pour la facturation',
    example: 'facturation@hopital-central.com'
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  readonly billingContactEmail?: string;

  @ApiPropertyOptional({ 
    description: 'Téléphone du contact pour la facturation',
    example: '+243900000003'
  })
  @IsOptional()
  @IsString()
  @Matches(/^(\+\d{1,3}[- ]?)?\d{9,15}$/, {
    message: 'Le téléphone doit être au format international (+243...) ou local (9 à 15 chiffres)',
  })
  readonly billingContactPhone?: string;
} 