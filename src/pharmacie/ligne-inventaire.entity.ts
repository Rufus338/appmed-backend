import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  JoinColumn,
} from 'typeorm';
import { Inventaire } from './inventaire.entity';
import { Medicament } from './medicament.entity';

@Entity('ligne_inventaire')
export class LigneInventaire {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Inventaire, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inventaire_id' })
  inventaire!: Inventaire;

  @Column({ name: 'inventaire_id' })
  inventaireId!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @Column({ type: 'int' })
  quantiteTheorique!: number;

  @Column({ type: 'int' })
  quantiteReelle!: number;

  @Column({ type: 'int' })
  ecart!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

