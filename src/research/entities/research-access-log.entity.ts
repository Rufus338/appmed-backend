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
import { ResearchAccessAction } from '../enums/research.enums';

/**
 * 🧾 Journal d'accès à la recherche (complémentaire à `audit_logs`).
 *
 * `chainHash`/`previousHash` permettent une vérification d'intégrité :
 * toute suppression ou modification d'une ligne casse la chaîne.
 */
@Entity('research_access_log')
@Index('IDX_RESEARCH_ACCESS_TENANT_CREATED', ['tenantId', 'createdAt'])
@Index('IDX_RESEARCH_ACCESS_STUDY_CREATED', ['studyId', 'createdAt'])
export class ResearchAccessLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant?: User;

  @Column({ type: 'int', name: 'tenantId' })
  tenantId!: number;

  @Column({ type: 'uuid', nullable: true, name: 'studyId' })
  studyId?: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'membershipId' })
  membershipId?: string | null;

  @Column({
    type: 'enum',
    enum: ResearchAccessAction,
    enumName: 'research_access_action_enum',
  })
  action!: ResearchAccessAction;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true, name: 'previousHash' })
  previousHash?: string | null;

  @Column({ type: 'varchar', length: 64, name: 'chainHash' })
  chainHash!: string;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;
}
