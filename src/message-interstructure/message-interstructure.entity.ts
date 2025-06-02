// src/message-interstructure/message-interstructure.entity.ts

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Staff } from '../staff/staff.entity';

export enum MessageType {
  TRANSFERT = 'TRANSFERT',
  AVIS = 'AVIS',
  INFORMATION = 'INFORMATION',
}

export enum MessageStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

@Entity()
export class MessageInterStructure {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User)
  senderUser!: User;

  @ManyToOne(() => User)
  receiverUser!: User;

  @ManyToOne(() => Patient)
  patient!: Patient;

  @Column({ type: 'enum', enum: MessageType })
  type!: MessageType;

  @Column()
  subject!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'enum', enum: MessageStatus, default: MessageStatus.PENDING })
  status!: MessageStatus;

  @ManyToOne(() => Staff, { nullable: true })
  receiverStaff!: Staff; // Optionnel : un staff précis peut être notifié

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  transferredAt!: Date;
}
