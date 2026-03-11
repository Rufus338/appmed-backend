import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, MaxLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token previously issued to the user',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString()
  @MaxLength(1000) // ✅ MOYENNE #11: Limiter longueur token (protection DoS)
  readonly refresh_token!: string;

  @ApiProperty({ description: 'User ID (sub)', example: 1 })
  @IsNumber()
  readonly sub!: number;

  @ApiProperty({ description: 'JWT ID (jti)', example: 'uuid-jti' })
  @IsString()
  @MaxLength(255) // ✅ MOYENNE #11: Limiter longueur jti (protection DoS)
  readonly jti!: string;
}
