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
import { LigneEntree } from './ligne-entree.entity';

export enum TypeEntree {
  ACHAT = 'ACHAT',
  DON = 'DON',
  RETOUR = 'RETOUR',
  TRANSFERT = 'TRANSFERT',
  INVENTAIRE = 'INVENTAIRE',
  AUTRE = 'AUTRE',
}

export enum StatutEntree {
  BROUILLON = 'BROUILLON',
  VALIDEE = 'VALIDEE',
  ANNULEE = 'ANNULEE',
}

@Entity('entree_stock')
@Index('IDX_entree_user', ['user'])
@Index('IDX_entree_date', ['dateEntree'])
@Index('IDX_entree_statut', ['statut'])
export class EntreeStock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  // ⚠️ Legacy column cree_par_id existe en base et sera migrée
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cree_par_membership_id' })
  creeParMembership?: StaffMembership;

  @Column({ name: 'cree_par_membership_id', type: 'uuid', nullable: true })
  creeParMembershipId?: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: TypeEntree.ACHAT,
  })
  type!: TypeEntree;

  @Column({ type: 'date' })
  dateEntree!: Date;

  @Column({ length: 200, nullable: true })
  fournisseur?: string;

  @Column({ length: 100, nullable: true })
  numeroFacture?: string;

  @Column({ length: 100, nullable: true })
  numeroBonReception?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: StatutEntree.BROUILLON,
  })
  statut!: StatutEntree;

  @OneToMany(() => LigneEntree, (ligne) => ligne.entree, { cascade: true })
  lignes!: LigneEntree[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

