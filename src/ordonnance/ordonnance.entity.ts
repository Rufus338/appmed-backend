import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Staff } from '../staff/staff.entity';

@Entity()
export class Ordonnance {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'jsonb' })
  medicaments!: {
    nom: string;
    forme: string;
    dose: string;
    frequence: string;
    duree: string;
  }[];

  @Column({ type: 'text', nullable: true })
  remarques?: string;

  @ManyToOne(() => Consultation, (consultation) => consultation.ordonnances, {
    onDelete: 'CASCADE',
  })
  consultation!: Consultation;

  @ManyToOne(() => Staff, { nullable: true, onDelete: 'SET NULL' })
  validatedBy?: Staff;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  commentaireValidation?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
