import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
  Index,
} from 'typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';

// ✅ PHASE 6: Indexes critiques — consultationId et hospitalizationId sont des FK fréquemment jointes
@Entity()
@Index('IDX_ORDONNANCE_CONSULTATION_ID', ['consultationId'])
@Index('IDX_ORDONNANCE_HOSPITALIZATION_ID', ['hospitalizationId'])
@Index('IDX_ORDONNANCE_FOLLOWUP_ID', ['hospitalizationFollowUpId'])
@Index('IDX_ORDONNANCE_USER_ID', ['userId'])
@Index('IDX_ORDONNANCE_CREATED_AT', ['createdAt'])
export class Ordonnance {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'simple-json', nullable: true, default: null })
  medicaments!: {
    nom: string;
    forme: string;
    frequence: string;
    dci?: string;
    dosage?: string;
    duree?: string;
    voieAdministration?: string;
    indication?: string;
    medicamentId?: number | null;
    quantite?: number;
  }[];

  @Column({ type: 'text', nullable: true })
  remarques?: string;

  // ========================================
  // SECTION PROTOCOLE THÉRAPEUTIQUE (snapshot historique)
  // ========================================
  /** Protocole appliqué (préremplissage) — null si saisie manuelle. */
  @Column({ type: 'int', nullable: true, name: 'protocol_id' })
  protocolId?: number | null;

  /** Version du protocole au moment de l'application. */
  @Column({ type: 'int', nullable: true, name: 'protocol_version' })
  protocolVersion?: number | null;

  /**
   * Snapshot des valeurs appliquées : garantit que l'ordonnance reste
   * historiquement stable même si le protocole est modifié ensuite.
   */
  @Column({ type: 'jsonb', nullable: true, name: 'protocol_snapshot' })
  protocolSnapshot?: Record<string, any> | null;

  // ========================================
  // SECTION ASSOCIATIONS
  // ========================================

  @ManyToOne(() => Consultation, (consultation: Consultation) => consultation.ordonnances, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'consultationId' })
  consultation?: Consultation;

  @Column({ name: 'consultationId', nullable: true })
  consultationId?: number;

  @ManyToOne(
    () => Hospitalization,
    (hospitalization: Hospitalization) => hospitalization.ordonnances,
    {
      onDelete: 'CASCADE',
      nullable: true,
    },
  )
  @JoinColumn({ name: 'hospitalizationId' })
  hospitalization?: Hospitalization;

  @Column({ name: 'hospitalizationId', nullable: true })
  hospitalizationId?: number;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  @Column({ name: 'patientId', nullable: true })
  patientId?: number;

  @ManyToOne(
    () => HospitalizationFollowUp,
    (followUp: HospitalizationFollowUp) => followUp.ordonnances,
    {
      onDelete: 'CASCADE',
      nullable: true,
    },
  )
  @JoinColumn({ name: 'hospitalizationFollowUpId' })
  hospitalizationFollowUp?: HospitalizationFollowUp;

  @Column({ name: 'hospitalizationFollowUpId', nullable: true })
  hospitalizationFollowUpId?: number;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  validatedByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'validatedByMembershipId', nullable: true })
  validatedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true }) // Utilisation de timestamp pour PostgreSQL
  validatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  commentaireValidation?: string;

  // ========================================
  // SECTION SÉCURITÉ CRÉATEUR-ONLY
  // ========================================
  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: false })
  createdByMembershipId!: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdByMembershipId' })
  createdByMembership?: StaffMembership;

  // ✅ Isolation multi-tenant
  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'boolean', default: false })
  estExterne!: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  sourceExterne?: string;

  @OneToMany('Dispensation', 'ordonnance')
  dispensations?: any[];

  @UpdateDateColumn()
  updatedAt!: Date;
}
