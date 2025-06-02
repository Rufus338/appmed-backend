import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PasswordHistory } from './password-history.entity';
import { Patient } from '../patient/patient.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { Staff } from '../staff/staff.entity';
import { EmailToken } from '../email/email-token.entity';

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
}

@Entity('user')
export class User {
  @PrimaryGeneratedColumn() id!: number;

  @Column({ unique: true, length: 50 })
  username!: string;

  @Column({ unique: true, length: 100 })
  email!: string;

  @Column({ length: 50 }) country!: string;
  @Column({ length: 50 }) city!: string;

  @Column({ name: 'hashed_password', type: 'varchar', length: 60 })
  hashedPassword!: string;

  @Column({
    name: 'hashed_refresh_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  hashedRefreshToken?: string;

  @Column({
    type: 'varchar',
    length: 10,
    default: UserRole.USER,
  })
  role!: UserRole;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified!: boolean;

  @Column({
    name: 'current_refresh_token_jti',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  currentRefreshTokenJti?: string;

  @Column('text', {
    name: 'revoked_refresh_token_jtis',
    array: true,
    default: () => 'ARRAY[]::text[]',
  })
  revokedRefreshTokenJtis!: string[];

  @Column({ type: 'varchar', nullable: true })
  twoFactorSecret?: string;

  @Column({ type: 'boolean', default: false })
  isTwoFactorEnabled!: boolean;

  @Column('simple-array', { name: 'hashed_2fa_backup_codes', nullable: true })
  hashedTwoFactorBackupCodes?: string[];

  @OneToMany(() => PasswordHistory, (ph) => ph.user, { cascade: true })
  passwordHistory!: PasswordHistory[];

  @OneToMany(() => Patient, (p) => p.user)
  patients!: Patient[];

  @OneToMany(() => ActeChirurgical, (a) => a.user)
  actesChirurgicaux!: ActeChirurgical[];

  @OneToMany(() => Staff, (s) => s.user)
  staff!: Staff[];

  @OneToMany(() => EmailToken, (et) => et.user, { cascade: true })
  emailTokens!: EmailToken[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'boolean', default: false })
  isDeleted!: boolean;
}
