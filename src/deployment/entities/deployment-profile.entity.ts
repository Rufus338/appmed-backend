// src/deployment/entities/deployment-profile.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeploymentMode {
  CLOUD = 'CLOUD',
  ON_PREMISE = 'ON_PREMISE',
}

export enum LicenseState {
  UNLICENSED = 'UNLICENSED',
  VALID = 'VALID',
  GRACE = 'GRACE',
  READ_ONLY = 'READ_ONLY',
  INVALID = 'INVALID',
}

@Entity('deployment_profile')
@Index('IDX_DEPLOYMENT_PROFILE_MODE', ['deploymentMode'])
@Index('IDX_DEPLOYMENT_PROFILE_STATE', ['licenseState'])
export class DeploymentProfile {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({
    name: 'deployment_mode',
    type: 'varchar',
    length: 20,
    default: DeploymentMode.CLOUD,
  })
  deploymentMode!: DeploymentMode;

  @Column({
    name: 'deployment_mode_locked',
    type: 'boolean',
    default: false,
  })
  deploymentModeLocked!: boolean;

  @Column({
    name: 'installation_id',
    type: 'uuid',
    nullable: true,
    unique: true,
  })
  installationId?: string | null;

  @Column({
    name: 'install_fingerprint',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  installFingerprint?: string | null;

  @Column({
    name: 'instance_name',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  instanceName?: string | null;

  @Column({
    name: 'structure_public_id',
    type: 'uuid',
    nullable: true,
  })
  structurePublicId?: string | null;

  @Column({
    name: 'license_generation_hwm',
    type: 'int',
    default: 0,
  })
  licenseGenerationHwm!: number;

  @Column({
    name: 'last_seen_timestamp',
    type: 'timestamptz',
    nullable: true,
  })
  lastSeenTimestamp?: Date | null;

  @Column({
    name: 'license_state',
    type: 'varchar',
    length: 20,
    default: LicenseState.UNLICENSED,
  })
  licenseState!: LicenseState;

  @Column({
    name: 'license_state_since',
    type: 'timestamptz',
    nullable: true,
  })
  licenseStateSince?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
