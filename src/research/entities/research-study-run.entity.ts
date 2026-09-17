import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../user/user.entity';
import { ResearchStudy } from './research-study.entity';
import { ResearchRunStatus } from '../enums/research.enums';

/**
 * ▶️ Exécution d'une étude : spec figée + résultats agrégés.
 * Aucune donnée patient nominative n'est jamais stockée ici.
 */
@Entity('research_study_run')
@Index('IDX_RESEARCH_RUN_TENANT_STUDY', ['tenantId', 'studyId'])
@Index('IDX_RESEARCH_RUN_STUDY_CREATED', ['studyId', 'createdAt'])
export class ResearchStudyRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ResearchStudy, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studyId' })
  study?: ResearchStudy;

  @Column({ type: 'uuid', name: 'studyId' })
  studyId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant?: User;

  @Column({ type: 'int', name: 'tenantId', update: false })
  tenantId!: number;

  @Column({
    type: 'enum',
    enum: ResearchRunStatus,
    enumName: 'research_run_status_enum',
    default: ResearchRunStatus.PENDING,
  })
  status!: ResearchRunStatus;

  /** Hash tenant-scopé de la spec exécutée (reproductibilité). */
  @Column({ type: 'varchar', length: 64, name: 'specHash' })
  specHash!: string;

  @Column({ type: 'int', default: 0, name: 'cohortSize' })
  cohortSize!: number;

  @Column({ type: 'int', default: 0, name: 'includedCount' })
  includedCount!: number;

  @Column({ type: 'int', default: 0, name: 'excludedCount' })
  excludedCount!: number;

  @Column({ type: 'jsonb', nullable: true })
  result?: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  error?: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'startedAt' })
  startedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'completedAt' })
  completedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'executedByMembershipId' })
  executedByMembershipId?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;
}
