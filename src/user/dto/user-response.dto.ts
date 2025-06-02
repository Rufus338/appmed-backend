import { Expose } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../user.entity';

export class UserResponseDto {
  @ApiProperty() @Expose() readonly id!: number;
  @ApiProperty() @Expose() readonly username!: string;
  @ApiProperty() @Expose() readonly email!: string;
  @ApiProperty() @Expose() readonly country!: string;
  @ApiProperty() @Expose() readonly city!: string;
  @ApiProperty({ enum: UserRole }) @Expose() readonly role!: UserRole;
  @ApiProperty() @Expose() readonly emailVerified!: boolean;
}
