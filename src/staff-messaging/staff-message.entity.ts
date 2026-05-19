import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffConversation } from './staff-conversation.entity';

export enum StaffMessageType {
  TEXT = 'TEXT',
  SYSTEM = 'SYSTEM',
  REFERENCE = 'REFERENCE',
  FILE = 'FILE',
  CLINICAL_REFERENCE = 'CLINICAL_REFERENCE',
}

@Entity('staff_message')
@Index('IDX_STAFF_MESSAGE_CONVERSATION_SEQUENCE', [
  'conversationId',
  'sequenceNumber',
])
@Index('IDX_STAFF_MESSAGE_SENDER_CREATED_AT', [
  'senderMembershipId',
  'createdAt',
])
@Index('IDX_STAFF_MESSAGE_REPLY_TO', ['replyToMessageId'])
@Index('UQ_STAFF_MESSAGE_SEQUENCE', ['conversationId', 'sequenceNumber'], {
  unique: true,
})
export class StaffMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId!: string;

  @ManyToOne(() => StaffConversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversation_id' })
  conversation!: StaffConversation;

  @Column({ type: 'uuid', name: 'sender_membership_id' })
  senderMembershipId!: string;

  @ManyToOne(() => StaffMembership, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'sender_membership_id' })
  senderMembership!: StaffMembership;

  @Column({ type: 'bigint', name: 'sequence_number' })
  sequenceNumber!: string;

  @Column({
    type: 'enum',
    enum: StaffMessageType,
    default: StaffMessageType.TEXT,
  })
  type!: StaffMessageType;

  @Column({ type: 'text', nullable: true, name: 'body_encrypted' })
  bodyEncrypted?: string | null;

  @Column({
    type: 'varchar',
    length: 280,
    nullable: true,
    name: 'body_preview',
  })
  bodyPreview?: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'reply_to_message_id' })
  replyToMessageId?: string | null;

  @ManyToOne(() => StaffMessage, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'reply_to_message_id' })
  replyToMessage?: StaffMessage | null;

  @Column({ type: 'jsonb', nullable: true })
  mentions?: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any> | null;

  @Column({ type: 'timestamp', nullable: true, name: 'edited_at' })
  editedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt?: Date | null;

  @Column({
    type: 'varchar',
    length: 255,
    name: 'sender_display_name_snapshot',
  })
  senderDisplayNameSnapshot!: string;

  @Column({
    type: 'varchar',
    length: 120,
    nullable: true,
    name: 'sender_role_snapshot',
  })
  senderRoleSnapshot?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
