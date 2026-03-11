import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { Identity } from './identity.entity';
import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsDateString,
  IsUrl,
  Length,
} from 'class-validator';

/**
 * Types de credentials professionnels
 */
export enum CredentialType {
  MEDICAL = 'MEDICAL', // Diplôme médecin
  NURSING = 'NURSING', // Diplôme infirmier
  PHARMACY = 'PHARMACY', // Diplôme pharmacien
  LABORATORY = 'LABORATORY', // Diplôme laborantin
  ADMINISTRATIVE = 'ADMINISTRATIVE', // Certification admin
  SPECIALIZED = 'SPECIALIZED', // Spécialisation
}

/**
 * Statuts des credentials
 */
export enum CredentialStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
}

/**
 * 🎓 ProfessionalCredential - Licences et certifications professionnelles
 *
 * OBJECTIFS:
 * - Séparation des préoccupations (hors Identity)
 * - Conformité légale multi-pays
 * - Traçabilité des vérifications
 * - Extensibilité (nouveaux types)
 * - RGPD (minimisation, portabilité)
 *
 * RÈGLES CRITIQUES:
 * - Vérification obligatoire avant accès sensible
 * - Traçabilité complète (qui a vérifié, quand, pourquoi)
 * - Support multi-pays/autorités
 * - Gestion des expirations automatique
 */
@Entity('professional_credential')
@Index('IDX_CREDENTIAL_IDENTITY', ['identityId'])
@Index('IDX_CREDENTIAL_LICENSE', ['licenseNumber', 'country'])
@Index('IDX_CREDENTIAL_STATUS', ['status'])
@Index('IDX_CREDENTIAL_EXPIRY', ['validTo'])
// Contrainte unique: une personne ne peut avoir qu'un seul credential actif par type/pays
@Index('UQ_CREDENTIAL_ACTIVE', ['identityId', 'type', 'country', 'status'], {
  unique: true,
  where: "status = 'ACTIVE'",
})
export class ProfessionalCredential {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ✅ RELATION IDENTITY
  @Column({
    type: 'uuid',
    name: 'identity_id',
  })
  identityId!: string;

