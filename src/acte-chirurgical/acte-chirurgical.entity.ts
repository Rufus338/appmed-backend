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
import { Staff } from '../staff/staff.entity';

@Entity()
export class ActeChirurgical {
  @PrimaryGeneratedColumn()
  id!: number;

  // 🧍‍♂️ Patient concerné
  @ManyToOne(() => Patient, (patient) => patient.actesChirurgicaux, {
    onDelete: 'CASCADE',
  })
  patient!: Patient;

  // 🔒 Structure qui a créé l’acte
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

  // 📅 Date et heure de l’opération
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

  @Column('text', { array: true })
  assistants!: string[];

  @Column()
  anesthesiste!: string;

  @Column({ default: false })
  valide!: boolean;

  @Column({ default: false })
  injecteDansDossier!: boolean;

  @Column({ type: 'text', nullable: true })
  remarques?: string;

  @Column('text', { array: true, nullable: true })
  fichiersOperatoires?: string[];

  @ManyToOne(() => Staff, { nullable: true, onDelete: 'SET NULL' })
  validatedBy?: Staff;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  commentaireValidation?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
