// src/license-authority/entities/installation-anomaly.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('installation_anomaly')
@Index('IDX_INSTALLATION_ANOMALY_INSTALLATION', ['installationId'])
@Index('IDX_INSTALLATION_ANOMALY_TYPE', ['type'])
@Index('IDX_INSTALLATION_ANOMALY_OCCURRED', ['occurredAt'])
export class InstallationAnomaly {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'installation_id', type: 'uuid' })
  installationId!: string;

  @Column({ name: 'type', type: 'varchar', length: 40 })
  type!: string;

  @Column({ name: 'detail', type: 'varchar', length: 300, nullable: true })
  detail?: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt!: Date;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt!: Date;
}