  @ManyToOne(() => Identity, (identity) => identity.credentials, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'identity_id' })
  identity!: Identity;

  // ✅ INFORMATIONS CREDENTIAL
  @Column({
    type: 'enum',
    enum: CredentialType,
    nullable: false,
  })
  @IsEnum(CredentialType, { message: 'Type de credential invalide' })
  type!: CredentialType;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: false,
    name: 'license_number',
  })
  @IsString({ message: 'Numéro de licence requis' })
  @Length(3, 100, { message: 'Numéro de licence entre 3 et 100 caractères' })
  licenseNumber!: string;

  @Column({
    type: 'varchar',
    length: 200,
    nullable: false,
    name: 'issuing_authority',
  })
  @IsString({ message: 'Autorité émettrice requise' })
  @Length(2, 200, { message: 'Autorité émettrice entre 2 et 200 caractères' })
  issuingAuthority!: string;

  @Column({
    type: 'varchar',
    length: 3,
    nullable: false,
  })
  @IsString({ message: 'Code pays requis' })
  @Length(2, 3, { message: 'Code pays ISO (2-3 caractères)' })
  country!: string;

  // ✅ VALIDITÉ
  @Column({
    type: 'date',
    nullable: false,
    name: 'valid_from',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  validFrom!: Date;

  @Column({
    type: 'date',
    nullable: true,
    name: 'valid_to',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  validTo?: Date;

  @Column({
    type: 'enum',
    enum: CredentialStatus,
    default: CredentialStatus.PENDING_VERIFICATION,
  })
  @IsEnum(CredentialStatus, { message: 'Statut credential invalide' })
  status!: CredentialStatus;

  // ✅ VÉRIFICATION (TRAÇABILITÉ LÉGALE)
  @Column({
    type: 'boolean',
    default: false,
  })
  @IsBoolean()
  verified!: boolean;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'verified_by',
  })
  verifiedBy?: string; // Identity ID de qui a vérifié

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'verified_at',
  })
  verifiedAt?: Date;

  @Column({
    type: 'text',
    nullable: true,
    name: 'verification_notes',
  })
  verificationNotes?: string;

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'verification_method',
  })
  verificationMethod?: string; // 'DOCUMENT_SCAN', 'PHONE_CALL', 'IN_PERSON', etc.

  // ✅ DOCUMENTS ATTACHÉS (CHIFFRÉS)
  @Column({
    type: 'varchar',
    length: 500,
    nullable: true,
    name: 'attachment_url',
  })
  @IsOptional()
  @IsUrl({}, { message: 'URL document invalide' })
  attachmentUrl?: string; // URL sécurisée vers scan diplôme

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
    name: 'attachment_hash',
  })
  attachmentHash?: string; // Hash SHA-256 pour intégrité

  // ✅ SPÉCIALISATION (optionnel)
  @Column({
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  @IsOptional()
  @Length(2, 200, { message: 'Spécialisation entre 2 et 200 caractères' })
  specialization?: string;

  // ✅ NOUVEAU: Numéro d'ordre professionnel (ex: RPPS, ADELI)
  // Permet d'avoir plusieurs numéros d'ordre selon les pays/structures
  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'numero_ordre',
  })
  @IsOptional()
  @IsString()
  numeroOrdre?: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  description?: string;

  // ✅ AUDIT TRAIL
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'created_by',
  })
  createdBy?: string;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'updated_by',
  })
  updatedBy?: string;

  // ✅ VALIDATION HOOKS
  @BeforeInsert()
  @BeforeUpdate()
  validateCredential() {
    // Normaliser numéro de licence
    if (this.licenseNumber) {
      this.licenseNumber = this.licenseNumber.toUpperCase().trim();
    }

    // Normaliser pays
    if (this.country) {
      this.country = this.country.toUpperCase().trim();
    }

    // Vérifier cohérence dates
    if (this.validTo && this.validFrom && this.validTo <= this.validFrom) {
      throw new Error('Date de fin doit être postérieure à date de début');
    }

    // Auto-expiration
    if (
      this.validTo &&
      this.validTo < new Date() &&
      this.status === CredentialStatus.ACTIVE
    ) {
      this.status = CredentialStatus.EXPIRED;
    }
  }

  // ✅ MÉTHODES MÉTIER

  /**
   * Vérifier si le credential est actuellement valide
   */
  isCurrentlyValid(): boolean {
    const now = new Date();
    return (
      this.status === CredentialStatus.ACTIVE &&
      this.validFrom <= now &&
      (!this.validTo || this.validTo > now)
    );
  }

  /**
   * Vérifier si expire bientôt (30 jours)
   */
  isExpiringSoon(): boolean {
    if (!this.validTo) return false;
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
    return this.validTo <= thirtyDaysFromNow;
  }

  /**
   * Marquer comme vérifié
   */
  markAsVerified(verifiedBy: string, notes?: string, method?: string): void {
    this.verified = true;
    this.verifiedBy = verifiedBy;
    this.verifiedAt = new Date();
    this.verificationNotes = notes;
    this.verificationMethod = method;
    this.status = CredentialStatus.ACTIVE;
    this.updatedBy = verifiedBy;
  }

  /**
   * Révoquer le credential
   */
  revoke(revokedBy: string, reason?: string): void {
    this.status = CredentialStatus.REVOKED;
    this.verified = false;
    this.verificationNotes = `Révoqué: ${reason || 'Non spécifié'}`;
    this.updatedBy = revokedBy;
  }

  /**
   * Suspendre temporairement
   */
  suspend(suspendedBy: string, reason?: string): void {
    this.status = CredentialStatus.SUSPENDED;
    this.verificationNotes = `Suspendu: ${reason || 'Non spécifié'}`;
    this.updatedBy = suspendedBy;
  }

  /**
   * Réactiver après suspension
   */
  reactivate(reactivatedBy: string): void {
    if (this.status === CredentialStatus.SUSPENDED) {
      this.status = CredentialStatus.ACTIVE;
      this.updatedBy = reactivatedBy;
    }
  }

  /**
   * Obtenir le niveau d'autorisation pour ce credential
   */
  getAuthorizationLevel(): number {
    if (!this.isCurrentlyValid() || !this.verified) return 0;

    const levels = {
      [CredentialType.MEDICAL]: 5,
      [CredentialType.PHARMACY]: 4,
      [CredentialType.NURSING]: 3,
      [CredentialType.LABORATORY]: 2,
      [CredentialType.ADMINISTRATIVE]: 1,
      [CredentialType.SPECIALIZED]: 3,
    };

    return levels[this.type] || 0;
  }

  /**
   * Export pour RGPD
   */
  exportData(): Record<string, any> {
    return {
      id: this.id,
      type: this.type,
      licenseNumber: this.licenseNumber,
      issuingAuthority: this.issuingAuthority,
      country: this.country,
      validFrom: this.validFrom,
      validTo: this.validTo,
      status: this.status,
      verified: this.verified,
      verifiedAt: this.verifiedAt,
      specialization: this.specialization,
      createdAt: this.createdAt,
    };
  }
}
