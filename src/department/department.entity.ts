import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToMany,
  JoinTable,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum DepartmentType {
  CONSULTATION = 'CONSULTATION',   // Département de consultation
  HOSPITALIZATION = 'HOSPITALIZATION', // Département d'hospitalisation
  BOTH = 'BOTH',                   // Les deux types
}

export enum DepartmentName {
  CONSULTATION_GENERALE = 'Consultation Générale',
  MEDECINE_INTERNE = 'Médecine Interne',
  PEDIATRIE = 'Pédiatrie',
  GYNECO_OBSTETRIQUE = 'Gynéco-Obstétrique',
  CHIRURGIE = 'Chirurgie',
  ORL = 'ORL',
  OPHTALMOLOGIE = 'Ophtalmologie',
  DERMATOLOGIE = 'Dermatologie',
  NEUROLOGIE = 'Neurologie',
  PSYCHIATRIE = 'Psychiatrie',
  ONCOLOGIE = 'Oncologie',
  ANESTHESIE = 'Anesthésie-Réanimation',
  STOMATOLOGIE = 'Stomatologie',
  DENTISTERIE = 'Dentisterie',
  KINESITHERAPIE = 'Kinésithérapie',
  URGENCES = 'Urgences',
  AUTRE = 'Autre',
}

@Entity('department')
@Index('IDX_DEPARTMENT_CODE', ['code'], { unique: true })
@Index('IDX_DEPARTMENT_NAME', ['name'])
@Index('IDX_DEPARTMENT_TYPE', ['type'])
export class Department {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 100 })
  name!: string;

  @Column({ length: 20, unique: true })
  code!: string;

  @Column({
    type: 'varchar',
    length: 20,
    enum: DepartmentType,
    default: DepartmentType.BOTH,
  })
  type!: DepartmentType;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'int', default: 0 })
  capacity!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  /**
   * Indique si le département dispose d'un bloc opératoire
   * Permet de créer des programmes de type BLOC_OPERATOIRE
   */
  @Column({ type: 'boolean', default: false, name: 'has_surgical_block' })
  hasSurgicalBlock!: boolean;

  @ManyToMany(() => StaffMembership)
  @JoinTable({
    name: 'department_staff',
    joinColumn: { name: 'department_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'staff_membership_id', referencedColumnName: 'id' },
  })
  staff!: StaffMembership[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
} 