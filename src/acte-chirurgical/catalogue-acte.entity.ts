import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../user/user.entity';

/**
 * Catégorie d'un acte du catalogue (famille médicale).
 */
export enum CategorieActe {
  CHIRURGIE = 'CHIRURGIE',
  OBSTETRIQUE = 'OBSTETRIQUE',
  GYNECOLOGIE = 'GYNECOLOGIE',
  NEONATOLOGIE = 'NEONATOLOGIE',
  MECANIQUE = 'MECANIQUE',
  AUTRE = 'AUTRE',
}

/**
 * Catalogue des actes médico-chirurgicaux (Bloc & Interventions).
 * Modèle calqué sur `catalogue_examen` : actes de base pré-chargés,
 * prix par défaut modifiables par structure.
 */
@Entity('catalogue_acte')
@Index('IDX_catalogue_acte_categorie', ['categorie'])
@Index('IDX_catalogue_acte_type', ['type'])
export class CatalogueActe {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Code unique de l'acte (ex: APPENDICECTOMIE, CESARIENNE, AVB) */
  @Column({ type: 'varchar', length: 100, unique: true })
  code!: string;

  /** Nom lisible de l'acte (ex: "Appendicectomie") */
  @Column({ type: 'varchar', length: 255 })
  nom!: string;

  /** Famille médicale : CHIRURGIE, OBSTETRIQUE, GYNECOLOGIE, NEONATOLOGIE, MECANIQUE, AUTRE */
  @Column({ type: 'varchar', length: 50, default: CategorieActe.CHIRURGIE })
  categorie!: CategorieActe;

  /** Type technique (ex: ACTE_CHIRURGICAL, ACCOUCHEMENT, NEONATAL...) */
  @Column({ type: 'varchar', length: 50, default: 'ACTE_CHIRURGICAL' })
  type!: string;

  /** Prix par défaut de l'acte (FC) */
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  prix!: number;

  /** Durée estimée de l'intervention (minutes) */
  @Column({ type: 'int', nullable: true, name: 'dureeestimee' })
  dureeEstimee?: number;

  /** Préparation requise (bilan pré-op, jeûne...) */
  @Column({ type: 'text', nullable: true })
  preparation?: string;

  /** Type d'anesthésie usuel (optionnel) */
  @Column({ type: 'varchar', length: 100, nullable: true, name: 'typeanesthesie' })
  typeAnesthesie?: string;

  /** Notes / spécificités de l'acte */
  @Column({ type: 'text', nullable: true })
  notes?: string;

  /** Indique si l'acte nécessite une salle de bloc */
  @Column({ type: 'boolean', default: true, name: 'blocoperatoire' })
  blocOperatoire!: boolean;

  @Column({ type: 'boolean', default: true })
  disponible!: boolean;

  @Column({ type: 'boolean', default: true, name: 'isactive' })
  isActive!: boolean;

  /** Structure propriétaire : NULL = catalogue global (partagé) */
  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
