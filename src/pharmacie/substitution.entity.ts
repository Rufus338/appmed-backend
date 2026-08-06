import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { Medicament } from './medicament.entity';
import { User } from '../user/user.entity';

export enum TypeSubstitution {
  GENERIQUE = 'GENERIQUE',
  EQUIVALENT = 'EQUIVALENT',
  ALTERNATIF = 'ALTERNATIF',
}

/**
 * SubstitutionMedicament — Règles d'équivalence thérapeutique.
 *
 * Permet au pharmacien de proposer un générique ou un équivalent
 * en cas de rupture de stock du médicament prescrit.
 */
@Entity('substitution_medicament')
@Index('IDX_sub_source', ['medicamentSource'])
@Index('IDX_sub_user', ['user'])
export class SubstitutionMedicament {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicament_source_id' })
  medicamentSource!: Medicament;

  @Column({ name: 'medicament_source_id' })
  medicamentSourceId!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicament_cible_id' })
  medicamentCible!: Medicament;

  @Column({ name: 'medicament_cible_id' })
  medicamentCibleId!: number;

  @Column({ type: 'varchar', length: 30, default: TypeSubstitution.GENERIQUE, name: 'type' })
  type!: TypeSubstitution;

  @Column({ type: 'int', default: 1, name: 'priorite' })
  priorite!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
