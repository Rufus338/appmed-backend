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
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Examen } from '../examens/examens.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { User } from '../user/user.entity';

@Index(['patient', 'user', 'isValidated', 'departement'])
@Index('IDX_CONSULTATION_CREATED_AT', ['createdAt'])
@Index('IDX_CONSULTATION_PATIENT_ID', ['patient'])
@Index('IDX_CONSULTATION_USER_ID', ['user'])
@Entity()
export class Consultation {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Patient, (patient) => patient.consultations, {
    onDelete: 'CASCADE',
  })
  patient!: Patient;

  @ManyToOne(() => User, { nullable: false })
  user!: User;

  @Column({ length: 100 })
  departement!: string;

  @Column({ length: 100 })
  nomMedecin!: string;

  @Column({ type: 'text', nullable: true })
  plaintesPrincipales?: string;

  @Column({ type: 'text', nullable: true })
  histoireMaladie?: string;

  @Column({ type: 'text', nullable: true })
  antecedents?: string;

  @Column({ type: 'text', nullable: true })
  complementAnamnese?: string;

  @Column({ type: 'text', nullable: true })
  etatGeneral?: string;

  @Column({ type: 'text', nullable: true })
  signesVitaux?: string;

  @Column({ type: 'text', nullable: true })
  teteEtCou?: string;

  @Column({ type: 'text', nullable: true })
  thorax?: string;

  @Column({ type: 'text', nullable: true })
  abdomen?: string;

  @Column({ type: 'text', nullable: true })
  membreSuperieur?: string;

  @Column({ type: 'text', nullable: true })
  membreInferieur?: string;

  @Column({ type: 'text', nullable: true })
  autresParticularites?: string;

  @Column({ type: 'text', nullable: true })
  brouillonResumeIA?: string;

  @Column({ type: 'text', nullable: true })
  hypothesesDiagnostiquesManuelles?: string;

  @Column({ type: 'text', nullable: true })
  priseEnChargeManuelle?: string;

  @Column({ type: 'boolean', default: false })
  isValidated!: boolean;

  @Column({ type: 'jsonb', nullable: true })
  ordonnanceValidee?: { nom: string; dosage: string; frequence: string }[];

  @Column({ type: 'jsonb', nullable: true })
  examensValides?: string[];

  @Column({ type: 'text', array: true, nullable: true })
  diagnosticsConfirmes?: string[];

  @Column({ type: 'text', array: true, nullable: true })
  examensSignificatifs?: string[];

  @OneToMany(() => Ordonnance, (ordonnance) => ordonnance.consultation)
  ordonnances!: Ordonnance[];

  @OneToMany(() => Examen, (examen) => examen.consultation)
  examens!: Examen[];

  @OneToMany(() => ActeChirurgical, (acte) => acte.consultation)
  actesChirurgicaux!: ActeChirurgical[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
