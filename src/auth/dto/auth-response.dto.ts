import { ApiProperty } from '@nestjs/swagger';

export class AuthResponseDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwidXNlcm5hbWUiOiJjbGluaXF1ZUhvcGUiLCJpYXQiOjE2ODI3MjQwMDB9.XYZ1234567890',
    description: 'JWT Token à utiliser pour les requêtes sécurisées',
  })
  access_token!: string;
}
