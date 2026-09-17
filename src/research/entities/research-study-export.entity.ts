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
import {
  ResearchExportFormat,
  ResearchExportLevel,
  ResearchExportStatus,
} from '../enums/research.enums';

/**
 * 📤 Export d'étude : agrégé (k-anonymat) ou pseudonymisé, jamais brut.
 * Le contenu est borné par un TTL et tracé dans `research_access_log`.
 */
@Entity('research_study_export')
@Index('IDX_RESEARCH_EXPORT_TENANT_STUDY', ['tenantId', 'studyId'])
@Index('IDX_RESEARCH_EXPORT_STUDY_CREATED', ['studyId', 'createdAt'])
export class ResearchStudyExport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ResearchStudy, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studyId' })
  study?: ResearchStudy;

  @Column({ type: 'uuid', name: 'studyId' })
  studyId!: string;

  @Column({ type: 'uuid', nullable: true, name: 'runId' })
  runId?: string | null;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant?: User;

  @Column({ type: 'int', name: 'tenantId', update: false })
  tenantId!: number;

  @Column({
    type: 'enum',
    enum: ResearchExportLevel,
    enumName: 'research_export_level_enum',
    default: ResearchExportLevel.AGGREGATED_ONLY,
  })
  level!: ResearchExportLevel;

  @Column({
    type: 'enum',
    enum: ResearchExportFormat,
    enumName: 'research_export_format_enum',
    default: ResearchExportFormat.CSV,
  })
  format!: ResearchExportFormat;

  @Column({
    type: 'enum',
    enum: ResearchExportStatus,
    enumName: 'research_export_status_enum',
    default: ResearchExportStatus.PENDING,
  })
  status!: ResearchExportStatus;

  @Column({ type: 'int', default: 0, name: 'rowCount' })
  rowCount!: number;

  /** SHA-256 du contenu (intégrité, sans stocker le contenu si volumineux). */
  @Column({ type: 'varchar', length: 64, nullable: true, name: 'contentHash' })
  contentHash?: string | null;

  @Column({ type: 'text', nullable: true })
  content?: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
    name: 'pseudonymizationSaltVersion',
  })
  pseudonymizationSaltVersion?: string | null;

  @Column({ type: 'uuid', name: 'exportedByMembershipId' })
  exportedByMembershipId!: string;

  @Column({ type: 'timestamp', nullable: true, name: 'expiresAt' })
  expiresAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  error?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;
}
