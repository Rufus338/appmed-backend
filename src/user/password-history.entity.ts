import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
} from 'typeorm';
import { User } from './user.entity';

@Entity({ name: 'password_history' })
export class PasswordHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, (user: User) => user.passwordHistory, {
    onDelete: 'CASCADE',
  })
  user!: User;

  @Column({ length: 128, name: 'hashed_password' })
  hashedPassword!: string;

  @CreateDateColumn({ name: 'changed_at' })
  changedAt!: Date;
}
