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

export enum MedicamentType {
  MEDICAMENT = 'MEDICAMENT',
  CONSOMMABLE = 'CONSOMMABLE',
  MATERIEL = 'MATERIEL',
}

export enum CategorieMedicament {
  ANTIBIOTIQUE = 'ANTIBIOTIQUE',
  ANALGESIQUE = 'ANALGESIQUE',
  ANTIPYRETIQUE = 'ANTIPYRETIQUE',
  ANTIINFLAMMATOIRE = 'ANTIINFLAMMATOIRE',
  ANTIVIRAL = 'ANTIVIRAL',
  ANTIFONGIQUE = 'ANTIFONGIQUE',
  VITAMINE = 'VITAMINE',
  AUTRE = 'AUTRE',
}

export enum VoieAdministration {
  ORALE = 'ORALE',
  INJECTABLE = 'INJECTABLE',
  TOPIQUE = 'TOPIQUE',
  RECTALE = 'RECTALE',
  NASALE = 'NASALE',
  OCULAIRE = 'OCULAIRE',
  AURICULAIRE = 'AURICULAIRE',
  INHALATION = 'INHALATION',
}

@Entity('medicament')
@Index('IDX_medicament_user', ['user'])
@Index('IDX_medicament_nom', ['nom'])
@Index('IDX_medicament_dci', ['dci'])
export class Medicament {
  @PrimaryGeneratedColumn()
  id!: number;

  // Identification
  @Column({ length: 200, nullable: false })
  nom!: string;

  @Column({ length: 200, nullable: false })
  dci!: string;

  @Column({ length: 50, nullable: false })
  forme!: string;

  @Column({ length: 100, nullable: true })
  dosage?: string;

  @Column({ length: 50, nullable: true })
  unite?: string;

  // Classification
  @Column({
    type: 'varchar',
    length: 20,
    default: MedicamentType.MEDICAMENT,
  })
  type!: MedicamentType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  categorie?: CategorieMedicament;

  @Column({ type: 'varchar', length: 50, nullable: true })
  voieAdministration?: VoieAdministration;

  // Réglementation
  @Column({ type: 'boolean', default: false })
  prescriptionObligatoire!: boolean;

  @Column({ type: 'boolean', default: false, name: 'stupfiant' })
  stupéfiant!: boolean;

  @Column({ type: 'boolean', default: false })
  psychotrope!: boolean;

  @Column({ length: 50, nullable: true })
  numeroAutorisation?: string;

  // Informations commerciales
  @Column({ length: 200, nullable: true })
  laboratoire?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixAchat?: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixVente?: number;

  // ✅ Devise des prix (FC, USD, EUR, FCFA)
  @Column({ type: 'varchar', length: 10, default: 'FC' })
  currency!: string;

  @Column({ length: 50, nullable: true })
  codeBarre?: string;

  // Gestion
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Relations (seront définies dans les autres entités)
  // @OneToMany(() => Stock, (stock) => stock.medicament)
  // stocks!: Stock[];
}

