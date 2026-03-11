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
import { LigneSortie } from './ligne-sortie.entity';
import { Dispensation } from './dispensation.entity';

export enum TypeSortie {
  DISPENSATION = 'DISPENSATION',
  USAGE_INTERNE = 'USAGE_INTERNE',
  PERDU = 'PERDU',
  EXPIRE = 'EXPIRE',
  TRANSFERT = 'TRANSFERT',
  AUTRE = 'AUTRE',
}

export enum StatutSortie {
  BROUILLON = 'BROUILLON',
  VALIDEE = 'VALIDEE',
  ANNULEE = 'ANNULEE',
}

@Entity('sortie_stock')
@Index('IDX_sortie_user', ['user'])
@Index('IDX_sortie_date', ['dateSortie'])
@Index('IDX_sortie_type', ['type'])
export class SortieStock {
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

  @Column({ type: 'varchar', length: 20, nullable: false })
  type!: TypeSortie;

  @Column({ type: 'date' })
  dateSortie!: Date;

  @Column({ type: 'text', nullable: true })
  motif?: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: StatutSortie.BROUILLON,
  })
  statut!: StatutSortie;

  @ManyToOne(() => Dispensation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dispensation_id' })
  dispensation?: Dispensation;

  @Column({ name: 'dispensation_id', nullable: true })
  dispensationId?: number;

  @OneToMany(() => LigneSortie, (ligne) => ligne.sortie, { cascade: true })
  lignes!: LigneSortie[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

