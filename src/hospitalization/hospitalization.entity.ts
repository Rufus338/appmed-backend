import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { HospitalizationFollowUp } from './hospitalization-followup.entity';

export enum HospitalizationStatus {
  ADMITTED = 'ADMITTED',             // Admission
  IN_TREATMENT = 'IN_TREATMENT',     // En traitement
  PENDING_DISCHARGE = 'PENDING_DISCHARGE', // En attente de sortie
  TRANSFERRED = 'TRANSFERRED',       // Transféré
  DISCHARGED = 'DISCHARGED',         // Sorti
}

export enum RoomType {
  STANDARD = 'STANDARD',
  VIP = 'VIP',
  VVIP = 'VVIP',
}

export enum DischargeType {
  NORMAL = 'NORMAL',               // Sortie normale
  AGAINST_ADVICE = 'AGAINST_ADVICE', // Sortie contre avis médical
  TRANSFER = 'TRANSFER',           // Transfert vers autre service/établissement
  DECEASED = 'DECEASED',           // Décès
}

@Entity('hospitalization')
@Index('IDX_HOSPITALIZATION_PATIENT_ID', ['patient'])
@Index('IDX_HOSPITALIZATION_DEPARTMENT', ['department'])
@Index('IDX_HOSPITALIZATION_STATUS', ['status'])
@Index('IDX_HOSPITALIZATION_ADMISSION_DATE', ['admissionDate'])
@Index('IDX_HOSPITALIZATION_RESPONSIBLE_DOCTOR', ['responsibleDoctorMembershipId'])
export class Hospitalization {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE', nullable: false })
  patient!: Patient;

  @ManyToOne(() => Consultation, { nullable: true })
  originConsultation?: Consultation;

  @ManyToOne(() => StaffMembership, { nullable: false })
  responsibleDoctorMembership!: StaffMembership;
  
  @Column({ type: 'uuid', name: 'responsibleDoctorMembershipId', nullable: false })
  responsibleDoctorMembershipId!: string;
  
  @ManyToOne(() => User, { nullable: false })
  user!: User;

  @ManyToOne(() => Department, { nullable: false })
  department!: Department;

  @OneToMany(() => Examen, (examen) => examen.hospitalization)
  examens!: Examen[];

  @OneToMany(() => Ordonnance, (ordonnance) => ordonnance.hospitalization)
  ordonnances!: Ordonnance[];

  @OneToMany(() => HospitalizationFollowUp, (followup) => followup.hospitalization)
  followups!: HospitalizationFollowUp[];

  @Column({ type: 'text' })
  admissionReason!: string;

  @Column({ type: 'timestamp' })
  admissionDate!: Date;

  @Column({ type: 'timestamp', nullable: true })
  dischargeDate?: Date;

  @Column({
    type: 'varchar',
    length: 50,
    enum: HospitalizationStatus,
    default: HospitalizationStatus.ADMITTED,
  })
  status!: HospitalizationStatus;

  @Column({
    type: 'varchar',
    length: 20,
    enum: RoomType,
    default: RoomType.STANDARD,
    nullable: true,
  })
  roomType?: RoomType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  room?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  bed?: string;

  @Column({ type: 'text', nullable: true })
  medicalNotes?: string;

  @Column({ type: 'text', nullable: true })
  treatmentPlan?: string;

  @Column({ type: 'text', nullable: true })
  dischargeSummary?: string;

  @Column({ type: 'text', nullable: true })
  transferDetails?: string;

  @Column({ type: 'timestamp', nullable: true })
  pendingDischargeDate?: Date;

  @Column({
    type: 'varchar',
    length: 50,
    enum: DischargeType,
    nullable: true,
  })
  dischargeType?: DischargeType;

  // ✅ SÉCURITÉ: Ownership (créateur) - pour les modifications
  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: false })
  createdByMembershipId!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
} 