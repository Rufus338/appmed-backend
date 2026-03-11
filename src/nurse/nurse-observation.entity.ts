import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Check,
  JoinColumn,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum ObservationParameterType {
  TEMPERATURE = 'TEMPERATURE', // Température (°C)
  BLOOD_PRESSURE = 'BLOOD_PRESSURE', // Tension artérielle (mmHg)
  HEART_RATE = 'HEART_RATE', // Fréquence cardiaque (bpm)
  RESPIRATORY_RATE = 'RESPIRATORY_RATE', // Fréquence respiratoire (/min)
  OXYGEN_SATURATION = 'OXYGEN_SATURATION', // Saturation en oxygène (%)
  PAIN_SCALE = 'PAIN_SCALE', // Échelle de douleur (0-10)
  WEIGHT = 'WEIGHT', // Poids (kg)
  HEIGHT = 'HEIGHT', // Taille (cm)
  BLOOD_GLUCOSE = 'BLOOD_GLUCOSE', // Glycémie (mmol/L)
  URINE_OUTPUT = 'URINE_OUTPUT', // Diurèse (mL)
  CONSCIOUSNESS_LEVEL = 'CONSCIOUSNESS_LEVEL', // Niveau de conscience (Glasgow)
  SKIN_CONDITION = 'SKIN_CONDITION', // État de la peau
  MOBILITY = 'MOBILITY', // Mobilité
  APPETITE = 'APPETITE', // Appétit
  SLEEP = 'SLEEP', // Sommeil
  HYDRATION = 'HYDRATION', // État d'hydratation
  BREATHING = 'BREATHING', // Qualité de la respiration
  CIRCULATION = 'CIRCULATION', // Circulation sanguine
  NEUROLOGICAL = 'NEUROLOGICAL', // État neurologique
  VITAL_SIGNS = 'VITAL_SIGNS', // Signes vitaux généraux
  OTHER = 'OTHER', // Autre
}

export enum ObservationSeverity {
  NORMAL = 'NORMAL', // Normal
  MILD = 'MILD', // Léger
  MODERATE = 'MODERATE', // Modéré
  SEVERE = 'SEVERE', // Sévère
  CRITICAL = 'CRITICAL', // Critique
}

@Entity('nurse_observations')
@Index('IDX_NURSE_OBS_PATIENT', ['patient'])
@Index('IDX_NURSE_OBS_NURSE_MEMBERSHIP', ['nurseMembership'])
@Index('IDX_NURSE_OBS_PARAMETER', ['parametre'])
@Index('IDX_NURSE_OBS_DATE_TIME', ['dateTime'])
@Index('IDX_NURSE_OBS_ABNORMAL', ['isAbnormal'])
@Index('IDX_NURSE_OBS_SEVERITY', ['severity'])
@Index('IDX_NURSE_OBS_PATIENT_PARAM', ['patient', 'parametre'])
@Index('IDX_NURSE_OBS_PATIENT_DATE', ['patient', 'dateTime'])
@Check(
  'CHK_NURSE_OBS_PAIN_SCALE',
  '"parametre" != \'PAIN_SCALE\' OR ("valeur"::numeric >= 0 AND "valeur"::numeric <= 10)',
)
@Check(
  'CHK_NURSE_OBS_TEMPERATURE',
  '"parametre" != \'TEMPERATURE\' OR ("valeur"::numeric >= 30 AND "valeur"::numeric <= 45)',
)
@Check(
  'CHK_NURSE_OBS_HEART_RATE',
  '"parametre" != \'HEART_RATE\' OR ("valeur"::numeric >= 30 AND "valeur"::numeric <= 250)',
)
@Check(
  'CHK_NURSE_OBS_OXYGEN_SAT',
  '"parametre" != \'OXYGEN_SATURATION\' OR ("valeur"::numeric >= 70 AND "valeur"::numeric <= 100)',
)
export class NurseObservation {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer', name: 'patient_id' })
  patientId!: number;

  @Column({ type: 'uuid', name: 'nurse_membership_id' })
  nurseMembershipId!: string;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @ManyToOne(() => StaffMembership, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'nurse_membership_id' })
  nurseMembership!: StaffMembership; // Infirmier qui fait l'observation

  @Column({
    type: 'varchar',
    length: 50,
    enum: ObservationParameterType,
  })
  parametre!: ObservationParameterType;

  @Column({ type: 'varchar', length: 255 })
  valeur!: string; // Valeur observée

  @Column({ type: 'varchar', length: 20, nullable: true })
  unite?: string; // Unité de mesure

  @Column({ type: 'timestamp' })
  dateTime!: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  methodeMessure?: string; // Méthode de mesure utilisée

  @Column({ type: 'varchar', length: 100, nullable: true })
  equipementUtilise?: string; // Équipement de mesure utilisé

  @Column({ type: 'text', nullable: true })
  commentaires?: string;

  @Column({ type: 'boolean', default: false })
  isAbnormal!: boolean; // Valeur anormale

  @Column({
    type: 'varchar',
    length: 20,
    enum: ObservationSeverity,
    default: ObservationSeverity.NORMAL,
  })
  severity!: ObservationSeverity; // Sévérité de l'anomalie

  @Column({ type: 'varchar', length: 100, nullable: true })
  valeurReference?: string; // Valeurs de référence normales

  @Column({ type: 'text', nullable: true })
  actionsEntreprises?: string; // Actions entreprises si valeur anormale

  @Column({ type: 'boolean', default: false })
  needsAlert!: boolean; // Nécessite une alerte médicale

  @Column({ type: 'timestamp', nullable: true })
  alertSentAt?: Date; // Date d'envoi de l'alerte

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'alert_sent_to_membership_id' })
  alertSentToMembership?: StaffMembership; // Médecin alerté (membership)

  @Column({ type: 'uuid', name: 'alert_sent_to_membership_id', nullable: true })
  alertSentToMembershipId?: string;

  @Column({ type: 'boolean', default: false })
  isValidated!: boolean; // Observation validée par un médecin

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'validated_by_membership_id' })
  validatedByMembership?: StaffMembership; // Médecin validateur (membership)

  @Column({ type: 'uuid', name: 'validated_by_membership_id', nullable: true })
  validatedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date; // Date de validation

  @Column({ type: 'varchar', length: 100, nullable: true })
  contexteMesure?: string; // Contexte de la mesure (repos, effort, etc.)

  @Column({ type: 'json', nullable: true })
  metaData?: any; // Données additionnelles (format JSON)

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
