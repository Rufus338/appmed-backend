import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  JoinColumn,
} from 'typeorm';
import { SortieStock } from './sortie-stock.entity';
import { Medicament } from './medicament.entity';

@Entity('ligne_sortie')
export class LigneSortie {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => SortieStock, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sortie_id' })
  sortie!: SortieStock;

  @Column({ name: 'sortie_id' })
  sortieId!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @Column({ type: 'int' })
  quantite!: number;

  @Column({ type: 'text', nullable: true })
  motif?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

