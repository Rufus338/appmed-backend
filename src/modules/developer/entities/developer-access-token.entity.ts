import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { DeveloperEnvironment } from './api-key.entity';

@Entity('developer_access_tokens')
@Index(['tokenHash'], { unique: true })
@Index(['applicationId', 'expiresAt'])
export class DeveloperAccessToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId!: string;

  @Column({ name: 'token_hash', length: 128 })
  tokenHash!: string;

  @Column({ name: 'grant_type', length: 32 })
  grantType!: 'authorization_code' | 'client_credentials';

  @Column({ type: 'text', array: true, default: '{}' })
  scopes!: string[];

  @Column({ name: 'subject_id', type: 'uuid', nullable: true })
  subjectId?: string;

  @Column({
    type: 'enum',
    enum: DeveloperEnvironment,
    default: DeveloperEnvironment.SANDBOX,
  })
  environment!: DeveloperEnvironment;

  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt!: Date;

  @Column({ name: 'is_revoked', default: false })
  isRevoked!: boolean;

  @Column({ name: 'revoked_at', type: 'timestamp', nullable: true })
  revokedAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
