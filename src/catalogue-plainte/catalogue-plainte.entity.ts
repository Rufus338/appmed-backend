import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../user/user.entity';
import { ComplaintNature } from '../clinical-complaint/enums/clinical-complaint.enums';

/**
 * 📋 Catalogue des plaintes / symptômes (aide à la saisie clinique).
 *
 * Modèle calqué sur `catalogue_acte` :
 * - `userId = NULL` → catalogue système/global partagé par toutes les structures.
 * - `userId = <id>` → catalogue propre à une structure (l'emporte sur le global à code égal).
 *
 * Le catalogue n'est JAMAIS une contrainte : le texte clinique libre reste
 * possible (motifEtPlaintes, histoireMaladie, SOAP.subjectif...).
 */
@Entity('catalogue_plainte')
@Index('IDX_catalogue_plainte_tenant_active', ['userId', 'isActive'])
@Index('IDX_catalogue_plainte_categorie', ['categorie'])
@Index('IDX_catalogue_plainte_systeme', ['isSystem', 'isActive'])
@Index('IDX_catalogue_plainte_nature_active', ['nature', 'isActive'])
@Index('UQ_catalogue_plainte_global_code', ['code'], {
  unique: true,
  where: '"userId" IS NULL AND code IS NOT NULL',
})
@Index('UQ_catalogue_plainte_structure_label', ['userId', 'labelNormalise'], {
  unique: true,
  where: '"userId" IS NOT NULL',
})
export class CataloguePlainte {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Code facultatif et stable (ex: CEPHALEE). */
  @Column({ type: 'varchar', length: 80, nullable: true })
  code?: string | null;

  /** Libellé affiché (ex: "Céphalée frontale"). */
  @Column({ type: 'varchar', length: 255 })
  label!: string;

  /** Libellé normalisé (minuscules sans accents) pour la déduplication. */
  @Column({ type: 'varchar', length: 255, name: 'label_normalise' })
  labelNormalise!: string;

  /** Synonymes / variantes d'écriture. */
  @Column({ type: 'jsonb', nullable: true })
  synonymes?: string[] | null;

  /** Catégorie clinique (ex: NEUROLOGIQUE, DIGESTIF...). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  categorie?: string | null;

  /**
   * Nature du concept : PLAINTE (ce que le patient rapporte), SYMPTOME
   * (manifestation clinique) ou SIGNE (constat objectivé). Défaut PLAINTE pour
   * ne pas modifier le comportement du catalogue historique.
   */
  @Column({
    type: 'enum',
    enum: ComplaintNature,
    enumName: 'complaint_nature_enum',
    default: ComplaintNature.PLAINTE,
  })
  nature!: ComplaintNature;

  /**
   * Index de recherche normalisé (label + synonymes + catégorie).
   * Indexé en GIN trigram (pg_trgm) pour une recherche %term% rapide.
   */
  @Column({ type: 'text', name: 'search_index' })
  searchIndex!: string;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive!: boolean;

  /** Ordre d'affichage (croissant). */
  @Column({ type: 'int', default: 0 })
  ordre!: number;

  /** Compteur d'utilisation (ranking des suggestions). */
  @Column({ type: 'int', default: 0, name: 'usage_count' })
  usageCount!: number;

  /** true = entrée fournie par le système (sensible, non supprimable par une structure). */
  @Column({ type: 'boolean', default: false, name: 'is_system' })
  isSystem!: boolean;

  /** Structure propriétaire : NULL = catalogue global/système. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number | null;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
