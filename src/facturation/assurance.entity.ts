import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Facture } from './facture.entity';

@Entity('assurance')
@Index('IDX_assurance_user', ['user'])
export class Assurance {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ length: 200, nullable: false })
  nom!: string;

  @Column({ length: 100, nullable: true })
  numeroContrat?: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxPriseEnCharge!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @OneToMany(() => Facture, (facture) => facture.assurance)
  factures!: Facture[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

