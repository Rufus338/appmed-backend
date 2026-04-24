import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum SubscriptionReminderEventType {
  EXPIRY_WARNING_7 = 'EXPIRY_WARNING_7',
  EXPIRY_WARNING_3 = 'EXPIRY_WARNING_3',
  EXPIRY_WARNING_1 = 'EXPIRY_WARNING_1',
  SUBSCRIPTION_EXPIRED = 'SUBSCRIPTION_EXPIRED',
}

@Entity('notification_logs')
@Index('IDX_NOTIFICATION_LOG_USER_TYPE_SENT_AT', ['userId', 'type', 'sentAt'])
export class NotificationLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 64 })
  type!: SubscriptionReminderEventType;

  @CreateDateColumn({ name: 'sent_at', type: 'timestamptz' })
  sentAt!: Date;
}
