import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany,
  CreateDateColumn, UpdateDateColumn, Index, Unique, JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum StatutDevis {
  BROUILLON = 'BROUILLON',
  EN_ATTENTE = 'EN_ATTENTE',
  VALIDE = 'VALIDE',
  REFUSE = 'REFUSE',
  TRANSFORME = 'TRANSFORME',
  EXPIRE = 'EXPIRE',
}

@Entity('devis')
@Unique('UQ_devis_numero', ['user', 'numeroDevis'])
@Index('IDX_devis_user', ['user'])
@Index('IDX_devis_patient', ['patient'])
@Index('IDX_devis_statut', ['statut'])
export class Devis {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;
  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patient_id' })
  patient?: Patient;
  @Column({ name: 'patient_id', nullable: true })
  patientId?: number;

  @Column({ length: 50 })
  numeroDevis!: string;

  @Column({ type: 'date' })
  dateDevis!: Date;

  @Column({ type: 'date', nullable: true })
  dateValidite?: Date;

  @Column({ type: 'varchar', length: 30, default: StatutDevis.BROUILLON })
  statut!: StatutDevis;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantHT!: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTVA!: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTTC!: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantRemise!: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantNet!: number;

  @Column({ type: 'varchar', length: 10, default: 'FC' })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;
  @Column({ type: 'text', nullable: true })
  conditions?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cree_par_membership_id' })
  creeParMembership?: StaffMembership;
  @Column({ name: 'cree_par_membership_id', type: 'uuid', nullable: true })
  creeParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'valide_par_membership_id' })
  valideParMembership?: StaffMembership;
  @Column({ name: 'valide_par_membership_id', type: 'uuid', nullable: true })
  valideParMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  dateValidation?: Date;

  @Column({ nullable: true })
  factureId?: number;

  @OneToMany(() => LigneDevis, (ligne) => ligne.devis, { cascade: true })
  lignes!: LigneDevis[];

  calculerMontants(): void {
    this.montantHT = this.lignes?.reduce((s, l) => s + Number(l.montantHT || 0), 0) || 0;
    this.montantTVA = this.lignes?.reduce((s, l) => s + Number(l.montantTVA || 0), 0) || 0;
    this.montantTTC = this.montantHT + this.montantTVA;
    this.montantNet = this.montantTTC - this.montantRemise;
  }

  @CreateDateColumn()
  createdAt!: Date;
  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum TypeLigneDevis {
  CONSULTATION = 'CONSULTATION',
  EXAMEN = 'EXAMEN',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  HOSPITALISATION = 'HOSPITALISATION',
  MEDICAMENT = 'MEDICAMENT',
  SOIN = 'SOIN',
  CONSOMMABLE = 'CONSOMMABLE',
  PRESTATION = 'PRESTATION',
  AUTRE = 'AUTRE',
}

@Entity('ligne_devis')
@Index('IDX_ligne_devis', ['devis'])
export class LigneDevis {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Devis, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'devis_id' })
  devis!: Devis;
  @Column({ name: 'devis_id' })
  devisId!: number;

  @Column({ type: 'varchar', length: 30 })
  type!: TypeLigneDevis;

  @Column({ length: 50, nullable: true })
  code?: string;
  @Column({ length: 200 })
  libelle!: string;
  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'int', default: 1 })
  quantite!: number;
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  prixUnitaire!: number;
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxTVA!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantHT!: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTVA!: number;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTTC!: number;

  @Column({ type: 'int', nullable: true })
  dureeEstimee?: number;

  @CreateDateColumn()
  createdAt!: Date;
}
