import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToOne,
  OneToMany,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { AuthAccount } from './auth-account.entity';
import { ProfessionalCredential } from './professional-credential.entity';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import {
  IsString,
  IsOptional,
  IsBoolean,
  Length,
  Matches,
  IsEmail,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsArray,
} from 'class-validator';

/**
 * Profession de base du Staff (globale, indépendante des structures)
 */
export enum StaffProfession {
  MEDECIN = 'MEDECIN',
  INFIRMIER = 'INFIRMIER',
  PHARMACIEN = 'PHARMACIEN',
  TECHNICIEN = 'TECHNICIEN',
  ADMINISTRATIF = 'ADMINISTRATIF',
}

/**
 * 🆔 Identity - Identité globale de la personne physique
 *
 * PRINCIPES RGPD:
 * - Minimisation des données (seules infos essentielles)
 * - Séparation des préoccupations (pas de données de structure)
 * - Traçabilité (qui, quand, pourquoi)
 * - Portabilité (export possible)
 *
 * RÈGLES CRITIQUES:
 * - 1 personne = 1 Identity (jamais de duplication)
 * - Aucune donnée médicale ici
 * - Aucune donnée de structure (hôpital) ici
 * - Attributs nationaux (numeroOrdre, speciality) rattachés à la personne
 * - Vérification obligatoire pour accès sensible
 */
