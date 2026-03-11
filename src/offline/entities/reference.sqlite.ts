// 📁 src/offline/entities/reference.sqlite.ts
// Entités SQLite pour Staff, Department et DossierMedical (Cache - Lecture Seule)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StaffRole } from '../../staff/staff.entity';

// ================================
// 👤 Staff SQLite (Cache - Lecture Seule)
// ================================

@Entity('staff_reference_cache')
@Index('IDX_STAFF_REF_CACHE_USER', ['userId'])
@Index('IDX_STAFF_REF_CACHE_ROLE', ['role'])
@Index('IDX_STAFF_REF_CACHE_DEPARTMENT', ['departmentId'])
export class StaffReferenceCache {
  @PrimaryColumn()
  id!: number;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'varchar', length: 150 })
  email!: string;

  @Column({ name: 'first_name', type: 'varchar', length: 100, nullable: true })
  firstName?: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100, nullable: true })
  lastName?: string;

  @Column({ name: 'display_name', type: 'varchar', length: 200, nullable: true })
  displayName?: string;

  @Column({ type: 'varchar', length: 50 })
  role!: StaffRole;

  @Column({ type: 'varchar', length: 100, nullable: true })
  speciality?: string;

  @Column({ name: 'department_id', nullable: true })
  departmentId?: number;

  @Column({ name: 'department_name', type: 'varchar', length: 100, nullable: true })
  departmentName?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone?: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

// ================================
// 🏥 Department SQLite (Cache - Lecture Seule)
// ================================

@Entity('department_reference_cache')
@Index('IDX_DEPARTMENT_CACHE_USER', ['userId'])
export class DepartmentReferenceCache {
  @PrimaryColumn()
  id!: number;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  type?: string;

  @Column({ name: 'head_doctor_id', nullable: true })
  headDoctorId?: number;

  @Column({ name: 'head_doctor_name', type: 'varchar', length: 100, nullable: true })
  headDoctorName?: string;

  @Column({ name: 'bed_capacity', type: 'int', nullable: true })
  bedCapacity?: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

// ================================
// 📁 DossierMedical SQLite (Généré à la volée)
// ================================

@Entity('dossier_medical_cache')
@Index('IDX_DOSSIER_CACHE_PATIENT', ['patientId'])
@Index('IDX_DOSSIER_CACHE_USER', ['userId'])
export class DossierMedicalCache {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'patient_id' })
  patientId!: string;

  @Column({ name: 'patient_name', type: 'varchar', length: 150 })
  patientName!: string;

  /** Résumé du dossier médical en JSON */
  @Column({ type: 'text', nullable: true })
  summary?: string;

  /** Dernières consultations en JSON */
  @Column({ name: 'recent_consultations', type: 'text', nullable: true })
  recentConsultations?: string;

  /** Dernières ordonnances en JSON */
  @Column({ name: 'recent_ordonnances', type: 'text', nullable: true })
  recentOrdonnances?: string;

  /** Derniers examens en JSON */
  @Column({ name: 'recent_examens', type: 'text', nullable: true })
  recentExamens?: string;

  /** Antécédents en JSON */
  @Column({ type: 'text', nullable: true })
  antecedents?: string;

  /** Allergies en JSON */
  @Column({ type: 'text', nullable: true })
  allergies?: string;

  /** Traitements en cours en JSON */
  @Column({ name: 'active_treatments', type: 'text', nullable: true })
  activeTreatments?: string;

  @Column({ name: 'last_consultation_date', type: 'datetime', nullable: true })
  lastConsultationDate?: Date;

  @Column({ name: 'total_consultations', type: 'int', default: 0 })
  totalConsultations!: number;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

