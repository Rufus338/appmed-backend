// src/message-interstructure/dto/structure-response.dto.ts

export class StructureResponseDto {
  id!: number;
  legalName!: string;
  structureType!: string;
  city!: string;
  country!: string;
  phone!: string;
  address!: string;
  email?: string;
  website?: string;
  specialties?: string;
  services?: string;
}


