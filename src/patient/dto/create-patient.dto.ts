// src/patient/dto/create-patient.dto.ts
import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsDateString,
  IsOptional,
  IsEnum,
  IsPhoneNumber,
  IsNotEmpty,
} from 'class-validator';
import { Gender } from '../patient.entity';

export class CreatePatientDto {
  @ApiProperty({ example: 'Jean', description: 'Prénom du patient' })
  @IsNotEmpty()
  @IsString()
  firstName!: string;

  @ApiProperty({ example: 'Mutombo', description: 'Nom de famille du patient' })
  @IsNotEmpty()
  @IsString()
  lastName!: string;

  @ApiProperty({
    example: '1990-01-31',
    description: 'Date de naissance (YYYY-MM-DD)',
  })
  @IsNotEmpty()
  @IsDateString()
  dateOfBirth!: string;

  @ApiProperty({
    example: Gender.MALE,
    enum: Gender,
    description: 'Sexe du patient (M, F, O)',
  })
  @IsNotEmpty()
  @IsEnum(Gender)
  gender!: Gender;

  @ApiProperty({
    example: '+243900000000',
    description: 'Téléphone du patient',
    required: false,
  })
  @IsOptional()
  @IsPhoneNumber()
  phone?: string;

  @ApiProperty({
    example: 'Kinshasa',
    description: 'Adresse du patient',
    required: false,
  })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({
    example: 'Pollen',
    description: 'Allergies connues',
    required: false,
  })
  @IsOptional()
  @IsString()
  allergies?: string;
}
