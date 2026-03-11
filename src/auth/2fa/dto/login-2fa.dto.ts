import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumberString, IsString, Length } from 'class-validator';

export class Login2faDto {
  @ApiProperty({
    description:
      'User ID returned after successful password login when 2FA is required',
    example: 1,
  })
  @IsNotEmpty()
  userId!: number;

  @ApiProperty({
    description: 'The 6-digit 2FA code from the authenticator app',
    example: '123456',
  })
  @IsString()
  @IsNotEmpty()
  @IsNumberString()
  @Length(6, 6, { message: 'Le code 2FA doit contenir 6 chiffres.' })
  code!: string;
}
