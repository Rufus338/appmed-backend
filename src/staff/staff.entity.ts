// 📁 src/staff/staff.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';
import { User } from '../user/user.entity';

export enum StaffRole {
  MEDECIN = 'MEDECIN',
  SECRETAIRE = 'SECRETAIRE',
  INFIRMIER = 'INFIRMIER',
  LABO = 'LABO',
  ADMIN_LOCAL = 'ADMIN_LOCAL',
}

@Entity()
@Unique(['email'])
@Index('IDX_STAFF_ROLE', ['role'])
@Index('IDX_STAFF_USER_ID', ['user'])
export class Staff {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  nom!: string;

  @Column()
  email!: string;

  @Column()
  password!: string;

  @Column({
    type: 'enum',
    enum: StaffRole,
    default: StaffRole.MEDECIN,
  })
  role!: StaffRole;

  @ManyToOne(() => User, (user) => user.staff, {
    onDelete: 'CASCADE',
  })
  user!: User;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