@Entity('identity')
@Index('IDX_IDENTITY_FULLNAME', ['fullName'])
@Index('IDX_IDENTITY_VERIFIED', ['verified'])
@Index('IDX_IDENTITY_EMAIL_UNIQUE', ['email'], {
  unique: true,
  where: '"email" IS NOT NULL AND "deleted_at" IS NULL',
})
@Index('IDX_IDENTITY_PHONE_E164', ['phoneE164'], {
  where: '"phone_e164" IS NOT NULL',
})
@Index('IDX_IDENTITY_PHONE_E164_UNIQUE', ['phoneE164'], {
  unique: true,
  where: '"phone_e164" IS NOT NULL AND "phone_verified" = true',
})
@Index('IDX_IDENTITY_PUBLIC_ID_UNIQUE', ['publicId'], { unique: true })
// ⚠️ Index numeroOrdre supprimé (déplacé vers ProfessionalCredential)
// @Index('IDX_IDENTITY_NUMERO_ORDRE_UNIQUE', ['numeroOrdre'], { unique: true })
@Index('IDX_IDENTITY_PROFESSION', ['profession'])
export class Identity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ✅ Identifiant public opaque (recherche inter-hôpitaux sans exposer l'UUID interne)
  @Column({
    type: 'uuid',
    unique: true,
    nullable: false,
    name: 'public_id',
  })
  publicId!: string;

  // ✅ EMAIL GLOBAL (1 email = 1 Identity)
  @Column({
    type: 'varchar',
    length: 255,
    nullable: true, // ⚠️ sera passé à false après migration
    unique: false, // unicité gérée par l'index IDX_IDENTITY_EMAIL_UNIQUE
  })
  @IsOptional()
  @IsEmail({}, { message: 'Email invalide' })
  email?: string;

  // ✅ DONNÉES PERSONNELLES MINIMALES (DÉCOMPOSÉES)
  // Structure belge: Prenom + Nom + Postnom (middle name)
  // ⚠️ NULLABLE jusqu'à complétion par staff (workflow invite → accept → complete)
  @Column({
    type: 'varchar',
    length: 100,
    nullable: true, // ✅ CHANGÉ: nullable (complété par staff après acceptation invitation)
    name: 'prenom',
  })
  @IsOptional()
  @IsString({ message: 'Prénom doit être texte' })
  @Length(1, 100, { message: 'Prénom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Prénom contient des caractères invalides',
  })
  prenom?: string; // First name

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true, // ✅ CHANGÉ: nullable (complété par staff après acceptation invitation)
    name: 'nom',
  })
  @IsOptional()
  @IsString({ message: 'Nom doit être texte' })
  @Length(1, 100, { message: 'Nom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]+$/, {
    message: 'Nom contient des caractères invalides',
  })
  nom?: string; // Family name

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'postnom',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100, { message: 'Postnom entre 1 et 100 caractères' })
  @Matches(/^[a-zA-ZÀ-ÿ\s\-'\.]*$/, {
    message: 'Postnom contient des caractères invalides',
  })
  postnom?: string; // Middle name (optional in Belgium)

  // ✅ COMPUTED FIELD: fullName généré depuis prenom + nom + postnom
  // Reste stocké en DB pour compatibilité backwards et queries
  // Note: Computed at application level in BeforeInsert/BeforeUpdate hooks
  @Column({
    type: 'varchar',
    length: 300,
    nullable: true,
    name: 'full_name',
  })
  fullName?: string; // Computed from prenom + postnom + nom in BeforeInsert/BeforeUpdate

  // ✅ Téléphone tel que saisi (affichage), format non garanti
  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  @IsOptional()
  @IsString({ message: 'Téléphone doit être texte' })
  phone?: string;

  // ✅ Téléphone canonique E.164 (+243976543210) — source d'unicité une fois vérifié
  @Column({
    type: 'varchar',
    length: 16,
    nullable: true,
    name: 'phone_e164',
  })
  @IsOptional()
  @Matches(/^\+[1-9]\d{1,14}$/, { message: 'Téléphone E.164 invalide' })
  phoneE164?: string;

  // ✅ Vérifié par OTP — conditionne l'unicité forte du téléphone
  @Column({
    type: 'boolean',
    default: false,
    name: 'phone_verified',
  })
  @IsBoolean()
  phoneVerified!: boolean;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
    name: 'photo_url',
  })
  @IsOptional()
  photoUrl?: string;

  // ✅ NOUVEAU: Date de naissance
  @Column({
    type: 'date',
    nullable: true,
    name: 'date_of_birth',
  })
  @IsOptional()
  dateOfBirth?: Date;

  // ✅ NOUVEAU: Profession de base (distincte du rôle interne)
  @Column({
    type: 'enum',
    enum: StaffProfession,
    nullable: true,
  })
  @IsOptional()
  @IsEnum(StaffProfession, { message: 'Profession invalide' })
  profession?: StaffProfession;

  // ✅ NOUVEAU: Année d'obtention du diplôme
  @Column({
    type: 'integer',
    nullable: true,
    name: 'diploma_year',
  })
  @IsOptional()
  @IsNumber()
  @Min(1950, { message: 'Année diplôme doit être >= 1950' })
  @Max(new Date().getFullYear(), {
    message: 'Année diplôme ne peut pas être dans le futur',
  })
  diplomaYear?: number;

  // ✅ MODIFIÉ: Spécialités (array au lieu d'une seule)
  // Supporte plusieurs spécialités (ex: Neurochirurgie + Chirurgie générale)
  @Column({
    // ⚠️ IMPORTANT: PostgreSQL column is an ARRAY, not CSV text
    // Using native text[] avoids malformed array literal errors.
    type: 'text',
    array: true,
    nullable: true,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  specialities?: string[];

  // ⚠️ DÉPRÉCIÉ: À supprimer après migration
  // @Column({ name: 'speciality' })
  // speciality?: string;

  // ✅ Numéro d'ordre professionnel (ex: médecin, infirmier)
  // Modifiable par l'utilisateur lui-même via PATCH /staff/me/identity
  @Column({
    type: 'varchar',
    length: 50,
    nullable: true,
    name: 'numero_ordre',
  })
  @IsOptional()
  @IsString()
  numeroOrdre?: string;

  // ✅ VÉRIFICATION D'IDENTITÉ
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
  verifiedBy?: string; // ID de qui a vérifié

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

  // ✅ RELATIONS
  @OneToOne(() => AuthAccount, (authAccount) => authAccount.identity)
  authAccount!: AuthAccount;

  @OneToMany(
    () => ProfessionalCredential,
    (credential) => credential.identity,
    {
      cascade: true,
    },
  )
  credentials!: ProfessionalCredential[];

  @OneToMany(() => StaffMembership, (membership) => membership.identity, {
    cascade: true,
  })
  memberships!: StaffMembership[];

  // ✅ AUDIT TRAIL
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt?: Date;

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

  // ✅ RGPD & PRIVACY
  @Column({
    type: 'boolean',
    default: true,
    name: 'data_processing_consent',
  })
  @IsBoolean()
  dataProcessingConsent!: boolean;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'consent_given_at',
  })
  consentGivenAt?: Date | undefined;

  @Column({
    type: 'boolean',
    default: false,
    name: 'deletion_requested',
  })
  @IsBoolean()
  deletionRequested!: boolean;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'deletion_requested_at',
  })
  deletionRequestedAt?: Date;

  // ✅ VALIDATION HOOKS
  @BeforeInsert()
  @BeforeUpdate()
  validateAndNormalize() {
    // ✅ Générer l'identifiant public opaque
    if (!this.publicId) {
      this.publicId = randomUUID();
    }
    // ✅ Normaliser les champs de nom séparés (si fournis)
    if (this.prenom) {
      this.prenom = this.prenom
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase());
    }

    if (this.nom) {
      this.nom = this.nom
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase());
    }

    if (this.postnom) {
      this.postnom = this.postnom
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\b\w/g, (l) => l.toUpperCase());
    }

    // ✅ Recalculer fullName pour compatibilité (si GENERATED ne fonctionne pas)
    // Format: "Jean Dupont" ou "Jean Paul Dupont"
    // ⚠️ IMPORTANT: fullName peut être null/vide si prenom/nom pas encore remplies
    const parts = [this.prenom, this.postnom, this.nom].filter(Boolean);
    if (parts.length > 0) {
      this.fullName = parts.join(' ').trim();
    } else {
      this.fullName = 'À compléter'; // Placeholder avant complétion
    }

    // Normaliser email
    if (this.email) {
      this.email = this.email.toLowerCase().trim();
    }

    // Normaliser téléphone (affichage)
    if (this.phone) {
      this.phone = this.phone.replace(/\s+/g, '');
    }

    // ✅ Si phone est déjà au format E.164, renseigner phone_e164.
    //    La normalisation locale → E.164 est faite par PhoneNormalizationService.
    if (!this.phoneE164 && this.phone && /^\+[1-9]\d{1,14}$/.test(this.phone)) {
      this.phoneE164 = this.phone;
    }

    // ✅ VALIDATE: Formation vs Specialities coherence
    const PROFESSIONS_WITH_SPECIALITIES = [
      StaffProfession.MEDECIN,
      StaffProfession.PHARMACIEN,
      StaffProfession.TECHNICIEN,
    ];

    const canHaveSpecialities =
      this.profession &&
      PROFESSIONS_WITH_SPECIALITIES.includes(this.profession);

    // If profession doesn't allow specialities, clear them
    if (
      !canHaveSpecialities &&
      this.specialities &&
      this.specialities.length > 0
    ) {
      throw new Error(
        `Profession ${this.profession} cannot have specialities. ` +
          `Only ${PROFESSIONS_WITH_SPECIALITIES.join(', ')} can have specialities.`,
      );
    }

    // If profession is MEDECIN, specialities should not be empty (if provided)
    if (
      this.profession === StaffProfession.MEDECIN &&
      (!this.specialities || this.specialities.length === 0)
    ) {
      // Don't throw now - user will fill it later
      // Just log a warning in practice
      // throw new Error('Doctors must have at least one speciality');
    }

    // Cleanup empty specialities array
    if (this.specialities && this.specialities.length === 0) {
      this.specialities = undefined;
    }
  }

  // ✅ MÉTHODES MÉTIER

  /**
   * Vérifier si l'identité est complètement vérifiée
   */
  isFullyVerified(): boolean {
    return this.verified && this.credentials.some((c) => c.verified);
  }

  /**
   * Obtenir les credentials actifs
   */
  getActiveCredentials(): ProfessionalCredential[] {
    // ✅ Vérifier que credentials est défini et est un tableau
    if (!this.credentials || !Array.isArray(this.credentials)) {
      return [];
    }
    return this.credentials.filter(
      (c) => c.status === 'ACTIVE' && (!c.validTo || c.validTo > new Date()),
    );
  }

  /**
   * Vérifier si peut accéder aux données sensibles
   */
  canAccessSensitiveData(): boolean {
    return (
      this.verified &&
      this.dataProcessingConsent &&
      !this.deletionRequested &&
      this.getActiveCredentials().length > 0
    );
  }

  /**
   * Obtenir les memberships actifs
   */
  getActiveMemberships(): StaffMembership[] {
    return this.memberships.filter(
      (m) => m.status === 'ACTIVE' && (!m.endDate || m.endDate > new Date()),
    );
  }

  /**
   * Demander suppression RGPD
   */
  requestDeletion(requestedBy: string): void {
    this.deletionRequested = true;
    this.deletionRequestedAt = new Date();
    this.updatedBy = requestedBy;
  }

  /**
   * Révoquer consentement RGPD
   */
  revokeConsent(): void {
    this.dataProcessingConsent = false;
    this.consentGivenAt = undefined;
  }

  /**
   * Export données RGPD
   */
  exportPersonalData(): Record<string, any> {
    return {
      id: this.id,
      fullName: this.fullName,
      phone: this.phone,
      verified: this.verified,
      verifiedAt: this.verifiedAt,
      createdAt: this.createdAt,
      credentials: this.credentials?.map((c) => ({
        type: c.type,
        licenseNumber: c.licenseNumber,
        country: c.country,
        verified: c.verified,
        validFrom: c.validFrom,
        validTo: c.validTo,
      })),
      memberships: this.memberships?.map((m) => ({
        structureId: m.structureId,
        status: m.status,
        startDate: m.startDate,
        endDate: m.endDate,
      })),
    };
  }

  /**
   * ✅ Soft delete - conforme RGPD
   * Marque comme supprimée sans perdre l'historique
   */
  softDelete(): void {
    this.deletedAt = new Date();
  }

  /**
   * ✅ Restauration après soft delete
   */
  restore(): void {
    this.deletedAt = undefined;
  }

  /**
   * ✅ Vérifier si supprimée (soft delete)
   */
  isDeleted(): boolean {
    return this.deletedAt !== undefined && this.deletedAt !== null;
  }
}
