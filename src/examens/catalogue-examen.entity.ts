import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';

@Entity('catalogue_examen')
export class CatalogueExamen {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 50, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 255 })
  nom!: string;

  @Column({ type: 'varchar', length: 50 })
  type!: string; // BIOLOGIE, IMAGERIE, MICROBIOLOGIE, etc.

  @Column({ type: 'varchar', length: 100 })
  nature!: string;

  @Column({ type: 'varchar', length: 100 })
  categorie!: string; // Hématologie, Biochimie, Radiographie, etc.

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  prix!: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  delaiEstime?: string; // "2h", "48h"

  @Column({ type: 'varchar', length: 255, nullable: true })
  prerequis?: string; // "À jeun 12h"

  @Column({ type: 'varchar', length: 255, nullable: true })
  valeurNormale?: string; // "< 40 UI/L"

  @Column({ type: 'varchar', length: 50, nullable: true })
  unite?: string; // "g/L", "UI/L"

  @Column({ type: 'boolean', default: true })
  disponible!: boolean; // true = dispo, false = indisponible

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  /** Crochet d'interopérabilité LOINC (non peuplé par défaut). */
  @Column({ type: 'varchar', length: 20, nullable: true, name: 'loincCode' })
  loincCode?: string | null;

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
