// 📁 src/staff/staff.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
  Check,
  BeforeInsert,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';

export enum StaffRole {
  MEDECIN = 'MEDECIN',
  MEDECIN_SIMPLE = 'MEDECIN_SIMPLE',
  SECRETAIRE = 'SECRETAIRE',
  INFIRMIER = 'INFIRMIER',
  LABO = 'LABO',
  PHARMACIEN = 'PHARMACIEN',
  ADMIN_LOCAL = 'ADMIN_LOCAL',
  ADMIN_GLOBAL = 'ADMIN_GLOBAL',
}

@Entity('staff')
@Unique('UQ_STAFF_EMAIL_STRUCTURE', ['email', 'user']) // Email unique par structure
@Unique('UQ_STAFF_MATRICULE_STRUCTURE', ['matricule', 'user']) // Matricule unique par structure
@Index('IDX_STAFF_ROLE', ['role'])
@Index('IDX_STAFF_USER_ID', ['user'])
@Index('IDX_STAFF_EMAIL', ['email'])
@Index('IDX_STAFF_DEPARTMENT_ID', ['department'])
@Index('IDX_STAFF_TELEPHONE', ['telephone'])
@Index('IDX_STAFF_MATRICULE', ['matricule'])
@Check(
  'CHK_STAFF_EMAIL_FORMAT',
  "email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}$'",
) // ✅ ÉLEVÉ #3: Validation email stricte avec regex PostgreSQL
@Check(
  'CHK_STAFF_NUMERO_ORDRE',
  `"role" NOT IN ('MEDECIN','INFIRMIER','PHARMACIEN') OR ("numeroOrdre" IS NOT NULL AND "numeroOrdre" <> '')`,
) // numeroOrdre obligatoire pour MEDECIN/INFIRMIER/PHARMACIEN
/**
 * @deprecated
 * 🔴 Legacy Staff entity - conservée uniquement pour lecture, audit et migration.
 * NE PLUS UTILISER comme source d'autorité pour l'authentification ou les permissions.
 * Utiliser à la place: Identity + StaffMembership + MembershipRole.
 */
export class Staff {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public pour masquer l'ID numérique dans les réponses API
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  @Column({ length: 100, nullable: false })
  nom!: string;

  @Column({ length: 100, nullable: true })
  prenom?: string;

  // Alias pour compatibilité avec le code existant
  @Column({ length: 100, nullable: true })
  firstName?: string;

  @Column({ length: 100, nullable: true })
  lastName?: string;

  @Column({ length: 150, nullable: false })
  email!: string;

  @Column({ length: 255, nullable: false })
  password!: string;

  @Column({
    type: 'varchar',
    length: 20,
    enum: StaffRole,
    default: StaffRole.MEDECIN,
  })
  role!: StaffRole;

  @ManyToOne(() => User, (user) => user.staff, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  user!: User;

  // Nouveaux champs professionnels
  @Column({ length: 30, nullable: false })
  telephone!: string;

  @Column({ length: 150, nullable: false })
  positionTitle!: string;

  @Column({ length: 100, nullable: false })
  matricule!: string;

  @Column({ nullable: true })
  departmentId?: number;

  @ManyToOne(() => Department, { nullable: true })
  department?: Department;

  @Column({ length: 255, nullable: true })
  photoUrl?: string;

  @Column({ length: 150, nullable: true })
  speciality?: string;

  @Column({ length: 100, nullable: true })
  numeroOrdre?: string;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'boolean', default: false })
  isDeleted!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastLoginAt?: Date;

  @Column({ type: 'text', nullable: true })
  notes?: string; // Notes administratives

  // ✅ NOUVEAUX CHAMPS pour gestion email et mot de passe
  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified?: boolean; // Vérification email optionnelle (pas obligatoire)

  @Column({
    name: 'reset_password_token',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  resetPasswordToken?: string; // Token de réinitialisation mot de passe

  @Column({ name: 'reset_password_expires', type: 'timestamp', nullable: true })
  resetPasswordExpires?: Date; // Expiration du token de réinitialisation

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Méthodes utilitaires
  canManageStaff(): boolean {
    return this.role === StaffRole.ADMIN_LOCAL;
  }

  canAccessPatientData(): boolean {
    return [
      StaffRole.MEDECIN,
      StaffRole.INFIRMIER,
      StaffRole.PHARMACIEN,
      StaffRole.ADMIN_LOCAL,
    ].includes(this.role);
  }

  canPrescribe(): boolean {
    return this.role === StaffRole.MEDECIN;
  }

  canDispense(): boolean {
    return [
      StaffRole.PHARMACIEN,
      StaffRole.INFIRMIER,
      StaffRole.ADMIN_LOCAL,
    ].includes(this.role);
  }

  canManageStock(): boolean {
    return [
      StaffRole.PHARMACIEN,
      StaffRole.ADMIN_LOCAL,
      StaffRole.SECRETAIRE,
    ].includes(this.role);
  }

  getDisplayName(): string {
    return this.prenom ? `${this.prenom} ${this.nom}` : this.nom;
  }

  // ✅ Génération automatique de l'UUID avant insertion
  @BeforeInsert()
  generatePublicId() {
    if (!this.publicId) {
      this.publicId = randomUUID();
    }
  }
}
