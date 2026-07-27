import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from 'typeorm';
import { Dispensation } from './dispensation.entity';
import { Medicament } from './medicament.entity';
import { LotMedicament } from './lot-medicament.entity';

@Entity('ligne_dispensation')
export class LigneDispensation {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Dispensation, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dispensation_id' })
  dispensation!: Dispensation;

  @Column({ name: 'dispensation_id' })
  dispensationId!: number;

  @ManyToOne(() => Medicament, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'medicament_id' })
  medicament?: Medicament;

  @Column({ name: 'medicament_id', nullable: true })
  medicamentId?: number;

  // Phase 1 — Lot utilisé pour cette dispensation (FEFO)
  @ManyToOne(() => LotMedicament, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lot_medicament_id' })
  lotMedicament?: LotMedicament;

  @Column({ name: 'lot_medicament_id', nullable: true })
  lotMedicamentId?: number;

  // Quantités
  @Column({ type: 'int' })
  quantitePrescrite!: number;

  @Column({ type: 'int', default: 0, name: 'quantiteDispensee' })
  quantiteDispensée!: number;

  @Column({ type: 'int', default: 0 })
  quantiteEnAttente!: number;

  // Informations de prescription
  @Column({ type: 'text', nullable: true })
  posologie?: string;

  @Column({ type: 'text', nullable: true })
  duree?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixUnitaire?: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixTotal?: number;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

