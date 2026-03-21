import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { DeveloperEnvironment } from './api-key.entity';

@Entity('developer_applications')
@Index(['clientId'], { unique: true })
export class DeveloperApplication {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'client_id', length: 80 })
  clientId!: string;

  @Column({ name: 'client_secret_hash', length: 128 })
  clientSecretHash!: string;

  @Column({ name: 'redirect_uris', type: 'text', array: true, default: '{}' })
  redirectUris!: string[];

  @Column({ type: 'text', array: true, default: '{}' })
  scopes!: string[];

  @Column({
    name: 'grant_types',
    type: 'text',
    array: true,
    default: '{authorization_code,client_credentials}',
  })
  grantTypes!: string[];

  @Column({
    type: 'enum',
    enum: DeveloperEnvironment,
    default: DeveloperEnvironment.SANDBOX,
  })
  environment!: DeveloperEnvironment;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ name: 'last_used_at', type: 'timestamp', nullable: true })
  lastUsedAt?: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
