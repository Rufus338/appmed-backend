import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  JoinColumn,
  Check,
} from 'typeorm';
import { User } from '../user/user.entity';

export enum TypeTarif {
  CONSULTATION = 'CONSULTATION',
  ACTE_MEDICAL = 'ACTE_MEDICAL',
  EXAMEN_LABO = 'EXAMEN_LABO',
  EXAMEN_IMAGERIE = 'EXAMEN_IMAGERIE',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  HOSPITALISATION = 'HOSPITALISATION',
  CONSOMMABLE = 'CONSOMMABLE',
  MEDICAMENT = 'MEDICAMENT',
  AUTRE = 'AUTRE',
}

@Entity('tarif')
@Unique('UQ_tarif_user_type_code', ['user', 'type', 'code'])
@Index('IDX_tarif_user_type', ['user', 'type'])
@Check('CHK_tarif_prix', '"prixHT" > 0')
export class Tarif {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'varchar', length: 30, nullable: false })
  type!: TypeTarif;

  @Column({ length: 50, nullable: false })
  code!: string;

  @Column({ length: 200, nullable: false })
  libelle!: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  prixHT!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxTVA!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  prixTTC!: number;

  @Column({ type: 'date', nullable: true })
  dateDebut?: Date;

  @Column({ type: 'date', nullable: true })
  dateFin?: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

