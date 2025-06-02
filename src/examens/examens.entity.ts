import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Staff } from '../staff/staff.entity';

/**
 * Enumération stricte des types d'examen pour cohérence métier.
 */
export enum ExamenType {
  LABO = 'Labo',
  IMAGERIE = 'Imagerie',
  ANAPATH = 'Anatomopathologie',
  ELECTROPHYSIO = 'Électrophysiologie',
  ENDOSCOPIE = 'Endoscopie',
  BIOLOGIE_MOLECULAIRE = 'Biologie Moléculaire',
  SEROLOGIE = 'Sérologie',
  HEMATOLOGIE = 'Hématologie',
  BIOCHIMIE = 'Biochimie',
  MICROBIOLOGIE = 'Microbiologie',
  RADIOLOGIE = 'Radiologie',
  SCANNER = 'Scanner',
  IRM = 'IRM',
  ECHOGRAPHIE = 'Échographie',
  AUTRE = 'Autre',
}

@Entity()
export class Examen {
  @PrimaryGeneratedColumn()
  id!: number;

  /**
   * Association obligatoire à une consultation,
   * Indexée pour accélérer les requêtes et la jointure fréquente.
   */
  @ManyToOne(() => Consultation, (consultation) => consultation.examens, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  @Index()
  consultation!: Consultation;

  /**
   * Utilisation stricte de l'enum pour fiabiliser le type.
   */
  @Column({ type: 'enum', enum: ExamenType })
  type!: ExamenType;

  @Column({ length: 100 })
  nature!: string;

  @Column({ length: 100 })
  elementRecherche!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'text', nullable: true })
  resultats?: string;

  /**
   * Stockage du chemin ou du lien du fichier.
   * Préfère une URL complète ou une gestion sécurisée du path.
   */
  @Column({ type: 'text', nullable: true })
  fichier?: string;

  // ✅ Interprétation IA brute, bien typée
  @Column({ type: 'jsonb', nullable: true })
  interpretationIA?: {
    resume?: string;
    examensComplementaires?: {
      titre: string;
      type: ExamenType;
      description: string;
    }[];
    ordonnanceProposee?: {
      nom: string;
      dosage: string;
      frequence: string;
      duree: string;
    }[];
  };

  /**
   * Résultat validé manuellement (plain text, attention à la taille).
   */
  @Column({ type: 'text', array: true, nullable: true })
  diagnosticsConfirmes?: string[];

  @Column({ type: 'text', nullable: true })
  priseEnChargeManuelle?: string;

  /**
   * Résultats validés, formatés et relus par le médecin.
   */
  @Column({ type: 'jsonb', nullable: true })
  examensComplementairesValides?: {
    titre: string;
    type: ExamenType;
    description: string;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  ordonnanceValidee?: {
    nom: string;
    forme: string;
    dose: string;
    frequence: string;
    duree: string;
  }[];

  /**
   * Validation humaine : vrai si validé, false sinon.
   * ⚠️ Toujours prévoir la traçabilité du valideur (pour conformité RGPD/éthique).
   */
  @Column({ type: 'boolean', default: false })
  isValidated!: boolean;

  @ManyToOne(() => Staff, { nullable: true, onDelete: 'SET NULL' })
  validatedBy?: Staff;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  commentaireValidation?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
