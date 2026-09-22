import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { EncryptionTransformer } from '../security/encryption/encryption.service';
import { PasswordHistory } from './password-history.entity';
import { Patient } from '../patient/patient.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { Staff } from '../staff/staff.entity';
import { EmailToken } from '../email/email-token.entity';

export enum UserRole {
  ADMIN = 'admin',
  USER = 'user',
}

export enum LegalForm {
  SARL = 'SARL',
  SA = 'SA',
  ASSOCIATION = 'ASSOCIATION',
  FONDATION = 'FONDATION',
  COOPERATIVE = 'COOPERATIVE',
  INDIVIDUAL = 'INDIVIDUAL',
  OTHER = 'OTHER',
}

export enum StructureType {
  HOSPITAL = 'HOSPITAL',
  CLINIC = 'CLINIC',
  MEDICAL_CENTER = 'MEDICAL_CENTER',
  PRIVATE_PRACTICE = 'PRIVATE_PRACTICE',
  PHARMACY = 'PHARMACY',
  LABORATORY = 'LABORATORY',
  OTHER = 'OTHER',
}

export enum ApprovalStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

@Entity('user')
export class User {
  @PrimaryGeneratedColumn() id!: number;

  // ✅ UUID public pour masquer l'ID numérique dans les réponses API
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  @Column({ unique: true, length: 50 })
  username!: string;

  @Column({ unique: true, length: 100 })
  email!: string;

  @Column({ length: 100, nullable: true })
  name?: string;

  @Column({ length: 50 }) country!: string;
  @Column({ length: 50 }) city!: string;

  // ✅ CHAMPS OBLIGATOIRES pour la structure de santé
  @Column({ length: 200, nullable: false })
  legalName!: string; // Nom légal de la structure

  @Column({ length: 100, nullable: false })
  registrationNumber!: string; // Numéro d'enregistrement/autorisation

  @Column({ type: 'enum', enum: StructureType, nullable: false })
  structureType!: StructureType; // Type de structure

  @Column({ type: 'enum', enum: LegalForm, nullable: false })
  legalForm!: LegalForm; // Forme juridique

  @Column({ length: 500, nullable: false })
  address!: string; // Adresse complète

  @Column({ length: 20, nullable: false })
  phone!: string; // Téléphone principal

  // ✅ CHAMPS FACULTATIFS pour la structure de santé
  @Column({ length: 100, nullable: true })
  licenseNumber?: string; // Numéro de licence médicale

  @Column({ length: 50, nullable: true })
  taxId?: string; // Numéro d'identification fiscale

  @Column({ length: 20, nullable: true })
  fax?: string; // Numéro de fax

  @Column({ length: 200, nullable: true })
  website?: string; // Site web

  @Column({ type: 'text', nullable: true })
  specialties?: string; // Spécialités médicales (JSON ou texte)

  @Column({ type: 'text', nullable: true })
  services?: string; // Services offerts (JSON ou texte)

  @Column({ type: 'int', nullable: true })
  capacity?: number; // Capacité d'accueil (nombre de lits, etc.)

  @Column({ type: 'text', nullable: true })
  equipment?: string; // Équipements disponibles (JSON ou texte)

  // ✅ Informations du directeur médical
  @Column({ length: 100, nullable: true })
  directorName?: string; // Nom du directeur médical

  @Column({ length: 20, nullable: true })
  directorPhone?: string; // Téléphone du directeur

  @Column({ length: 100, nullable: true })
  directorEmail?: string; // Email du directeur

  // ✅ Contact pour la facturation
  @Column({ length: 100, nullable: true })
  billingContactName?: string; // Nom du contact facturation

  @Column({ length: 100, nullable: true })
  billingContactEmail?: string; // Email du contact facturation

  @Column({ length: 20, nullable: true })
  billingContactPhone?: string; // Téléphone du contact facturation

  // ✅ Photo de profil de la structure
  @Column({ length: 500, nullable: true })
  profilePhoto?: string; // URL ou chemin vers la photo de profil

  @Column({ name: 'hashed_password', type: 'varchar', length: 60 })
  hashedPassword!: string;

  @Column({
    name: 'hashed_refresh_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  hashedRefreshToken?: string;

  @Column({
    type: 'varchar',
    length: 10,
    default: UserRole.USER,
  })
  role!: UserRole;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified!: boolean;

  @Column({
    name: 'current_refresh_token_jti',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  currentRefreshTokenJti?: string;

  @Column('simple-array', {
    name: 'revoked_refresh_token_jtis',
    nullable: true,
  })
  revokedRefreshTokenJtis!: string[];

  @Column({ name: 'token_rotated_at', type: 'timestamp', nullable: true })
  tokenRotatedAt?: Date; // ✅ CRITIQUE #2: Date de rotation des tokens

  @Column({
    type: 'varchar',
    nullable: true,
    // ✅ SÉCURITÉ: chiffrement au repos avec lecture duale (les valeurs en clair
    // existantes restent lisibles et sont migrées au prochain écrit).
    transformer: new EncryptionTransformer(),
  })
  twoFactorSecret?: string;

  @Column({ type: 'boolean', default: false })
  isTwoFactorEnabled!: boolean;

  @Column('simple-array', { name: 'hashed_2fa_backup_codes', nullable: true })
  hashedTwoFactorBackupCodes?: string[];

  @OneToMany(() => PasswordHistory, (ph: PasswordHistory) => ph.user, { cascade: true })
  passwordHistory!: PasswordHistory[];

  @OneToMany(() => Patient, (p: Patient) => p.user)
  patients!: Patient[];

  @OneToMany(() => ActeChirurgical, (a: ActeChirurgical) => a.user)
  actesChirurgicaux!: ActeChirurgical[];

  @OneToMany(() => Staff, (s: Staff) => s.user)
  staff!: Staff[];

  @OneToMany(() => EmailToken, (et: EmailToken) => et.user, { cascade: true })
  emailTokens!: EmailToken[];

  // Champs pour la réinitialisation de mot de passe
  @Column({ name: 'reset_password_token', type: 'varchar', length: 64, nullable: true })
  resetPasswordToken?: string;

  @Column({ name: 'reset_password_expires', type: 'timestamp', nullable: true })
  resetPasswordExpires?: Date;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'boolean', default: false })
  isDeleted!: boolean;

  // ✅ Devise par défaut de la structure
  @Column({ name: 'default_currency', type: 'varchar', length: 10, default: 'FC' })
  defaultCurrency!: string;

  // ✅ NOUVEAU: Statut d'approbation de la structure (validation manuelle admin)
  @Column({
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING_APPROVAL,
    name: 'approval_status',
  })
  approvalStatus!: ApprovalStatus;

  // ✅ NOUVEAU: ID de l'admin qui a approuvé/rejeté
  @Column({ type: 'int', nullable: true, name: 'approved_by' })
  approvedBy?: number;

  // ✅ NOUVEAU: Timestamp d'approbation/rejet
  @Column({ type: 'timestamp', nullable: true, name: 'approved_at' })
  approvedAt?: Date;

  // ✅ NOUVEAU: Motif de rejet (si applicable)
  @Column({ type: 'varchar', length: 500, nullable: true, name: 'rejection_reason' })
  rejectionReason?: string;

  // ✅ Génération automatique de l'UUID avant insertion
  @BeforeInsert()
  generatePublicId() {
    if (!this.publicId) {
      this.publicId = randomUUID();
    }
  }
}
