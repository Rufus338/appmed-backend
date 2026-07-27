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
import { Paiement } from './paiement.entity';
import { Caution } from './caution.entity';

export enum StatutCompteFinancier {
  ACTIF = 'ACTIF',
  BLOQUE = 'BLOQUE',
  FERME = 'FERME',
}

@Entity('compte_financier')
@Index('IDX_cf_user', ['user'])
@Index('IDX_cf_patient', ['patient'])
@Index('IDX_cf_statut', ['statut'])
export class CompteFinancier {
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

  @Column({ type: 'varchar', length: 30, default: StatutCompteFinancier.ACTIF })
  statut!: StatutCompteFinancier;

  // Synthèse financière (mise à jour en temps réel)
  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalFacture!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalPaye!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalDu!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalAssurance!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalRemise!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalAvance!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalRembourse!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalCaution!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  soldeCautionDisponible!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  // Relations
  @OneToMany(() => Facture, (facture) => facture.compteFinancier)
  factures!: Facture[];

  @OneToMany(() => Paiement, (paiement) => paiement.compteFinancier)
  paiements!: Paiement[];

  @OneToMany(() => Caution, (caution) => caution.compteFinancier)
  cautions!: Caution[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  /** Mettre à jour la synthèse à partir des factures liées */
  recalculerSynthese(factures: Facture[], paiements: Paiement[], cautions: Caution[]): void {
    this.totalFacture = factures.reduce((s, f) => s + Number(f.montantNet || 0), 0);
    this.totalPaye = paiements
      .filter((p) => p.statut === 'VALIDE')
      .reduce((s, p) => s + Number(p.montant || 0), 0);
    this.totalDu = Math.max(0, this.totalFacture - this.totalPaye - this.totalAssurance);
    this.totalRemise = factures.reduce((s, f) => s + Number(f.montantRemise || 0), 0);
    this.totalAvance = paiements
      .filter((p) => p.typePaiement === 'AVANCE')
      .reduce((s, p) => s + Number(p.montant || 0), 0);
    this.totalRembourse = paiements
      .filter((p) => p.statut === 'REMBOURSE')
      .reduce((s, p) => s + Number(p.montant || 0), 0);
    this.totalCaution = cautions.reduce((s, c) => s + Number(c.montant || 0), 0);
    this.soldeCautionDisponible = cautions
      .filter((c) => c.statut === 'ACTIVE')
      .reduce((s, c) => s + Number(c.soldeDisponible || 0), 0);
  }
}
