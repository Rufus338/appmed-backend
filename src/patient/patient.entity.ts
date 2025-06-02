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
import { User } from '../user/user.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity'; // ✅ Ajout
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';

export enum Gender {
  MALE = 'male',
  FEMALE = 'female',
  OTHER = 'other',
}

@Entity()
@Index('IDX_PATIENT_LAST_NAME', ['lastName'])
@Index('IDX_PATIENT_GENDER', ['gender'])
@Index('IDX_PATIENT_USER_ID', ['user'])
export class Patient {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ type: 'date' })
  dateOfBirth!: Date;

  @Column({ type: 'enum', enum: Gender, nullable: true })
  gender?: Gender;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  profession?: string;

  // ✅ Antécédents médicaux
  @Column({ type: 'text', nullable: true })
  antecedentsMedicaux?: string;

  @Column({ type: 'text', nullable: true })
  antecedentsChirurgicaux?: string;

  @Column({ type: 'text', nullable: true })
  antecedentsFamiliaux?: string;

  @Column({ type: 'text', nullable: true })
  allergies?: string;

  // ✅ Archivage soft
  @Column({ type: 'boolean', default: false })
  isArchived!: boolean;

  // ✅ Relation avec utilisateur
  @ManyToOne(() => User, (user) => user.patients, { onDelete: 'CASCADE' })
  user!: User;

  // ✅ Relation avec consultations
  @OneToMany(() => Consultation, (consultation) => consultation.patient)
  consultations!: Consultation[];

  // ✅ Relation avec dossier médical
  @OneToMany(() => DossierMedical, (dossier) => dossier.patient)
  dossiers!: DossierMedical[];

  @OneToMany(() => ActeChirurgical, (acte) => acte.patient)
  actesChirurgicaux!: ActeChirurgical[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
