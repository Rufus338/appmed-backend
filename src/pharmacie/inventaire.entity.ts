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
import { LigneInventaire } from './ligne-inventaire.entity';

export enum TypeInventaire {
  COMPLET = 'COMPLET',
  PARTIEL = 'PARTIEL',
  CYCLIQUE = 'CYCLIQUE',
}

export enum StatutInventaire {
  EN_COURS = 'EN_COURS',
  TERMINE = 'TERMINE',
  VALIDE = 'VALIDE',
  ANNULE = 'ANNULE',
}

@Entity('inventaire')
@Index('IDX_inventaire_user', ['user'])
@Index('IDX_inventaire_date', ['dateInventaire'])
export class Inventaire {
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

  @Column({ type: 'date' })
  dateInventaire!: Date;

  @Column({
    type: 'varchar',
    length: 20,
    default: TypeInventaire.COMPLET,
  })
  type!: TypeInventaire;

  @Column({
    type: 'varchar',
    length: 20,
    default: StatutInventaire.EN_COURS,
  })
  statut!: StatutInventaire;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @OneToMany(() => LigneInventaire, (ligne) => ligne.inventaire, {
    cascade: true,
  })
  lignes!: LigneInventaire[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

