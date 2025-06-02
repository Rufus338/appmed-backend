// 📁 src/staff/dto/staff-response.dto.ts
import { Expose } from 'class-transformer';
import { StaffRole } from '../staff.entity';

export class StaffResponseDto {
  @Expose()
  id!: number;

  @Expose()
  nom!: string;

  @Expose()
  email!: string;

  @Expose()
  role!: StaffRole;

  @Expose()
  createdAt!: Date;

  @Expose()
  updatedAt!: Date;
}
