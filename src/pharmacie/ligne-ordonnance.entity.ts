import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Medicament } from './medicament.entity';

export enum StatutLigneOrdonnance {
  EN_ATTENTE = 'EN_ATTENTE',
  VALIDEE = 'VALIDEE',
  REFUSEE = 'REFUSEE',
  PARTIELLEMENT_DELIVREE = 'PARTIELLEMENT_DELIVREE',
  COMPLETEMENT_DELIVREE = 'COMPLETEMENT_DELIVREE',
}

/**
 * LigneOrdonnance — Prescription structurée par ligne.
 *
 * Remplace le JSON libre `Ordonnance.medicaments[]`.
 * Chaque ligne = un médicament prescrit avec dosage, fréquence, durée.
 *
 * Permet le suivi précis : quantité prescrite vs délivrée.
 */
@Entity('ligne_ordonnance')
@Index('IDX_ligne_ordo_ordonnance', ['ordonnance'])
@Index('IDX_ligne_ordo_medicament', ['medicament'])
export class LigneOrdonnance {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Ordonnance, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ordonnance_id' })
  ordonnance!: Ordonnance;

  @Column({ name: 'ordonnance_id' })
  ordonnanceId!: number;

  @ManyToOne(() => Medicament, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'medicament_id' })
  medicament?: Medicament;

  @Column({ name: 'medicament_id', nullable: true })
  medicamentId?: number;

  @Column({ length: 200, nullable: true, name: 'nom_medicament' })
  nomMedicament?: string;

  @Column({ length: 100, nullable: true, name: 'dosage' })
  dosage?: string;

  @Column({ length: 100, nullable: true, name: 'frequence' })
  frequence?: string;

  @Column({ length: 100, nullable: true, name: 'duree' })
  duree?: string;

  @Column({ length: 50, nullable: true, name: 'voie_administration' })
  voieAdministration?: string;

  @Column({ type: 'int', name: 'quantite_prescrite' })
  quantitePrescrite!: number;

  @Column({ type: 'int', default: 0, name: 'quantite_delivree' })
  quantiteDelivree!: number;

  @Column({ type: 'varchar', length: 30, default: StatutLigneOrdonnance.EN_ATTENTE, name: 'statut' })
  statut!: StatutLigneOrdonnance;

  @Column({ type: 'text', nullable: true, name: 'commentaire_validation' })
  commentaireValidation?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  // --- Méthodes métier ---

  getQuantiteRestante(): number {
    return Math.max(0, this.quantitePrescrite - this.quantiteDelivree);
  }

  estTotalementDelivree(): boolean {
    return this.quantiteDelivree >= this.quantitePrescrite;
  }
}
