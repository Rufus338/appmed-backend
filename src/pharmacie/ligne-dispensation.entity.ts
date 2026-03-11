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

@Entity('ligne_dispensation')
export class LigneDispensation {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Dispensation, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dispensation_id' })
  dispensation!: Dispensation;

  @Column({ name: 'dispensation_id' })
  dispensationId!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  // Quantités
  @Column({ type: 'int' })
  quantitePrescrite!: number;

  @Column({ type: 'int', default: 0 })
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

