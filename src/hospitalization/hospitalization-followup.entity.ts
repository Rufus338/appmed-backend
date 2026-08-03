import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Hospitalization } from './hospitalization.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

export enum FollowUpType {
  ROUTINE = 'ROUTINE',                // Vérification routinière
  MEDICATION = 'MEDICATION',          // Administration de médicaments
  CARE = 'CARE',                      // Soins infirmiers
  VITAL_SIGNS = 'VITAL_SIGNS',        // Prise de constantes
  OBSERVATION = 'OBSERVATION',        // Observation spéciale
  URGENT_INTERVENTION = 'URGENT_INTERVENTION', // Intervention urgente
}

@Entity('hospitalization_followup')
@Index('IDX_FOLLOWUP_HOSPITALIZATION_ID', ['hospitalization'])
@Index('IDX_FOLLOWUP_STAFF_MEMBERSHIP_ID', ['staffMembershipId'])
@Index('IDX_FOLLOWUP_DATETIME', ['dateTime'])
@Index('IDX_FOLLOWUP_TYPE', ['type'])
export class HospitalizationFollowUp {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Hospitalization, { onDelete: 'CASCADE', nullable: false })
  hospitalization!: Hospitalization;

  @ManyToOne(() => StaffMembership, { nullable: false })
  staffMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'staffMembershipId', nullable: false })
  staffMembershipId!: string;

  @Column({ type: 'timestamp', nullable: true })
  dateTime?: Date;

  @Column({
    type: 'varchar',
    length: 50,
    enum: FollowUpType,
    default: FollowUpType.ROUTINE,
    nullable: true,
  })
  type?: FollowUpType;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  // ========================================
  // SECTION SOAP (v6.0)
  // ========================================
  @Column({ type: 'simple-json', nullable: true })
  soap?: {
    subjectif?: {
      resumeCas?: string;
      motifActuel?: string;
      plaintePrincipale?: string;
      symptomesRapportes?: string;
    };
    objectif?: {
      etatGeneral?: string;
      signesVitaux?: Record<string, any>;
      examenPhysique?: {
        teteEtCou?: string;
        thorax?: string;
        abdomen?: string;
        membresSuperieurs?: string;
        membresInferieurs?: string;
        neurologique?: string;
        particularites?: string;
      };
    };
    appreciation?: {
      evolution?: 'FAVORABLE' | 'STATIONNAIRE' | 'DEFAVORABLE';
      diagnostics?: Array<{
        libelle: string;
        type: 'PRINCIPAL' | 'ASSOCIE' | 'COMPLICATION';
      }>;
      commentaireClinique?: string;
    };
    programme?: {
      actions?: Array<{
        type: 'EXAMEN_BIOLOGIQUE' | 'IMAGERIE' | 'ORDONNANCE' | 'ACTE_INFIRMIER' | 'INTERVENTION' | 'SORTIE_PREVUE' | 'TRANSFERT' | 'AUTRE';
        libelle: string;
        datePrevue?: string | null;
        statut: 'PLANIFIE' | 'EN_COURS' | 'REALISE' | 'ANNULE';
      }>;
    };
  };

  // Constantes vitales (legacy — conservées en fallback, migrées vers soap.objectif.signesVitaux)
  @Column({ type: 'float', nullable: true })
  temperature?: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  bloodPressure?: string;

  @Column({ type: 'int', nullable: true })
  heartRate?: number;

  @Column({ type: 'int', nullable: true })
  respiratoryRate?: number;

  @Column({ type: 'float', nullable: true })
  oxygenSaturation?: number;

  @Column({ type: 'float', nullable: true })
  glucoseLevel?: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  painLevel?: string;

  // Administration de médicaments
  @Column({ type: 'text', nullable: true })
  medicationAdministered?: string;

  @Column({ type: 'text', nullable: true })
  medicationNotes?: string;

  // Soins prodigués
  @Column({ type: 'text', nullable: true })
  careProvided?: string;

  @Column({ type: 'text', nullable: true })
  careNotes?: string;

  // État du patient
  @Column({ type: 'text', nullable: true })
  patientState?: string;

  @Column({ type: 'boolean', default: false })
  alertDoctor!: boolean;

  @Column({ type: 'text', nullable: true })
  alertReason?: string;

  // ========================================
  // SECTION ANALYSE IA
  // ========================================
  @Column({ type: 'simple-json', nullable: true })
  analyseIA?: {
    synthese: string;
    evaluation: {
      gravite: 'FAIBLE' | 'MODEREE' | 'ELEVEE' | 'CRITIQUE';
      urgence: 'AUCUNE' | 'FAIBLE' | 'MODEREE' | 'ELEVEE';
      evolution: 'AMELIORATION' | 'STABLE' | 'DETERIORATION' | 'CRITIQUE';
      tendance?: string;
    };
    recommandations: string[];
    alertes: string[];
    examensRecommandes?: string[];
    surveillanceParticuliere?: string[];
    contexteHistorique?: string;
  };

  // ========================================
  // SECTION RELATIONS
  // ========================================
  @OneToMany(() => Examen, (examen) => examen.hospitalizationFollowUp)
  examens!: Examen[];

  @OneToMany(() => Ordonnance, (ordonnance) => ordonnance.hospitalizationFollowUp)
  ordonnances!: Ordonnance[];

  // ========================================
  // SECTION SÉCURITÉ CRÉATEUR-ONLY
  // ========================================
  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
} 