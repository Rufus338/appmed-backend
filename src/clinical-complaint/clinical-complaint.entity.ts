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
import { CataloguePlainte } from '../catalogue-plainte/catalogue-plainte.entity';
import { DiagnosisEncounterType } from '../clinical-diagnosis/enums/clinical-diagnosis.enums';
import {
  ComplaintMappingStatus,
  ComplaintNature,
  ComplaintStatus,
} from './enums/clinical-complaint.enums';

/**
 * 💬 Plainte / symptôme / signe observé, rattaché à un hôpital.
 *
 * Pas de versioning complet (contrairement aux diagnostics) : l'historique est
 * assuré par la suppression logique (`deletedAt`). Le texte d'origine
 * (`origin`) n'est jamais supprimé.
 */
@Entity('clinical_complaint')
@Index('IDX_CLINICAL_COMPLAINT_TENANT_PATIENT', ['tenantId', 'patientId'])
@Index('IDX_CLINICAL_COMPLAINT_TENANT_ENCOUNTER', [
  'tenantId',
  'encounterType',
  'encounterId',
])
@Index('IDX_CLINICAL_COMPLAINT_TENANT_NATURE', ['tenantId', 'nature'])
@Index('IDX_CLINICAL_COMPLAINT_TENANT_DICT', ['tenantId', 'dictionaryId'])
@Index('IDX_CLINICAL_COMPLAINT_REVIEW', ['mappingStatus'], {
  where: "\"mappingStatus\" IN ('AUTO_FUZZY','UNMAPPED')",
})
@Index(
  'UQ_CLINICAL_COMPLAINT_CURRENT',
  ['tenantId', 'encounterType', 'encounterId', 'normalizedKey', 'nature'],
  {
    unique: true,
    where: '"deletedAt" IS NULL',
  },
)
export class ClinicalComplaint {
  @PrimaryGeneratedColumn()
  id!: number;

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

  /** Entrée du catalogue des plaintes (global ou locale). */
  @ManyToOne(() => CataloguePlainte, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dictionaryId' })
  dictionary?: CataloguePlainte | null;

  @Column({ type: 'int', name: 'dictionaryId', nullable: true })
  dictionaryId?: number | null;

  @Column({
    type: 'enum',
    enum: ComplaintNature,
    enumName: 'complaint_nature_enum',
    default: ComplaintNature.PLAINTE,
  })
  nature!: ComplaintNature;

  @Column({ type: 'varchar', length: 255 })
  label!: string;

  @Column({ type: 'varchar', length: 255, name: 'normalizedKey' })
  normalizedKey!: string;

  /** ⚠️ Texte brut saisi (jamais réécrit). */
  @Column({ type: 'text', nullable: true })
  origin?: string | null;

  @Column({
    type: 'enum',
    enum: ComplaintMappingStatus,
    enumName: 'complaint_mapping_status_enum',
  })
  mappingStatus!: ComplaintMappingStatus;

  @Column({ type: 'smallint', nullable: true })
  confidence?: number | null;

  @Column({
    type: 'enum',
    enum: ComplaintStatus,
    enumName: 'complaint_status_enum',
    default: ComplaintStatus.ACTIVE,
  })
  status!: ComplaintStatus;

  @Column({ type: 'uuid', nullable: true, name: 'createdByMembershipId' })
  createdByMembershipId?: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'backfillRunId' })
  backfillRunId?: string | null;

  @CreateDateColumn({ name: 'createdAt' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updatedAt' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deletedAt' })
  deletedAt?: Date | null;
}
