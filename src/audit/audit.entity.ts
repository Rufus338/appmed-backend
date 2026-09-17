import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
} from 'typeorm';
import { User } from '../user/user.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum AuditAction {
  CREATE = 'CREATE',
  READ = 'READ',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  SHADOW_WRITE = 'SHADOW_WRITE',
  INTEGRITY_CHECK = 'INTEGRITY_CHECK',
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  EXPORT = 'EXPORT',
  VALIDATE = 'VALIDATE',
  TRANSFER = 'TRANSFER',
  ACCESS_DENIED = 'ACCESS_DENIED',
  SECURITY_VIOLATION = 'SECURITY_VIOLATION',
  STRUCTURE_SWITCH = 'STRUCTURE_SWITCH',
  STRUCTURE_SWITCH_FAILED = 'STRUCTURE_SWITCH_FAILED',
  STRUCTURE_SWITCH_RATE_LIMIT = 'STRUCTURE_SWITCH_RATE_LIMIT',
  STRUCTURE_SWITCH_ANOMALY = 'STRUCTURE_SWITCH_ANOMALY',
  TOKENS_INVALIDATED = 'TOKENS_INVALIDATED',
  BREAK_GLASS_ACTIVATED = 'BREAK_GLASS_ACTIVATED',
  BREAK_GLASS_REJECTED = 'BREAK_GLASS_REJECTED',
  BREAK_GLASS_ACTION = 'BREAK_GLASS_ACTION',
  BREAK_GLASS_TERMINATED = 'BREAK_GLASS_TERMINATED',
  BREAK_GLASS_EXPIRED = 'BREAK_GLASS_EXPIRED',
  ACCESS_DECISION = 'ACCESS_DECISION',
  ACCESS_DECISION_ERROR = 'ACCESS_DECISION_ERROR',
  ACCESS_DECISION_RATE_LIMIT = 'ACCESS_DECISION_RATE_LIMIT',

  // ✅ Validation manuelle des structures (Phase 4)
  APPROVE_STRUCTURE = 'APPROVE_STRUCTURE',
  REJECT_STRUCTURE = 'REJECT_STRUCTURE',

  // ✅ Catalogues cliniques & protocoles thérapeutiques
  DEACTIVATE = 'DEACTIVATE',
  APPLY_PROTOCOL = 'APPLY_PROTOCOL',
}

export enum AuditResourceType {
  PATIENT = 'PATIENT',
  CONSULTATION = 'CONSULTATION',
  CLINICAL_CONTEXT = 'CLINICAL_CONTEXT',
  CLINICAL_OBSERVATION = 'CLINICAL_OBSERVATION',
  PATIENT_CLINICAL_FACT = 'PATIENT_CLINICAL_FACT',
  ENCOUNTER_CONTEXT_SNAPSHOT = 'ENCOUNTER_CONTEXT_SNAPSHOT',
  EXAMEN = 'EXAMEN',
  ORDONNANCE = 'ORDONNANCE',
  DOSSIER_MEDICAL = 'DOSSIER_MEDICAL',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  USER = 'USER',
  STAFF = 'STAFF',
  STAFF_CONVERSATION = 'STAFF_CONVERSATION',
  STAFF_MESSAGE = 'STAFF_MESSAGE',
  HOSPITALIZATION = 'HOSPITALIZATION',
  HOSPITALIZATION_FOLLOWUP = 'HOSPITALIZATION_FOLLOWUP',
  WAITING_QUEUE = 'WAITING_QUEUE',
  // Catalogues cliniques & protocoles
  CLINICAL_CATALOG = 'CLINICAL_CATALOG',
  CLINICAL_DIAGNOSIS = 'CLINICAL_DIAGNOSIS',
  TREATMENT_PROTOCOL = 'TREATMENT_PROTOCOL',
  // Pharmacie
  MEDICAMENT = 'MEDICAMENT',
  STOCK = 'STOCK',
  ENTREE_STOCK = 'ENTREE_STOCK',
  SORTIE_STOCK = 'SORTIE_STOCK',
  DISPENSATION = 'DISPENSATION',
  INVENTAIRE = 'INVENTAIRE',
  // Facturation
  FACTURE = 'FACTURE',
  PAIEMENT = 'PAIEMENT',
  REMISE = 'REMISE',
  TARIF = 'TARIF',
  ASSURANCE = 'ASSURANCE',
  // Break-Glass (Phase 4)
  BREAK_GLASS_REQUEST = 'BREAK_GLASS_REQUEST',
  BREAK_GLASS_SESSION = 'BREAK_GLASS_SESSION',
  // Analytique & recherche
  ANALYTICS_QUERY = 'ANALYTICS_QUERY',
  ANALYTICS_EXPORT = 'ANALYTICS_EXPORT',
  RESEARCH_STUDY = 'RESEARCH_STUDY',
  RESEARCH_RUN = 'RESEARCH_RUN',
  RESEARCH_EXPORT = 'RESEARCH_EXPORT',
  CLINICAL_COMPLAINT = 'CLINICAL_COMPLAINT',
  // Système
  SYSTEM = 'SYSTEM',
  SECURITY = 'SECURITY',
  AUTH = 'AUTH',
}

