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
import { Patient } from '../patient/patient.entity';
import { Facture } from './facture.entity';

export enum TypeAssurance {
  PRIVEE = 'PRIVEE',
  MUTUELLE = 'MUTUELLE',
  ENTREPRISE = 'ENTREPRISE',
  ONG = 'ONG',
  ETAT = 'ETAT',
  PRISE_EN_CHARGE_FAMILIALE = 'PRISE_EN_CHARGE_FAMILIALE',
  GRATUITE = 'GRATUITE',
  AUTRE = 'AUTRE',
}

@Entity('assurance')
@Index('IDX_assurance_user', ['user'])
@Index('IDX_assurance_type', ['user', 'type'])
@Index('IDX_assurance_active', ['isActive'])
export class Assurance {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'varchar', length: 30, default: TypeAssurance.PRIVEE })
  type!: TypeAssurance;

  @Column({ length: 200, nullable: false })
  nom!: string;

  @Column({ length: 50, nullable: true })
  code?: string;

  @Column({ length: 100, nullable: true })
  numeroContrat?: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxPriseEnCharge!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  plafondAnnuel?: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  plafondParActe?: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  franchise?: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'date', nullable: true })
  dateDebut?: Date;

  @Column({ type: 'date', nullable: true })
  dateFin?: Date;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  // ✅ Comptabilité financière
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  montantTotalFacture!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  montantTotalPaye!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  montantRestantDu!: number;

  @OneToMany(() => Facture, (facture) => facture.assurance)
  factures!: Facture[];

  @OneToMany(() => PriseEnCharge, (pec) => pec.assurance)
  prisesEnCharge!: PriseEnCharge[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

/**
 * PriseEnCharge — Lie un patient a une assurance pour une periode donnee
 */
@Entity('prise_en_charge')
@Index('IDX_pec_user', ['user'])
@Index('IDX_pec_patient', ['patient'])
@Index('IDX_pec_assurance', ['assurance'])
@Index('IDX_pec_active', ['isActive'])
export class PriseEnCharge {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => Patient, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @Column({ name: 'patient_id' })
  patientId!: number;

  @ManyToOne(() => Assurance, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assurance_id' })
  assurance!: Assurance;

  @Column({ name: 'assurance_id' })
  assuranceId!: number;

  @Column({ length: 50, nullable: true })
  numeroAdherent?: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  tauxDerogatoire?: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  plafondDerogatoire?: number;

  @Column({ type: 'date' })
  dateDebut!: Date;

  @Column({ type: 'date', nullable: true })
  dateFin?: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  montantConsomme!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  /** Calculer le montant restant du plafond */
  get plafondRestant(): number {
    const plafond = this.plafondDerogatoire || this.assurance?.plafondAnnuel || Infinity;
    return Math.max(0, plafond - this.montantConsomme);
  }

  /** Verifier si la prise en charge est valide pour un montant donne */
  peutCouvrir(montant: number): boolean {
    if (!this.isActive) return false;
    const plafond = this.plafondDerogatoire || this.assurance?.plafondAnnuel;
    if (plafond && this.montantConsomme + montant > plafond) return false;
    return true;
  }
}

