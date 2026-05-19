import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffConversation } from './staff-conversation.entity';

export enum StaffConversationParticipantRole {
  OWNER = 'OWNER',
  MODERATOR = 'MODERATOR',
  MEMBER = 'MEMBER',
}

export enum StaffConversationNotificationLevel {
  ALL = 'ALL',
  MENTIONS_ONLY = 'MENTIONS_ONLY',
  NONE = 'NONE',
}

@Entity('staff_conversation_participant')
@Index(
  'UQ_STAFF_CONVERSATION_PARTICIPANT',
  ['conversationId', 'membershipId'],
  {
    unique: true,
  },
)
@Index('IDX_STAFF_CONVERSATION_PARTICIPANT_MEMBERSHIP', [
  'membershipId',
  'leftAt',
])
@Index('IDX_STAFF_CONVERSATION_PARTICIPANT_CONVERSATION', [
  'conversationId',
  'leftAt',
])
export class StaffConversationParticipant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'conversation_id' })
  conversationId!: string;

  @ManyToOne(
    () => StaffConversation,
    (conversation) => conversation.participants,
    {
      onDelete: 'CASCADE',
    },
  )
  @JoinColumn({ name: 'conversation_id' })
  conversation!: StaffConversation;

  @Column({ type: 'uuid', name: 'membership_id' })
  membershipId!: string;

  @ManyToOne(() => StaffMembership, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'membership_id' })
  membership!: StaffMembership;

  @Column({
    type: 'enum',
    enum: StaffConversationParticipantRole,
    default: StaffConversationParticipantRole.MEMBER,
    name: 'participant_role',
  })
  participantRole!: StaffConversationParticipantRole;

  @CreateDateColumn({ name: 'joined_at' })
  joinedAt!: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'left_at' })
  leftAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'muted_until' })
  mutedUntil?: Date | null;

  @Column({ type: 'boolean', default: false, name: 'is_archived_locally' })
  isArchivedLocally!: boolean;

  @Column({ type: 'bigint', default: () => '0', name: 'last_read_sequence' })
  lastReadSequence!: string;

  @Column({ type: 'timestamp', nullable: true, name: 'last_read_at' })
  lastReadAt?: Date | null;

  @Column({
    type: 'enum',
    enum: StaffConversationNotificationLevel,
    default: StaffConversationNotificationLevel.ALL,
    name: 'notification_level',
  })
  notificationLevel!: StaffConversationNotificationLevel;
}
