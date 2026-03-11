import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  JoinColumn,
} from 'typeorm';
import { EntreeStock } from './entree-stock.entity';
import { Medicament } from './medicament.entity';

@Entity('ligne_entree')
export class LigneEntree {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => EntreeStock, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'entree_id' })
  entree!: EntreeStock;

  @Column({ name: 'entree_id' })
  entreeId!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @Column({ type: 'int' })
  quantite!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixUnitaire?: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixTotal?: number;

  @Column({ length: 50, nullable: true })
  lot?: string;

  @Column({ type: 'date', nullable: true })
  datePeremption?: Date;

  @Column({ length: 100, nullable: true })
  emplacement?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

