import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { SalesTransaction } from './sales-transaction.entity';

export enum SalesItemType {
  MEDICAMENT = 'MEDICAMENT',
  EXAMEN = 'EXAMEN',
  ACTE = 'ACTE',
  CHAMBRE = 'CHAMBRE',
  CONSULTATION = 'CONSULTATION',
  AUTRE = 'AUTRE',
}

/**
 * 🧾 SalesTransactionLine — détail d'une ligne de vente.
 * Les prix sont figés (snapshot) : modifier un catalogue ne réécrit pas l'historique.
 */
@Entity('sales_transaction_line')
@Index('IDX_SALES_LINE_TRANSACTION', ['transactionId'])
@Index('IDX_SALES_LINE_ITEM', ['itemType', 'itemId'])
export class SalesTransactionLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'transaction_id' })
  transactionId!: string;

  @ManyToOne(() => SalesTransaction, (t) => t.lines, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'transaction_id' })
  transaction!: SalesTransaction;

  @Column({ type: 'varchar', length: 20 })
  itemType!: SalesItemType;

  @Column({ type: 'integer', nullable: true, name: 'item_id' })
  itemId?: number;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'item_code' })
  itemCode?: string;

  @Column({ type: 'varchar', length: 255 })
  itemLabel!: string;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 3,
    default: 1,
  })
  quantity!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    name: 'unit_price',
  })
  unitPrice!: number;

  /** Coût unitaire — masqué hors finance. */
  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
    name: 'unit_cost',
  })
  unitCost?: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
    name: 'tva_rate',
  })
  tvaRate?: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    name: 'total_amount',
  })
  totalAmount!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

