// src/clinical-context/entities/clinical-alert.entity.ts
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';

export type AlertCriticality = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

/**
 * ClinicalAlert Entity
 * Represents clinical alerts derived from context (vitals, allergies, drug interactions, etc.)
 * Immutable and append-only for forensic traceability
 */
@Entity({ name: 'clinical_alerts' })
@Index(['tenantId', 'patientId'])
@Index(['tenantId', 'patientId', 'createdAt'])
export class ClinicalAlert {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', nullable: false })
  tenantId!: string;

  @Column({ type: 'uuid', nullable: false })
  patientId!: string;

  @Column({ type: 'varchar', nullable: false })
  code!: string; // e.g., 'SEVERE_ALLERGY', 'HIGH_BP', 'SPO2_CRITICAL'

  @Column({ type: 'varchar', nullable: false })
  label!: string; // Localized label

  @Column({ type: 'varchar', nullable: true })
  detail?: string; // Additional context (e.g., "130/80 mmHg")

  @Column({
    type: 'enum',
    enum: ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'],
    default: 'MODERATE',
  })
  criticality!: AlertCriticality;

  @Column({ type: 'varchar', nullable: true })
  source?: string; // Where this alert came from (e.g., 'VITALS', 'ALLERGIES', 'DRUG_INTERACTION')

  @Column({ type: 'boolean', default: false })
  requiresAcknowledgement: boolean = false; // Medico-legal requirement

  @Column({ type: 'varchar', default: 'normal' })
  medicoLegalPriority: 'normal' | 'high' | 'critical' = 'normal'; // For audit/legal prioritization

  @Column({ type: 'uuid', nullable: true })
  acknowledgedBy?: string; // User who acknowledged (null if not acknowledged)

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt?: Date; // When acknowledged

  @Column({ type: 'varchar', nullable: true })
  acknowledgmentId?: string; // Reference for audit trail

  @Column({ type: 'boolean', default: false })
  isDismissible: boolean = false; // Can user dismiss this alert?

  @Column({ type: 'varchar', nullable: true })
  contextVersionHash?: string; // Hash of context version when alert was generated

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt?: Date; // Optional: Alert expiration time
}
