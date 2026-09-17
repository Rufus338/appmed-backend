import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  Index,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { DiagnosisDictionary } from '../diagnosis/diagnosis-dictionary.entity';
import { ClinicalCriticalityLevel } from '../clinical-context/enums/clinical-context.enums';
import {
  DiagnosisCertainty,
  DiagnosisClinicalStatus,
  DiagnosisEncounterType,
  DiagnosisMappingStatus,
  DiagnosisRecordStatus,
  DiagnosisRole,
  DiagnosisSourceType,
} from './enums/clinical-diagnosis.enums';

/**
 * 🩺 Fait diagnostic normalisé (append-only, versionné).
 *
 * Règle absolue : le texte clinique original (`origin`) n'est **jamais**
 * supprimé ni réécrit. Une ligne avec `dictionaryId = NULL` reste une donnée
 * exploitable (groupable par `normalizedKey`), simplement moins précise.
 *
 * Le `tenantId` est dénormalisé depuis le patient/la rencontre pour permettre
 * le filtrage et la RLS **sans jointure**.
 */
@Entity('clinical_diagnosis')
@Index('IDX_CLINICAL_DIAGNOSIS_TENANT_PATIENT_DATE', [
  'tenantId',
  'patientId',
  'diagnosedAt',
])
@Index('IDX_CLINICAL_DIAGNOSIS_TENANT_ENCOUNTER', [
  'tenantId',
  'encounterType',
  'encounterId',
])
@Index('IDX_CLINICAL_DIAGNOSIS_TENANT_CIM10_DATE', [
  'tenantId',
  'cim10Code',
  'diagnosedAt',
])
@Index('IDX_CLINICAL_DIAGNOSIS_TENANT_DICT_DATE', [
  'tenantId',
  'dictionaryId',
  'diagnosedAt',
])
@Index('IDX_CLINICAL_DIAGNOSIS_TENANT_DEPT_DATE', [
  'tenantId',
  'departmentId',
  'diagnosedAt',
])
@Index('IDX_CLINICAL_DIAGNOSIS_TENANT_ROLE_DATE', [
  'tenantId',
  'role',
  'certainty',
  'diagnosedAt',
])
@Index('IDX_CLINICAL_DIAGNOSIS_HOSPITALIZATION', ['hospitalizationId'])
@Index('IDX_CLINICAL_DIAGNOSIS_VERSION_GROUP', ['versionGroupId'])
@Index('IDX_CLINICAL_DIAGNOSIS_BACKFILL_RUN', ['backfillRunId'], {
  where: '"backfillRunId" IS NOT NULL',
})
@Index('IDX_CLINICAL_DIAGNOSIS_REVIEW', ['mappingStatus'], {
  where: "\"mappingStatus\" IN ('AUTO_FUZZY','UNMAPPED')",
})
@Index(
  'UQ_CLINICAL_DIAGNOSIS_CURRENT_CODE',
  ['tenantId', 'encounterType', 'encounterId', 'cim10Code', 'role'],
  {
    unique: true,
    where:
      '"deletedAt" IS NULL AND "cim10Code" IS NOT NULL AND "recordStatus" = \'CURRENT\'',
  },
)
export class ClinicalDiagnosis {
  @PrimaryGeneratedColumn()
  id!: number;

  /** Hôpital propriétaire — immuable, jamais fourni par le frontend. */
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tenantId' })
  tenant?: User;

  @Column({ type: 'int', name: 'tenantId' })
  tenantId!: number;

