// src/subscription/subscription-event.entity.ts
// Entité pour stocker les événements de tracking de souscription
// Dépendances: TypeORM, User entity
// Comment tester: Tests d'intégration avec repository

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';

@Entity('subscription_events')
@Index('IDX_SUBSCRIPTION_EVENT_NAME', ['eventName'])
@Index('IDX_SUBSCRIPTION_EVENT_USER', ['userId'])
@Index('IDX_SUBSCRIPTION_EVENT_CREATED', ['createdAt'])
export class SubscriptionEvent {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'event_name', type: 'varchar', length: 100 })
  eventName!: string;

  @Column({ name: 'payload', type: 'jsonb', nullable: true })
  payload?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}