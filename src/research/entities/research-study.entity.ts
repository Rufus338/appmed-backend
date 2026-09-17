import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../user/user.entity';
import { ResearchStudyStatus } from '../enums/research.enums';

/**
 * 🔬 Étude de recherche déclarée, propre à UN hôpital.
 *
 * Invariants :
 * - `tenantId` immuable (aucune étude inter-hôpitaux au MVP) ;
 * - `containsDirectIdentifiers` doit rester `false` (jamais de nom, téléphone…) ;
 * - la `spec` est figée au moment du run (traçabilité scientifique).
 */
@Entity('research_study')
@Index('IDX_RESEARCH_STUDY_TENANT_STATUS', ['tenantId', 'status'])
@Index('IDX_RESEARCH_STUDY_TENANT_CREATED', ['tenantId', 'createdAt'])
export class ResearchStudy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant?: User;

  @Column({ type: 'int', name: 'tenantId', update: false })
  tenantId!: number;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text' })
  objective!: string;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
    name: 'protocolReference',
  })
  protocolReference?: string | null;

  /** Spec d'analyse gelée (AnalyticsQuerySpec étendu + critères). */
  @Column({ type: 'jsonb' })
  spec!: Record<string, unknown>;

  @Column({
    type: 'enum',
    enum: ResearchStudyStatus,
    enumName: 'research_study_status_enum',
    default: ResearchStudyStatus.DRAFT,
  })
  status!: ResearchStudyStatus;

  /** Garde-fou : doit toujours être `false` (invariant fort). */
  @Column({
    type: 'boolean',
    default: false,
    name: 'containsDirectIdentifiers',
  })
  containsDirectIdentifiers!: boolean;

  @Column({ type: 'uuid', name: 'createdByMembershipId' })
  createdByMembershipId!: string;

  @Column({ type: 'timestamp', nullable: true, name: 'submittedAt' })
  submittedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'approvedAt' })
  approvedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'approvedByMembershipId' })
  approvedByMembershipId?: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'rejectedAt' })
  rejectedAt?: Date | null;

  @Column({ type: 'text', nullable: true, name: 'rejectionReason' })
  rejectionReason?: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'activatedAt' })
  activatedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'closedAt' })
  closedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'revokedAt' })
  revokedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'expiresAt' })
  expiresAt?: Date | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deletedAt' })
  deletedAt?: Date | null;
}
