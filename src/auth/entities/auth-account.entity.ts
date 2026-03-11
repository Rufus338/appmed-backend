import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { Identity } from './identity.entity';
import { IsEmail, IsOptional, IsBoolean, IsDateString, IsNumber, Min, Max } from 'class-validator';

/**
 * 🔐 AuthAccount - Point d'authentification unique global
 * 
 * RÈGLES CRITIQUES:
 * - 1 email = 1 AuthAccount = 1 Identity (UNIQUE CONSTRAINT)
 * - Password global (jamais par structure)
 * - MFA obligatoire pour rôles sensibles
 * - Rate limiting intégré
 * - Audit complet des tentatives
 */
@Entity('auth_account')
@Index('IDX_AUTH_EMAIL_UNIQUE', ['email'], { unique: true })
@Index('IDX_AUTH_IDENTITY', ['identityId'], { unique: true })
export class AuthAccount {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ✅ EMAIL GLOBAL UNIQUE (CONTRAINTE DB)
  @Column({ 
    type: 'varchar', 
    length: 255, 
    unique: true,
    nullable: false 
  })
  @IsEmail({}, { message: 'Email invalide' })
  email!: string;

  // ✅ PASSWORD HASH (Argon2 recommandé pour santé)
  @Column({ 
    type: 'varchar', 
    length: 255,
    nullable: false,
    name: 'password_hash'
  })
  passwordHash!: string;

  // ✅ MFA SETTINGS
  @Column({ 
    type: 'varchar', 
    length: 255, 
    nullable: true,
    name: 'mfa_secret'
  })
  mfaSecret?: string;

  @Column({ 
    type: 'boolean', 
    default: false,
    name: 'mfa_enabled'
  })
  @IsBoolean()
  mfaEnabled!: boolean;

  @Column({ 
    type: 'simple-array', 
    nullable: true,
    name: 'mfa_backup_codes'
  })
  mfaBackupCodes?: string[];

  // ✅ SECURITY TRACKING
  @Column({ 
    type: 'timestamp', 
    nullable: true,
    name: 'last_login_at'
  })
  @IsOptional()
  @IsDateString()
  lastLoginAt?: Date;

  @Column({ 
    type: 'varchar', 
    length: 45, 
    nullable: true,
    name: 'last_login_ip'
  })
  lastLoginIp?: string;

  @Column({ 
    type: 'int', 
    default: 0,
    name: 'failed_attempts'
  })
  @IsNumber()
  @Min(0)
  @Max(10)
  failedAttempts!: number;

  @Column({ 
    type: 'timestamp', 
    nullable: true,
    name: 'locked_until'
  })
  @IsOptional()
  @IsDateString()
  lockedUntil?: Date | undefined;

  // ✅ PASSWORD RESET
  @Column({ 
    type: 'varchar', 
    length: 255, 
    nullable: true,
    name: 'reset_token'
  })
  resetToken?: string;

  @Column({ 
    type: 'timestamp', 
    nullable: true,
    name: 'reset_token_expires'
  })
  resetTokenExpires?: Date;

  // ✅ REFRESH TOKENS (JWT)
  @Column({ 
    type: 'varchar', 
    length: 255, 
    nullable: true,
    name: 'refresh_token_hash'
  })
  refreshTokenHash?: string;

  @Column({ 
    type: 'timestamp', 
    nullable: true,
    name: 'refresh_token_expires'
  })
  refreshTokenExpires?: Date;

  // ✅ RELATION IDENTITY (1:1)
  @Column({ 
    type: 'uuid',
    name: 'identity_id',
    unique: true
  })
  identityId!: string;

  @OneToOne(() => Identity, identity => identity.authAccount, {
    cascade: true,
    onDelete: 'CASCADE'
  })
  @JoinColumn({ name: 'identity_id' })
  identity!: Identity;

  // ✅ STATUS & AUDIT
  @Column({ 
    type: 'boolean', 
    default: true,
    name: 'is_active'
  })
  @IsBoolean()
  isActive!: boolean;

  @Column({ 
    type: 'boolean', 
    default: false,
    name: 'email_verified'
  })
  @IsBoolean()
  emailVerified!: boolean;

  @Column({ 
    type: 'timestamp', 
    nullable: true,
    name: 'email_verified_at'
  })
  emailVerifiedAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  // ✅ SECURITY METHODS
  @BeforeInsert()
  @BeforeUpdate()
  validateSecurity() {
    // Normaliser email
    if (this.email) {
      this.email = this.email.toLowerCase().trim();
    }

    // Reset failed attempts si unlock
    if (this.lockedUntil && this.lockedUntil < new Date()) {
      this.failedAttempts = 0;
      this.lockedUntil = undefined;
    }
  }

  /**
   * Vérifier si le compte est verrouillé
   */
  isLocked(): boolean {
    return this.lockedUntil !== undefined && this.lockedUntil > new Date();
  }

  /**
   * Incrémenter les tentatives échouées
   */
  incrementFailedAttempts(): void {
    this.failedAttempts += 1;
    
    // Verrouillage progressif
    if (this.failedAttempts >= 5) {
      // 1h de verrouillage après 5 échecs
      this.lockedUntil = new Date(Date.now() + 60 * 60 * 1000);
    } else if (this.failedAttempts >= 3) {
      // 15 min après 3 échecs
      this.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
    }
  }

  /**
   * Reset après login réussi
   */
  resetSecurityCounters(): void {
    this.failedAttempts = 0;
    this.lockedUntil = undefined;
    this.lastLoginAt = new Date();
  }

  /**
   * Vérifier si MFA requis pour cette action
   */
  requiresMFA(action?: string): boolean {
    if (!this.mfaEnabled) return false;
    
    // Actions critiques nécessitent toujours MFA
    const criticalActions = [
      'ADMIN_ACCESS',
      'PATIENT_EXPORT',
      'STRUCTURE_SWITCH',
      'BREAK_GLASS'
    ];
    
    return action ? criticalActions.includes(action) : true;
  }
}