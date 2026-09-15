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
import { TreatmentProtocol } from './treatment-protocol.entity';
import { Medicament } from '../../pharmacie/medicament.entity';

/**
 * 💊 Ligne d'un protocole thérapeutique.
 *
 * Référence le catalogue pharmacie existant (`Medicament`) SANS le dupliquer.
 * `nomMedicamentSnapshot` conserve le libellé même si le médicament est retiré.
 */
@Entity('treatment_protocol_item')
@Index('IDX_treatment_protocol_item_protocol', ['protocolId'])
@Index('IDX_treatment_protocol_item_medicament', ['medicamentId'])
export class ProtocolItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => TreatmentProtocol, (protocol) => protocol.items, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'protocolId' })
  protocol!: TreatmentProtocol;

  @Column({ name: 'protocolId' })
  protocolId!: number;

  /** Référence au catalogue pharmacie (nullable : ligne hors catalogue tolérée). */
  @ManyToOne(() => Medicament, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'medicamentId' })
  medicament?: Medicament | null;

  @Column({ name: 'medicamentId', nullable: true })
  medicamentId?: number | null;

  /** Libellé conservé au moment de la configuration du protocole. */
  @Column({ type: 'varchar', length: 200, name: 'nom_medicament_snapshot' })
  nomMedicamentSnapshot!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  forme?: string | null;

  @Column({ type: 'int', default: 0 })
  ordre!: number;

  /** Dose numérique ou textuelle (ex: 500, "1 comprimé"). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  dose?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'dose_unite' })
  doseUnite?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'voie_administration' })
  voieAdministration?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  frequence?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  duree?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'duree_unite' })
  dureeUnite?: string | null;

  @Column({ type: 'int', nullable: true })
  quantite?: number | null;

  @Column({ type: 'text', nullable: true })
  instructions?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
