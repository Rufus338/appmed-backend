import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

/**
 * 🖥️ ItSetting — réglages techniques PROPRES À LA STRUCTURE (hôpital).
 *
 * Utilisé pour :
 * - `maintenance_mode` (SYSTEM_CONFIG)
 * - `feature.<nom>` (FEATURE_FLAG_MANAGE)
 *
 * Scopé `structure_id` : l'informatique de l'hôpital ne modifie que sa structure.
 */
@Entity('it_setting')
@Unique('UQ_IT_SETTING_STRUCTURE_KEY', ['structureId', 'key'])
@Index('IDX_IT_SETTING_STRUCTURE', ['structureId'])
export class ItSetting {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'structure_id' })
  structureId!: string;

  @Column({ type: 'varchar', length: 100 })
  key!: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  value!: Record<string, any>;

  @Column({ type: 'uuid', nullable: true, name: 'updated_by' })
  updatedBy?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
