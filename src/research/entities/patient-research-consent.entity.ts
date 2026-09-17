import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../user/user.entity';
import { Patient } from '../../patient/patient.entity';
import { ResearchStudy } from './research-study.entity';
import {
  ResearchConsentScope,
  ResearchConsentStatus,
} from '../enums/patient-research-consent.enums';

/**
 * 📝 Consentement patient à la réutilisation des données (recherche).
 *
 * Immutabilité relative : un consentement n'est jamais modifié, il est
 * **remplacé** (nouvelle ligne) ou **retiré** (`WITHDRAWN`) — l'historique
 * complet reste consultable et auditable. Aucune donnée clinique n'est touchée.
 *
 * Le `tenantId` est immuable : un consentement appartient à un seul hôpital.
 */
@Entity('patient_research_consent')
@Index('IDX_PATIENT_CONSENT_TENANT_PATIENT', ['tenantId', 'patientId'])
@Index('IDX_PATIENT_CONSENT_TENANT_STATUS', ['tenantId', 'status'])
@Index('IDX_PATIENT_CONSENT_STUDY', ['studyId'])
@Index(
  'UQ_PATIENT_CONSENT_ACTIVE',
  ['tenantId', 'patientId', 'scope', 'studyId'],
  {
    unique: true,
    where:
      '"deletedAt" IS NULL AND "status" IN (\'GRANTED\',\'REFUSED\',\'WITHDRAWN\')',
  },
)
export class PatientResearchConsent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant?: User;

  @Column({ type: 'int', name: 'tenantId', update: false })
  tenantId!: number;

  @ManyToOne(() => Patient, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  @Column({ type: 'int', name: 'patientId' })
  patientId!: number;

  @Column({
    type: 'enum',
    enum: ResearchConsentStatus,
    enumName: 'research_consent_status_enum',
  })
  status!: ResearchConsentStatus;

  @Column({
    type: 'enum',
    enum: ResearchConsentScope,
    enumName: 'research_consent_scope_enum',
    default: ResearchConsentScope.GENERAL_RESEARCH,
  })
  scope!: ResearchConsentScope;

  /** Renseigné uniquement si `scope = SPECIFIC_STUDY`. */
  @ManyToOne(() => ResearchStudy, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'studyId' })
  study?: ResearchStudy | null;

  @Column({ type: 'uuid', nullable: true, name: 'studyId' })
  studyId?: string | null;

  /** Version du formulaire/texte de consentement présenté au patient. */
  @Column({ type: 'varchar', length: 20, name: 'consentVersion' })
  consentVersion!: string;

  /** Texte exact présenté (traçabilité réglementaire). */
  @Column({ type: 'text', nullable: true, name: 'consentText' })
  consentText?: string | null;

  /** Référence de la preuve (document signé, registre papier, identifiant e-sign). */
  @Column({ type: 'varchar', length: 255, nullable: true, name: 'evidenceReference' })
  evidenceReference?: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'grantedAt' })
  grantedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'refusedAt' })
  refusedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true, name: 'withdrawnAt' })
  withdrawnAt?: Date | null;

  @Column({ type: 'text', nullable: true, name: 'withdrawalReason' })
  withdrawalReason?: string | null;

  /** Fin de validité : au-delà, le consentement est traité comme EXPIRED. */
  @Column({ type: 'timestamp', nullable: true, name: 'expiresAt' })
  expiresAt?: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'collectedByMembershipId' })
  collectedByMembershipId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  /** Trace du remplacement : consentement précédent explicitement remplacé. */
  @Column({ type: 'uuid', nullable: true, name: 'supersedesConsentId' })
  supersedesConsentId?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deletedAt' })
  deletedAt?: Date | null;

  /** Un consentement expiré n'autorise plus rien, même s'il est GRANTED. */
  isEffective(now: Date = new Date()): boolean {
    if (this.status !== ResearchConsentStatus.GRANTED) {
      return false;
    }
    if (this.expiresAt && this.expiresAt.getTime() <= now.getTime()) {
      return false;
    }
    return true;
  }
}
