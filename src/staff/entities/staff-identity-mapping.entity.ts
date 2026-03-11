import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * 🔗 StaffIdentityMapping
 *
 * Table technique de mapping entre l'ancien système (Staff/User)
 * et le nouveau modèle Identity + StaffMembership.
 *
 * ➤ Objectifs:
 * - Permettre une migration progressive et idempotente
 * - Garantir qu'un Staff legacy correspond à un seul couple
 *   (Identity, StaffMembership)
 * - Ne contient AUCUNE donnée métier sensible
 */
@Entity('staff_identity_mapping')
@Index('IDX_MAPPING_LEGACY_STAFF', ['legacyStaffId'], { unique: true })
@Index('IDX_MAPPING_IDENTITY', ['identityId'])
@Index('IDX_MAPPING_MEMBERSHIP', ['membershipId'])
export class StaffIdentityMapping {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // 🔁 Legacy
  @Column({ type: 'int', name: 'legacy_staff_id' })
  legacyStaffId!: number;

  @Column({ type: 'int', name: 'legacy_user_id' })
  legacyUserId!: number;

  // 🆕 Nouveau modèle
  @Column({ type: 'uuid', name: 'identity_id' })
  identityId!: string;

  @Column({ type: 'uuid', name: 'membership_id' })
  membershipId!: string;

  @Column({
    type: 'boolean',
    default: false,
    name: 'fully_migrated',
  })
  fullyMigrated!: boolean;

  @CreateDateColumn({ name: 'mapped_at' })
  mappedAt!: Date;
}

