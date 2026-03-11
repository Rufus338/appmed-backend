import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';

@Entity()
export class DossierMedical {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  patient!: Patient;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user!: User; // Créateur du dossier

  /** 📌 Type de source (Consultation, Examen, etc.) */
  @Index('idx_dossiermedical_typesource') // Index manuel
  @Column({ type: 'varchar', length: 50 })
  typeSource!: string;

  /** 📌 Provenance exacte (ex: Consultation: Dr. Mutombo ou Examen: Scanner) */
  @Column({ type: 'text' })
  source!: string;

  /** 🧠 Résumé clinique ou synthèse IA validée */
  @Column({ type: 'text' })
  resume!: string;

  /** 🩺 Prise en charge validée */
  @Column({ type: 'text', nullable: true })
  priseEnCharge?: string;

  /** 💊 Ordonnance validée */
  @Column({ type: 'simple-json', nullable: true, default: null })
  ordonnance?: {
    nom: string;
    forme: string;
    dose: string;
    frequence: string;
    duree: string;
  }[];

  /** ✅ Diagnostics validés */
  @Column({ type: 'text', array: true, nullable: true })
  diagnosticsConfirmes?: string[];

  /** 🧪 Examens significatifs */
  @Column({ type: 'text', array: true, nullable: true })
  examensSignificatifs?: string[];

  /** 📂 Archivage logique */
  @Column({ type: 'boolean', default: false })
  isArchived!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