@Entity('audit_logs')
@Index(['userId', 'action', 'createdAt'])
@Index(['resourceType', 'resourceId', 'createdAt'])
@Index(['ipAddress', 'createdAt'])
@Index(['createdAt']) // For time-based queries
export class AuditLog {
  @PrimaryGeneratedColumn()
  id!: number;

  // User information
  @Column({ nullable: true })
  userId?: number;

  @Column({ type: 'uuid', nullable: true })
  identityId?: string;

  @Column({ type: 'uuid', nullable: true })
  membershipId?: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  user?: User;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  membership?: StaffMembership;

  // Action details
  @Column({ type: 'text', enum: AuditAction })
  action!: AuditAction;

  @Column({ type: 'text', enum: AuditResourceType })
  resourceType!: AuditResourceType;

  @Column({ type: 'text', nullable: true })
  resourceId?: string;

  // Request context
  @Column({ length: 255 })
  endpoint!: string;

  @Column({ length: 10 })
  httpMethod!: string;

  @Column({ type: 'inet', nullable: true })
  ipAddress?: string;

  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  // Change tracking
  @Column({ type: 'jsonb', nullable: true })
  oldValues?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  newValues?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  // Result information
  @Column({ default: true })
  success!: boolean;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  @Column({ type: 'integer', nullable: true })
  responseTime?: number; // in milliseconds

  // Correlation for distributed tracing
  @Column({ nullable: true, length: 36 })
  traceId?: string;

  @Column({ nullable: true, length: 36 })
  correlationId?: string;

  @CreateDateColumn()
  createdAt!: Date;

  // Data classification
  @Column({ type: 'boolean', default: false })
  containsSensitiveData!: boolean;

  @Column({ type: 'text', nullable: true })
  dataClassification?: string; // PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED

  // === Phase 2: Forensic Audit Hash Chain ===
  // Monotonically increasing sequence number for chain ordering
  @Column({
    type: 'bigint',
    name: 'sequence_number',
    unique: true,
    nullable: true,
  })
  sequenceNumber?: number | null;

  // SHA-256 hash of the previous audit log in the chain (null for first log)
  @Column({
    type: 'varchar',
    name: 'previous_hash',
    length: 128,
    nullable: true,
  })
  previousHash?: string | null;

  // SHA-256 hash of this audit log (computed from content + previousHash)
  @Column({
    type: 'varchar',
    name: 'current_hash',
    length: 128,
    unique: true,
    nullable: true,
  })
  currentHash?: string | null;

  // HMAC-SHA256 signature of currentHash for authenticity verification
  @Column({
    type: 'varchar',
    name: 'signature',
    length: 256,
    nullable: true,
  })
  signature?: string | null;

  // Identifier for the hash chain (allows multiple independent chains)
  @Column({
    type: 'varchar',
    name: 'chain_id',
    length: 64,
    default: 'main-chain',
  })
  chainId!: string;

  // Flag indicating this is the first log in a chain
  @Column({ type: 'boolean', name: 'is_chain_start', default: false })
  isChainStart!: boolean;
}
