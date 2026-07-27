import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany,
  CreateDateColumn, UpdateDateColumn, Index, JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@Entity('package_medical')
@Index('IDX_pkg_user', ['user'])
export class PackageMedical {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;
  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ length: 50 })
  code!: string;

  @Column({ length: 200 })
  libelle!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  categorie?: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  prixForfaitaire!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @OneToMany(() => PackageMedicalLigne, (ligne) => ligne.package, { cascade: true })
  lignes!: PackageMedicalLigne[];

  @CreateDateColumn()
  createdAt!: Date;
  @UpdateDateColumn()
  updatedAt!: Date;
}

@Entity('package_medical_ligne')
@Index('IDX_pkg_ligne_pkg', ['package'])
export class PackageMedicalLigne {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => PackageMedical, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'package_id' })
  package!: PackageMedical;
  @Column({ name: 'package_id' })
  packageId!: number;

  @Column({ type: 'varchar', length: 30 })
  type!: string;

  @Column({ length: 50, nullable: true })
  code?: string;

  @Column({ length: 200 })
  libelle!: string;

  @Column({ type: 'int', default: 1 })
  quantite!: number;

  @Column({ type: 'int', nullable: true })
  tarifId?: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  prixUnitaire!: number;

  @Column({ type: 'int', nullable: true })
  dureeEstimee?: number;

  @CreateDateColumn()
  createdAt!: Date;
}
