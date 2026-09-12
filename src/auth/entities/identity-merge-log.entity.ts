import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * 🔀 IdentityMergeLog - Traçabilité des fusions manuelles d'identités (point 3)
 *
 * Cas d'usage: un même praticien s'est vu créer deux `Identity` distinctes
 * (changement de numéro, faute de frappe, doublon inter-hôpitaux). La fusion
 * n'est JAMAIS automatique : un super-admin la déclenche explicitement via
 * `IdentityMergeService.mergeIdentities()`.
 *
 * Règles de fusion appliquées par le service (documentées ici pour audit) :
 * - Tous les `StaffMembership` de la source migrent vers la cible.
 *   En cas de conflit (même structureId actif des deux côtés), le membership
 *   source est TERMINATED avec reason=IDENTITY_MERGED et la cible conservée.
 * - Tous les `ProfessionalCredential` sont réaffectés à la cible.
 * - L'`AuthAccount` cible est conservé ; celui de la source est supprimé
 *   (ou son email/téléphone détaché s'il est réclamé ailleurs).
 * - La source est soft-deleted (`identity.deleted_at`) et son `public_id`
 *   reste réservé pour éviter toute réutilisation.
 */
export enum IdentityMergeAuthStrategy {
  KEEP_TARGET = 'KEEP_TARGET',
  KEEP_SOURCE = 'KEEP_SOURCE',
  KEEP_NEWEST = 'KEEP_NEWEST',
}

@Entity('identity_merge_log')
@Index('IDX_MERGE_LOG_SOURCE', ['sourceIdentityId'])
@Index('IDX_MERGE_LOG_TARGET', ['targetIdentityId'])
export class IdentityMergeLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'source_identity_id' })
  sourceIdentityId!: string;

  @Column({ type: 'uuid', name: 'target_identity_id' })
  targetIdentityId!: string;

  @Column({ type: 'uuid', nullable: true, name: 'merged_by' })
  mergedBy?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'integer', default: 0, name: 'memberships_moved' })
  membershipsMoved!: number;

  @Column({ type: 'integer', default: 0, name: 'credentials_moved' })
  credentialsMoved!: number;

  @Column({
    type: 'varchar',
    length: 50,
    default: IdentityMergeAuthStrategy.KEEP_TARGET,
    name: 'auth_strategy',
  })
  authStrategy!: IdentityMergeAuthStrategy;

  /**
   * Identifiants (email/téléphone, source AuthAccount ou Identity) transférés
   * vers la cible. Ex: [{ type: 'EMAIL', value: 'a@b.c', from: 'AUTH_SOURCE' }]
   */
  @Column({ type: 'jsonb', nullable: true, name: 'identifiers_transferred' })
  identifiersTransferred?: IdentifierMergeEntry[];

  /**
   * Identifiants non conservés (la cible possédait déjà un identifiant du même
   * type). Jamais perdus silencieusement: tracés ici pour résolution manuelle.
   */
  @Column({ type: 'jsonb', nullable: true, name: 'identifiers_dropped' })
  identifiersDropped?: IdentifierMergeEntry[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

export interface IdentifierMergeEntry {
  type: 'EMAIL' | 'PHONE';
  value: string;
  from: 'IDENTITY_SOURCE' | 'AUTH_SOURCE';
}
