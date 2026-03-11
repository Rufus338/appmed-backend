import { ApiProperty } from '@nestjs/swagger';

export class UserInfoDto {
  @ApiProperty({ example: 1, description: 'ID de l\'utilisateur' })
  id!: number;

  @ApiProperty({ example: 'user@example.com', description: 'Email de l\'utilisateur' })
  email!: string;

  @ApiProperty({ example: 'user', description: 'Rôle de l\'utilisateur' })
  role!: string;

  @ApiProperty({ example: 'user', description: 'Type d\'utilisateur (user ou staff)', enum: ['user', 'staff'] })
  type!: 'user' | 'staff';

  @ApiProperty({ example: 1, description: 'ID du staff (si type=staff)', required: false })
  staffId?: number;

  @ApiProperty({ example: 'MEDECIN', description: 'Rôle du staff (si type=staff)', required: false })
  staffRole?: string;
}

export class AuthResponseDto {
  @ApiProperty({
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwidXNlcm5hbWUiOiJjbGluaXF1ZUhvcGUiLCJpYXQiOjE2ODI3MjQwMDB9.XYZ1234567890',
    description: 'JWT Token à utiliser pour les requêtes sécurisées',
  })
  accessToken!: string;

  @ApiProperty({
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwidXNlcm5hbWUiOiJjbGluaXF1ZUhvcGUiLCJpYXQiOjE2ODI3MjQwMDB9.XYZ1234567890',
    description: 'Refresh Token pour renouveler le token d\'accès',
  })
  refreshToken!: string;

  @ApiProperty({
    example: 28800,
    description: 'Durée d\'expiration du token en secondes',
  })
  expiresIn!: number;

  @ApiProperty({
    type: UserInfoDto,
    description: 'Informations sur l\'utilisateur connecté',
  })
  user!: UserInfoDto;
}
