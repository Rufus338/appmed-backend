import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { Facture } from './facture.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { LigneDispensation } from '../pharmacie/ligne-dispensation.entity';

export enum TypeLigneFacture {
  CONSULTATION = 'CONSULTATION',
  EXAMEN = 'EXAMEN',
  EXAMEN_LABO = 'EXAMEN_LABO',
  EXAMEN_IMAGERIE = 'EXAMEN_IMAGERIE',
  ACTE_MEDICAL = 'ACTE_MEDICAL',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  HOSPITALISATION = 'HOSPITALISATION',
  CONSOMMABLE = 'CONSOMMABLE',
  MEDICAMENT = 'MEDICAMENT',
  MATERIEL = 'MATERIEL',
  AUTRE = 'AUTRE',
}

@Entity('ligne_facture')
@Index('IDX_ligne_facture_facture', ['facture'])
export class LigneFacture {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'facture_id' })
  facture!: Facture;

  @Column({ name: 'facture_id' })
  factureId!: number;

  // Type de ligne
  @Column({ type: 'varchar', length: 30, nullable: false })
  type!: TypeLigneFacture;

  // Description
  @Column({ type: 'text', nullable: false })
  description!: string;

  // Source (optionnel)
  @ManyToOne(() => Consultation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'consultation_id' })
  consultation?: Consultation;

  @Column({ name: 'consultation_id', nullable: true })
  consultationId?: number;

  @ManyToOne(() => Examen, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'examen_id' })
  examen?: Examen;

  @Column({ name: 'examen_id', nullable: true })
  examenId?: number;

  @ManyToOne(() => ActeChirurgical, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acteChirurgical_id' })
  acteChirurgical?: ActeChirurgical;

  @Column({ name: 'acteChirurgical_id', nullable: true })
  acteChirurgicalId?: number;

  @ManyToOne(() => Dispensation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dispensation_id' })
  dispensation?: Dispensation;

  @Column({ name: 'dispensation_id', nullable: true })
  dispensationId?: number;

  @ManyToOne(() => LigneDispensation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ligne_dispensation_id' })
  ligneDispensation?: LigneDispensation;

  @Column({ name: 'ligne_dispensation_id', nullable: true })
  ligneDispensationId?: number;

  // Quantité et prix
  @Column({ type: 'int', default: 1 })
  quantite!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  prixUnitaire!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxTVA!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montantHT!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montantTVA!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montantTTC!: number;

  /**
   * ✅ Remise ventilée sur CETTE ligne (part de la remise de la facture).
   * Le reste dû de la ligne = montantTTC − montantRemise − paiements,
   * et la ligne n'est soldée que lorsque ce reste atteint 0.
   */
  @Column({
    name: 'montant_remise',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  montantRemise!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

