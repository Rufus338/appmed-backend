import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { StaffConversationParticipant } from './staff-conversation-participant.entity';
import { StaffMessage } from './staff-message.entity';

export enum StaffConversationType {
  DIRECT = 'DIRECT',
  GROUP = 'GROUP',
  DEPARTMENT = 'DEPARTMENT',
  CASE_ROOM = 'CASE_ROOM',
}

@Entity('staff_conversation')
@Index('IDX_STAFF_CONVERSATION_STRUCTURE_TYPE', ['structureId', 'type'])
@Index('IDX_STAFF_CONVERSATION_LAST_MESSAGE_AT', ['lastMessageAt'])
@Index('IDX_STAFF_CONVERSATION_DEPARTMENT', ['structureId', 'departmentId'])
export class StaffConversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'structure_id' })
  structureId!: string;

  @Column({
    type: 'enum',
    enum: StaffConversationType,
  })
  type!: StaffConversationType;

  @Column({ type: 'varchar', length: 180, nullable: true })
  title?: string | null;

  @Column({ type: 'integer', nullable: true, name: 'department_id' })
  departmentId?: number | null;

  @Column({ type: 'integer', nullable: true, name: 'patient_id' })
  patientId?: number | null;

  @Column({ type: 'uuid', name: 'created_by_membership_id' })
  createdByMembershipId!: string;

  @Column({ type: 'timestamp', nullable: true, name: 'last_message_at' })
  lastMessageAt?: Date | null;

  @Column({
    type: 'varchar',
    length: 280,
    nullable: true,
    name: 'last_message_preview',
  })
  lastMessagePreview?: string | null;

  @Column({ type: 'bigint', default: () => '0', name: 'last_message_sequence' })
  lastMessageSequence!: string;

  @Column({ type: 'boolean', default: false, name: 'is_archived' })
  isArchived!: boolean;

  @Column({ type: 'timestamp', nullable: true, name: 'archived_at' })
  archivedAt?: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any> | null;

  @OneToMany(
    () => StaffConversationParticipant,
    (participant) => participant.conversation,
  )
  participants!: StaffConversationParticipant[];

  @OneToMany(() => StaffMessage, (message) => message.conversation)
  messages!: StaffMessage[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
