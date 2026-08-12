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
// ⚠️ Ne PAS importer CategorieActe ici : il y a un cycle d'import
// (catalogue_acte → user → ... → acte_chirurgical) qui rend l'enum `undefined`
// au moment de l'évaluation des décorateurs TypeORM. On utilise une string.
export type CategorieActeType =
  | 'CHIRURGIE'
  | 'OBSTETRIQUE'
  | 'GYNECOLOGIE'
  | 'NEONATOLOGIE'
  | 'MECANIQUE'
  | 'AUTRE';

/**
 * Statut d'un acte médico-chirurgical (cycle du bloc opératoire).
 * PROGRAMME → PREPARATION → REALISE → TERMINE (avec ANNULE en cas d'abandon).
 */
export enum StatutActe {
  PROGRAMME = 'PROGRAMME',
  PREPARATION = 'PREPARATION',
  REALISE = 'REALISE',
  TERMINE = 'TERMINE',
  ANNULE = 'ANNULE',
}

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

  // ============ NOUVEAU : CYCLE & CATALOGUE ============

  /** Famille médicale : CHIRURGIE, OBSTETRIQUE, GYNECOLOGIE, NEONATOLOGIE, MECANIQUE, AUTRE */
  @Column({ type: 'varchar', length: 50, default: 'CHIRURGIE' })
  categorie!: CategorieActeType;

  /** Statut du cycle : PROGRAMME → PREPARATION → REALISE → TERMINE / ANNULE */
  @Column({ type: 'varchar', length: 50, default: StatutActe.PROGRAMME })
  statut!: StatutActe;

  /** Code de l'acte dans le catalogue (ex: CESARIENNE) — source du prix */
  @Column({ type: 'varchar', length: 100, nullable: true })
  codeActe?: string;

  /** Nom de l'acte tel que choisi dans le catalogue (ex: "Césarienne") */
  @Column({ type: 'varchar', length: 255, nullable: true })
  nomActe?: string;

  /** Salle de bloc opératoire */
  @Column({ type: 'varchar', length: 100, nullable: true })
  salleBloc?: string;

  /** Préparation requise (bilan pré-op, jeûne...) */
  @Column({ type: 'text', nullable: true })
  preparation?: string;

  // ============ OBSTÉTRIQUE / NÉONATOLOGIE ============

  /** Apgar à 1 minute */
  @Column({ type: 'int', nullable: true })
  apgar1?: number;

  /** Apgar à 5 minutes */
  @Column({ type: 'int', nullable: true })
  apgar5?: number;

  /** Apgar à 10 minutes */
  @Column({ type: 'int', nullable: true })
  apgar10?: number;

  /** Mode d'accouchement (AVB, césarienne, ventouse, forceps) */
  @Column({ type: 'varchar', length: 50, nullable: true })
  modeAccouchement?: string;

  /** Délivrance : complète / artificielle / révision utérine */
  @Column({ type: 'varchar', length: 100, nullable: true })
  delivrance?: string;

  /** Poids de naissance (g) */
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  poidsNaissance?: number;

  /** Taille de naissance (cm) */
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  tailleNaissance?: number;

  /** Périmètre crânien (cm) */
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  perimetreCranien?: number;

  /** Sexe du nouveau-né */
  @Column({ type: 'varchar', length: 20, nullable: true })
  sexeNouveauNe?: string;

  /** Lieu de naissance (bloc, salle d'accouchement, domicile...) */
  @Column({ type: 'varchar', length: 100, nullable: true })
  lieuNaissance?: string;

  /** Heure de naissance */
  @Column({ type: 'timestamp', nullable: true })
  heureNaissance?: Date;

  /** Accoucheur / sage-femme ayant réalisé l'accouchement */
  @Column({ type: 'varchar', length: 255, nullable: true })
  accoucheur?: string;

  /** Actes réellement posés en salle (texte libre enrichi) */
  @Column({ type: 'text', nullable: true })
  actesPosesSalle?: string;

  /** Suites post-opératoires / surveillance */
  @Column({ type: 'text', nullable: true })
  suitesPostOp?: string;

  // ============ CHAMPS EXISTANTS (protocole) ============

  // 📅 Date et heure de l'opération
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

