import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Consultation } from '../consultation/consultation.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity'; // ✅ Ajout
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum Gender {
  MALE = 'male',
  FEMALE = 'female',
  OTHER = 'other',
}

export enum BloodType {
  A_POSITIVE = 'A+',
  A_NEGATIVE = 'A-',
  B_POSITIVE = 'B+',
  B_NEGATIVE = 'B-',
  AB_POSITIVE = 'AB+',
  AB_NEGATIVE = 'AB-',
  O_POSITIVE = 'O+',
  O_NEGATIVE = 'O-',
}

export enum PatientStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

// ✅ PHASE 6: Indexes étendus — dateOfBirth/status/isArchived/createdAt absents avant
@Entity()
@Index('IDX_PATIENT_LAST_NAME', ['lastName'])
@Index('IDX_PATIENT_GENDER', ['gender'])
@Index('IDX_PATIENT_USER_ID', ['user'])
@Index('IDX_PATIENT_STATUS', ['status'])
@Index('IDX_PATIENT_CREATED_AT', ['createdAt'])
@Index('IDX_PATIENT_USER_STATUS', ['user', 'status'])
export class Patient {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ type: 'date' })
  dateOfBirth!: Date;

  @Column({ type: 'text', enum: Gender, nullable: true })
  gender?: Gender;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  profession?: string;

  @Column({ type: 'enum', enum: BloodType, nullable: true })
  bloodType?: BloodType;

  @Column({ type: 'enum', enum: PatientStatus, default: PatientStatus.ACTIVE })
  status!: PatientStatus;

  // ✅ Antécédents médicaux
  @Column({ type: 'text', nullable: true })
  antecedentsMedicaux?: string;

  @Column({ type: 'text', nullable: true })
  antecedentsChirurgicaux?: string;

  @Column({ type: 'text', nullable: true })
  antecedentsFamiliaux?: string;

  @Column({ type: 'text', nullable: true })
  allergies?: string;

  // ✅ Contact d'urgence
  @Column({ type: 'varchar', length: 100, nullable: true })
  emergencyContactName?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  emergencyContactPhone?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  emergencyContactRelationship?: string;

  // ✅ Notes supplémentaires
  @Column({ type: 'text', nullable: true })
  notes?: string;

  // ✅ Archivage soft
  @Column({ type: 'boolean', default: false })
  isArchived!: boolean;

  // ✅ Transfer tracking - Statut de transfert
  @Column({ type: 'boolean', default: false })
  isTransferred!: boolean; // Patient transféré vers une autre structure

  @Column({ type: 'timestamp', nullable: true })
  lastTransferDate?: Date;

  // ⚠️ Legacy (staffId number) - conservé temporairement pour compatibilité
  @Column({ type: 'int', nullable: true })
  lastTransferBy?: number; // Staff (legacy) qui a initié le transfert

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lastTransferByMembershipId' })
  lastTransferByMembership?: StaffMembership; // Membership qui a initié le transfert

  @Column({ type: 'uuid', nullable: true })
  lastTransferByMembershipId?: string;

  @Column({ type: 'int', nullable: true })
  transferredToStructure?: number; // ID de la structure receveuse (User.id)

  @Column({ type: 'int', nullable: true })
  transferredFromStructure?: number; // ID de la structure d'origine (User.id)

  @Column({ type: 'int', nullable: true })
  originalPatientId?: number; // ID du patient dans la structure d'origine

  @Column({ type: 'int', nullable: true })
  transferMessageId?: number; // ID du message de transfert

  // ✅ Relation avec utilisateur
  @ManyToOne(() => User, (user: User) => user.patients, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' }) // ✅ Spécifier explicitement le nom de la colonne (TypeORM génère automatiquement userId)
  user!: User;

  // ✅ Relation avec consultations - CRITIQUE #7: Retirer lazy loading pour éviter N+1 queries
  @OneToMany(
    () => Consultation,
    (consultation: Consultation) => consultation.patient,
    {
      cascade: false,
      onDelete: 'RESTRICT', // ✅ ÉLEVÉ #19: Empêcher suppression si consultations existent
    },
  )
  consultations!: Consultation[];

  // ✅ Relation avec dossier médical - ÉLEVÉ #19: Définir cascade
  @OneToMany(
    () => DossierMedical,
    (dossier: DossierMedical) => dossier.patient,
    {
      cascade: false,
      onDelete: 'RESTRICT', // Empêcher suppression si dossiers existent
    },
  )
  dossiers!: DossierMedical[];

  @OneToMany(() => ActeChirurgical, (acte: ActeChirurgical) => acte.patient, {
    cascade: false,
    onDelete: 'RESTRICT', // Empêcher suppression si actes existent
  })
  actesChirurgicaux!: ActeChirurgical[];

  // ✅ SÉCURITÉ: Ownership (créateur) - pour les modifications/archivages
  @Column({ name: 'createdByStaffId', nullable: true })
  createdByStaffId?: number; // Nullable car patients existants peuvent ne pas avoir ce champ

  // Historique des constantes vitales et dernier enregistrement (JSON)
  @Column({ type: 'jsonb', nullable: true })
  vitalsHistory?: any[];

  @Column({ type: 'jsonb', nullable: true })
  latestVitals?: Record<string, any>;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
