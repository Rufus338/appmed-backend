import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token previously issued to the user',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString()
  readonly refresh_token!: string;

  @ApiProperty({ description: 'User ID (sub)', example: 1 })
  @IsNumber()
  readonly sub!: number;

  @ApiProperty({ description: 'JWT ID (jti)', example: 'uuid-jti' })
  @IsString()
  readonly jti!: string;
}
