import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';

/**
 * Depot — Gestion multi-dépôts hospitaliers.
 *
 * Un hôpital peut avoir plusieurs lieux de stockage :
 * - Pharmacie centrale
 * - Dépôt des urgences
 * - Dépôt de pédiatrie
 * - etc.
 *
 * Chaque dépôt a son propre stock (via LotMedicament).
 */
@Entity('depot')
@Index('IDX_depot_user', ['user'])
export class Depot {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 100, name: 'nom' })
  nom!: string;

  @Column({ length: 50, name: 'code' })
  code!: string;

  @Column({ length: 200, nullable: true, name: 'emplacement' })
  emplacement?: string;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive!: boolean;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
