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

/** Provenance d'une entrée du référentiel diagnostique. */
export enum DiagnosisDictionarySource {
  MANUAL = 'MANUAL',
  CIM10_IMPORT = 'CIM10_IMPORT',
  SEED = 'SEED',
  AI_SUGGESTED = 'AI_SUGGESTED',
}

/**
 * 🧾 Référentiel des diagnostics (hybride global + structure).
 *
 * Modèle copy-on-write identique à `catalogue_plainte` :
 * - `userId = NULL` → entrée système/globale partagée par tous les hôpitaux.
 * - `userId = <id>` → entrée propre à une structure, qui l'emporte à code égal.
 *
 * ⚠️ Le référentiel peut être global ; l'observation clinique
 * (`clinical_diagnosis`) ne l'est jamais.
 */
@Entity('diagnosis_dictionary')
@Index('IDX_DIAGNOSIS_DICT_TENANT_ACTIVE', ['userId', 'isActive'])
@Index('IDX_DIAGNOSIS_DICT_ACTIVE_CATEGORIE', ['isActive', 'categorie'])
@Index('IDX_DIAGNOSIS_DICT_CIM10_PARENT', ['cim10Parent'])
@Index(
  'UQ_DIAGNOSIS_DICT_GLOBAL_CODE',
  ['code'],
  { unique: true, where: '"userId" IS NULL AND code IS NOT NULL' },
)
// ⚠️ Un code CIM-10 n'est PAS unique par libellé (plusieurs libellés/synonymes
// peuvent partager le même code, ex: paludisme simple et falciparum → B50.9).
// On indexe donc sans contrainte d'unicité, au niveau global comme local.
@Index(
  'IDX_DIAGNOSIS_DICT_GLOBAL_CIM10',
  ['cim10Code'],
  { where: '"userId" IS NULL AND "cim10Code" IS NOT NULL' },
)
@Index(
  'UQ_DIAGNOSIS_DICT_LOCAL_LABEL',
  ['userId', 'labelNormalise'],
  { unique: true, where: '"userId" IS NOT NULL' },
)
@Index(
  'IDX_DIAGNOSIS_DICT_LOCAL_CIM10',
  ['userId', 'cim10Code'],
  { where: '"userId" IS NOT NULL AND "cim10Code" IS NOT NULL' },
)
export class DiagnosisDictionary {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Code mnémonique stable (ex: PALUDISME, HTA). */
  @Column({ type: 'varchar', length: 80, nullable: true })
  code?: string | null;

  /** Code CIM-10 (ex: B50.9). Nullable : beaucoup d'entrées locales n'en ont pas. */
  @Column({ type: 'varchar', length: 10, nullable: true, name: 'cim10Code' })
  cim10Code?: string | null;

  /** Code parent CIM-10 (ex: B50) pour agréger par famille sans table de hiérarchie. */
  @Column({ type: 'varchar', length: 10, nullable: true, name: 'cim10Parent' })
  cim10Parent?: string | null;

  /** Libellé canonique affiché. */
  @Column({ type: 'varchar', length: 255 })
  label!: string;

  /** Libellé normalisé (minuscules sans accents) pour la déduplication exacte. */
  @Column({ type: 'varchar', length: 255, name: 'labelNormalise' })
  labelNormalise!: string;

  /** Synonymes / variantes d'écriture. */
  @Column({ type: 'jsonb', nullable: true })
  synonymes?: string[] | null;

  /** Regroupement clinique (chapitre CIM-10 ou catégorie locale). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  categorie?: string | null;

  /** Maladie chronique (analyses chronique vs aiguë). */
  @Column({ type: 'boolean', default: false, name: 'estChronique' })
  estChronique!: boolean;

  /** Maladie à déclaration/surveillance (alertes épidémiologiques). */
  @Column({ type: 'boolean', default: false, name: 'estSurveillance' })
  estSurveillance!: boolean;

  /** Index de recherche normalisé (label + synonymes + catégorie + code CIM-10). */
  @Column({ type: 'text', name: 'searchIndex' })
  searchIndex!: string;

  /** Désactivation logique — référentiel jamais supprimé physiquement. */
  @Column({ type: 'boolean', default: true, name: 'isActive' })
  isActive!: boolean;

  /** true = entrée globale fournie par MediQora (non supprimable par une structure). */
  @Column({ type: 'boolean', default: false, name: 'isSystem' })
  isSystem!: boolean;

  @Column({ type: 'int', default: 0 })
  ordre!: number;

  /** Compteur d'utilisation (ranking des suggestions). */
  @Column({ type: 'int', default: 0, name: 'usageCount' })
  usageCount!: number;

  /** Version du référentiel (ex: CIM10-2019-FR) pour la traçabilité scientifique. */
  @Column({ type: 'varchar', length: 50, nullable: true, name: 'referenceVersion' })
  referenceVersion?: string | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: DiagnosisDictionarySource.MANUAL,
  })
  source!: DiagnosisDictionarySource;

  /** Structure propriétaire : NULL = entrée globale/système. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number | null;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;
}
