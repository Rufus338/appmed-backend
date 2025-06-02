import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MedicamentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  nom!: string; // Molécule

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  forme!: string; // Comprimé, injectable, etc.

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  dose!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  frequence!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  duree!: string;
}
