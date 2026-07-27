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
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum StatutCaisse {
  FERMEE = 'FERMEE',
  OUVERTE = 'OUVERTE',
  SUSPENDUE = 'SUSPENDUE',
}

@Entity('caisse')
@Index('IDX_caisse_user_date', ['user', 'dateOuverture'])
export class Caisse {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'date' })
  dateOuverture!: Date;

  @Column({ type: 'timestamp', nullable: true })
  dateFermeture?: Date;

  @Column({
    type: 'varchar',
    length: 20,
    default: StatutCaisse.FERMEE,
  })
  statut!: StatutCaisse;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  fondInitial!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalRecettes!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalDepenses!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  soldeTheorique!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  soldeReel!: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  ecart!: number;

  @Column({ type: 'text', nullable: true })
  notesFermeture?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ouverte_par_membership_id' })
  ouverteParMembership?: StaffMembership;

  @Column({ name: 'ouverte_par_membership_id', type: 'uuid', nullable: true })
  ouverteParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'fermee_par_membership_id' })
  fermeeParMembership?: StaffMembership;

  @Column({ name: 'fermee_par_membership_id', type: 'uuid', nullable: true })
  fermeeParMembershipId?: string;

  @OneToMany(() => MouvementCaisse, (mouvement) => mouvement.caisse)
  mouvements!: MouvementCaisse[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

export enum TypeMouvementCaisse {
  RECETTE = 'RECETTE',
  DEPENSE = 'DEPENSE',
  RETRAIT = 'RETRAIT',
  APPROVISIONNEMENT = 'APPROVISIONNEMENT',
  AJUSTEMENT = 'AJUSTEMENT',
}

@Entity('mouvement_caisse')
@Index('IDX_mvt_caisse', ['caisse'])
export class MouvementCaisse {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Caisse, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'caisse_id' })
  caisse!: Caisse;

  @Column({ name: 'caisse_id' })
  caisseId!: number;

  @Column({ type: 'varchar', length: 30 })
  type!: TypeMouvementCaisse;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  montant!: number;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ nullable: true })
  factureId?: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  modePaiement?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'effectue_par_membership_id' })
  effectueParMembership?: StaffMembership;

  @Column({ name: 'effectue_par_membership_id', type: 'uuid', nullable: true })
  effectueParMembershipId?: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  dateMouvement!: Date;

  @CreateDateColumn()
  createdAt!: Date;
}
