import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { CatalogueDomain } from '../../staff/entities/membership-capability.entity';

export enum PriceField {
  PRIX_VENTE = 'PRIX_VENTE',
  PRIX_ACHAT = 'PRIX_ACHAT',
  TARIF = 'TARIF',
  TVA = 'TVA',
}

/**
 * 💰 PriceChangeLog — historique append-only des modifications de prix/tarifs.
 *
 * « Qui a modifié quel prix, quand, de combien, pourquoi, au nom de quoi. »
 * Ne jamais mettre à jour ni supprimer une ligne.
 */
@Entity('price_change_log')
@Index('IDX_PRICE_LOG_ITEM', [
  'structureId',
  'domain',
  'itemType',
  'itemId',
  'createdAt',
])
@Index('IDX_PRICE_LOG_ACTOR', ['changedByIdentityId', 'createdAt'])
export class PriceChangeLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'structure_id' })
  structureId!: string;

  @Column({ type: 'varchar', length: 30 })
  domain!: CatalogueDomain;

  @Column({ type: 'varchar', length: 50, name: 'item_type' })
  itemType!: string;

  @Column({ type: 'integer', name: 'item_id' })
  itemId!: number;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'item_code' })
  itemCode?: string;

  @Column({ type: 'varchar', length: 20 })
  field!: PriceField;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
    name: 'old_value',
  })
  oldValue?: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
    name: 'new_value',
  })
  newValue?: number;

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency?: string;

  @Column({ type: 'uuid', name: 'changed_by_identity_id' })
  changedByIdentityId!: string;

  @Column({ type: 'uuid', nullable: true, name: 'changed_by_membership_id' })
  changedByMembershipId?: string;

  /** Capacité utilisée pour autoriser l'écriture (traçabilité ABAC). */
  @Column({ type: 'varchar', length: 64, nullable: true, name: 'capability_used' })
  capabilityUsed?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'timestamp', name: 'effective_from' })
  effectiveFrom!: Date;

  @Column({ type: 'uuid', nullable: true, name: 'approved_by' })
  approvedBy?: string;

  @Column({ type: 'inet', nullable: true, name: 'ip_address' })
  ipAddress?: string;

  @Column({ type: 'varchar', length: 36, nullable: true, name: 'correlation_id' })
  correlationId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

