import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../user/user.entity';
import { ProtocolItem } from './protocol-item.entity';

/**
 * 💊 Protocole thérapeutique (modèle de prescription).
 *
 * - `userId = NULL` → protocole système/global disponible comme modèle.
 * - `userId = <id>` → protocole propre à une structure (l'emporte à code égal).
 *
 * ⚠️ Un protocole n'est JAMAIS une prescription automatique : il sert
 * uniquement à préremplir une ordonnance que le prescripteur contrôle.
 */
@Entity('treatment_protocol')
@Index('IDX_treatment_protocol_tenant_active', ['userId', 'isActive'])
@Index('IDX_treatment_protocol_categorie', ['categorie'])
@Index('IDX_treatment_protocol_systeme', ['isSystem', 'isActive'])
@Index('UQ_treatment_protocol_global_code', ['code'], {
  unique: true,
  where: '"userId" IS NULL AND code IS NOT NULL',
})
@Index('UQ_treatment_protocol_structure_nom', ['userId', 'nomNormalise'], {
  unique: true,
  where: '"userId" IS NOT NULL',
})
export class TreatmentProtocol {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Code stable optionnel (ex: PALUDISME_SIMPLE). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  code?: string | null;

  @Column({ type: 'varchar', length: 255 })
  nom!: string;

  /** Nom normalisé (minuscules sans accents) : garantit l'unicité par structure. */
  @Column({ type: 'varchar', length: 255, name: 'nom_normalise' })
  nomNormalise!: string;

  /** Indication / pathologie cible. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  indication?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  categorie?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  /** Version du protocole (incrémentée à chaque modification significative). */
  @Column({ type: 'int', default: 1 })
  version!: number;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive!: boolean;

  /** true = protocole système (non modifiable/supprimable par une structure). */
  @Column({ type: 'boolean', default: false, name: 'is_system' })
  isSystem!: boolean;

  /** Index de recherche normalisé (nom + indication + catégorie). */
  @Column({ type: 'text', name: 'search_index' })
  searchIndex!: string;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string | null;

  /** Structure propriétaire : NULL = protocole global/système. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number | null;

  @OneToMany(() => ProtocolItem, (item) => item.protocol, {
    cascade: true,
  })
  items!: ProtocolItem[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