  @ManyToOne(() => Patient, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  @Column({ type: 'int', name: 'patientId' })
  patientId!: number;

  @Column({
    type: 'enum',
    enum: DiagnosisEncounterType,
    enumName: 'diagnosis_encounter_type_enum',
    name: 'encounterType',
  })
  encounterType!: DiagnosisEncounterType;

  @Column({ type: 'int', name: 'encounterId' })
  encounterId!: number;

  /** Séjour de rattachement (permet d'analyser la DMS par pathologie). */
  @ManyToOne(() => Hospitalization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hospitalizationId' })
  hospitalization?: Hospitalization | null;

  @Column({ type: 'int', name: 'hospitalizationId', nullable: true })
  hospitalizationId?: number | null;

  /** NULL = non mappé : aucune donnée n'est jamais perdue. */
  @ManyToOne(() => DiagnosisDictionary, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dictionaryId' })
  dictionary?: DiagnosisDictionary | null;

  @Column({ type: 'int', name: 'dictionaryId', nullable: true })
  dictionaryId?: number | null;

  /** Libellé figé au moment de l'enregistrement (protège des évolutions du référentiel). */
  @Column({ type: 'varchar', length: 255 })
  label!: string;

  /** Clé de regroupement de secours quand `dictionaryId` est NULL. */
  @Column({ type: 'varchar', length: 255, name: 'normalizedKey' })
  normalizedKey!: string;

  /** Copie figée du code CIM-10 au moment du diagnostic. */
  @Column({ type: 'varchar', length: 10, nullable: true, name: 'cim10Code' })
  cim10Code?: string | null;

  @Column({
    type: 'enum',
    enum: DiagnosisRole,
    enumName: 'diagnosis_role_enum',
    default: DiagnosisRole.PRINCIPAL,
  })
  role!: DiagnosisRole;

  @Column({
    type: 'enum',
    enum: DiagnosisCertainty,
    enumName: 'diagnosis_certainty_enum',
    default: DiagnosisCertainty.CONFIRMED,
  })
  certainty!: DiagnosisCertainty;

  @Column({
    type: 'enum',
    enum: DiagnosisClinicalStatus,
    enumName: 'diagnosis_clinical_status_enum',
    name: 'clinicalStatus',
    default: DiagnosisClinicalStatus.ACTIVE,
  })
  clinicalStatus!: DiagnosisClinicalStatus;

  @Column({
    type: 'enum',
    enum: DiagnosisRecordStatus,
    enumName: 'diagnosis_record_status_enum',
    name: 'recordStatus',
    default: DiagnosisRecordStatus.CURRENT,
  })
  recordStatus!: DiagnosisRecordStatus;

  /** Date de l'acte clinique : base de toutes les séries temporelles. */
  @Column({ type: 'timestamp', name: 'diagnosedAt' })
  diagnosedAt!: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'resolvedAt' })
  resolvedAt?: Date | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'departmentId' })
  department?: Department | null;

  @Column({ type: 'int', name: 'departmentId', nullable: true })
  departmentId?: number | null;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'practitionerMembershipId' })
  practitioner?: StaffMembership | null;

  @Column({ type: 'uuid', name: 'practitionerMembershipId', nullable: true })
  practitionerMembershipId?: string | null;

  @Column({
    type: 'enum',
    enum: ClinicalCriticalityLevel,
    enumName: 'diagnosis_criticality_enum',
    default: ClinicalCriticalityLevel.UNKNOWN,
  })
  criticality!: ClinicalCriticalityLevel;

  @Column({
    type: 'enum',
    enum: DiagnosisSourceType,
    enumName: 'diagnosis_source_type_enum',
    name: 'sourceType',
    default: DiagnosisSourceType.MANUAL,
  })
  sourceType!: DiagnosisSourceType;

  @Column({ type: 'varchar', length: 128, nullable: true, name: 'sourceId' })
  sourceId?: string | null;

  @Column({
    type: 'enum',
    enum: DiagnosisMappingStatus,
    enumName: 'diagnosis_mapping_status_enum',
    name: 'mappingStatus',
  })
  mappingStatus!: DiagnosisMappingStatus;

  /** Score de correspondance automatique/IA (0-100). */
  @Column({ type: 'smallint', nullable: true })
  confidence?: number | null;

  /** ⚠️ Texte brut d'origine saisi par le praticien. Jamais supprimé. */
  @Column({ type: 'text', nullable: true })
  origin?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  /** Regroupe les versions successives d'un même épisode diagnostique. */
  @Column({ type: 'uuid', nullable: true, name: 'versionGroupId' })
  versionGroupId?: string | null;

  @ManyToOne(() => ClinicalDiagnosis, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'supersedesDiagnosisId' })
  supersedesDiagnosis?: ClinicalDiagnosis | null;

  @Column({ type: 'int', nullable: true, name: 'supersedesDiagnosisId' })
  supersedesDiagnosisId?: number | null;

  /** Lot de backfill (permet un rollback ciblé). */
  @Column({ type: 'uuid', nullable: true, name: 'backfillRunId' })
  backfillRunId?: string | null;

  /** Évite la double écriture vers `dossier_medical`. */
  @Column({ type: 'boolean', default: false, name: 'isInjectedIntoDossier' })
  isInjectedIntoDossier!: boolean;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deletedAt' })
  deletedAt?: Date | null;

  /** Le diagnostic est-il exploitable par défaut dans les statistiques ? */
  isStatisticallyUsable(): boolean {
    return (
      this.recordStatus === DiagnosisRecordStatus.CURRENT &&
      (this.mappingStatus === DiagnosisMappingStatus.MANUAL_SELECTED ||
        this.mappingStatus === DiagnosisMappingStatus.AUTO_EXACT ||
        this.mappingStatus === DiagnosisMappingStatus.REVIEWED)
    );
  }
}
