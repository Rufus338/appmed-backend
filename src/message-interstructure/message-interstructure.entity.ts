// src/message-interstructure/message-interstructure.entity.ts

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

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
  @JoinColumn({ name: 'senderUserId' })
  senderUser!: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'receiverUserId' })
  receiverUser!: User;

  @ManyToOne(() => Patient)
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;

  @Column({ type: 'text', enum: MessageType })
  type!: MessageType;

  @Column()
  subject!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'text', enum: MessageStatus, default: MessageStatus.PENDING })
  status!: MessageStatus;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'receiverStaffMembershipId' })
  receiverStaffMembership?: StaffMembership; // Optionnel : un membership précis peut être notifié

  @Column({ type: 'uuid', nullable: true })
  receiverStaffMembershipId?: string;

  // ✅ DONNÉES MÉDICALES PARTAGÉES (pour AVIS)
  @Column({ type: 'json', nullable: true })
  sharedMedicalData?: {
    patientInfo?: {
      age?: number;
      bloodType?: string;
      allergies?: string;
      antecedentsMedicaux?: string;
      antecedentsChirurgicaux?: string;
    };
    consultations?: Array<{
      date: string;
      motif: string;
      diagnostic?: string;
      traitement?: string;
    }>;
    examens?: Array<{
      date: string;
      type: string;
      categorie: string;
      resultat?: string;
      interpretation?: string;
    }>;
    ordonnances?: Array<{
      date: string;
      medicaments: string[];
    }>;
    hospitalisations?: Array<{
      dateDebut: string;
      dateFin?: string;
      motif: string;
      departement?: string;
    }>;
  };

  // ✅ RÉPONSE À L'AVIS (pour AVIS uniquement)
  @Column({ type: 'json', nullable: true })
  avisResponse?: {
    respondedByMembershipId?: string; // Membership ID qui a répondu
    respondedAt?: string;
    diagnostic?: string;
    recommandations?: string;
    traitementPropose?: string;
    needsTransfer?: boolean;
    urgency?: 'low' | 'medium' | 'high';
  };

  // ✅ TRAÇABILITÉ DU TRANSFERT (pour TRANSFERT uniquement)
  @Column({ type: 'int', nullable: true })
  transferredPatientId?: number; // ID du nouveau patient créé dans la structure receveuse

  @Column({ type: 'int', nullable: true })
  originalPatientId?: number; // ID du patient d'origine

  @Column({ type: 'json', nullable: true })
  transferMetadata?: {
    copiedConsultations?: number;
    copiedExamens?: number;
    copiedOrdonnances?: number;
    copiedHospitalizations?: number;
    transferReason?: string;
  };

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  transferredAt!: Date;
}
