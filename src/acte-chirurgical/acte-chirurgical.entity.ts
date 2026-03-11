import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity'; // Structure (hôpital)
import { Consultation } from '../consultation/consultation.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Entity()
export class ActeChirurgical {
  @PrimaryGeneratedColumn()
  id!: number;

  // 🧍‍♂️ Patient concerné
  @ManyToOne(() => Patient, (patient) => patient.actesChirurgicaux, {
    onDelete: 'CASCADE',
  })
  patient!: Patient;

  // 🔒 Structure qui a créé l'acte
  @ManyToOne(() => User, (user) => user.actesChirurgicaux, {
    onDelete: 'CASCADE',
  })
  user!: User;

  // 📋 (optionnel) Consultation liée
  @ManyToOne(() => Consultation, (c) => c.actesChirurgicaux, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  consultation?: Consultation;

  // �� Date et heure de l'opération
  @Column({ type: 'timestamp' })
  dateOperation!: Date;

  // 🏥 Infos médicales et opératoires
  @Column({ type: 'text' })
  indication!: string;

  @Column({ type: 'text' })
  diagnosticPreOp!: string;

  @Column({ type: 'text' })
  typeIntervention!: string;

  @Column({ type: 'text' })
  deroulement!: string;

  @Column({ type: 'text' })
  constats!: string;

  @Column({ type: 'text' })
  actesPoses!: string;

  @Column({ type: 'text' })
  surveillancePostOp!: string;

  // 👨‍⚕️ Équipe médicale
  @Column()
  chirurgienPrincipal!: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  chirurgienMembership?: StaffMembership;

  @Column({ type: 'uuid', nullable: true })
  chirurgienMembershipId?: string;

  @Column('text', { array: true })
  assistants!: string[];

  @Column('uuid', { array: true, nullable: true })
  assistantMembershipIds?: string[];

  @Column('text', { array: true })
  anesthesistes!: string[];

  @Column('uuid', { array: true, nullable: true })
  anesthesisteMembershipIds?: string[];

  @Column({ type: 'text', nullable: true })
  typeAnesthesie?: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  scoreAsa?: string;

  @Column({ type: 'timestamp', nullable: true })
  heureDebut?: Date;

  @Column({ type: 'timestamp', nullable: true })
  heureFin?: Date;

  @Column({ type: 'int', nullable: true })
  dureeMinutes?: number;

  @Column({ type: 'text', nullable: true })
  diagnosticPostOp?: string;

  @Column({ default: false })
  valide!: boolean;

  @Column({ default: false })
  injecteDansDossier!: boolean;

  @Column({ type: 'text', nullable: true })
  remarques?: string;

  @Column('text', { array: true, nullable: true })
  fichiersOperatoires?: string[];

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  validatedByMembership?: StaffMembership;

  @Column({ type: 'uuid', nullable: true })
  validatedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  commentaireValidation?: string;

  // ✅ SÉCURITÉ: Ownership (créateur) - pour les modifications/archivages
  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string;

  @Column()
  type!: string;

  @Column()
  description!: string;

  @ManyToOne(() => StaffMembership, { nullable: false })
  medecinMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'medecinMembershipId', nullable: false })
  medecinMembershipId!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
