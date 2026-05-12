import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { ScoresCliniquesDto } from './dto/scores-cliniques.dto';
import { SignesVitauxDto } from './dto/signes-vitaux.dto';
// import { Hospitalization } from '../hospitalization/hospitalization.entity'; // Éviter la dépendance circulaire

export enum ConsultationOutcome {
  GUERISON = 'GUERISON',
  AMELIORATION = 'AMELIORATION',
  STABILISATION = 'STABILISATION',
  AGGRAVATION = 'AGGRAVATION',
  DECES = 'DECES',
  TRANSFERT = 'TRANSFERT',
  ABANDON = 'ABANDON',
}

export enum NiveauUrgence {
  NON_PRECISE = 'NON_PRECISE',
  FAIBLE = 'FAIBLE',
  MODEREE = 'MODEREE',
  ELEVEE = 'ELEVEE',
  CRITIQUE = 'CRITIQUE',
}

// ===== INTERFACE POUR L'ANALYSE IA (MODE CHAT) =====
export interface AnalyseIA {
  // Résumé structuré pour l'affichage compact
  resumeCas: string; // Résumé extrait de la réponse IA

  // Réponse complète en brut pour l'affichage chat
  reponseComplete?: string; // TOUTE la réponse brute de l'IA pour l'affichage chat

  // Sections complètes extraites (texte brut)
  diagnosticsComplets?: string | undefined;
  examensComplets?: string | undefined;
  ordonnanceComplete?: string | undefined;
  priseEnChargeComplete?: string | undefined;
  limitationsEtQualite?: string | undefined;
  scoreGraviteDetail?: string | undefined;

  // Métadonnées techniques minimales
  versionAlgorithme: string;
  dateAnalyse: Date | string;
  scoreConfiance: number;
  tempsAnalyse?: number;

  // Limitations simplifiées (optionnel)
  limitations?: {
    qualiteDonnees: 'EXCELLENTE' | 'BONNE' | 'MOYENNE' | 'LIMITEE';
    facteursBiais?: string[];
    recommandationsIA: string[];
    donneesManquantes?: string[];
  };
}

// ===== DTO UNIFIÉ POUR LES SIGNES VITAUX =====
// Utilise SignesVitauxDto du fichier dto/signes-vitaux.dto.ts

// ✅ PHASE 6: Indexes critiques ajoutés — FK non indexées = full-table scan sur chaque jointure
@Entity('consultation')
@Index('IDX_CONSULTATION_PATIENT_ID', ['patientId'])
@Index('IDX_CONSULTATION_USER_ID', ['userId'])
@Index('IDX_CONSULTATION_MEDECIN_MEMBERSHIP', ['medecinMembershipId'])
@Index('IDX_CONSULTATION_DEPARTMENT_ID', ['departmentId'])
@Index('IDX_CONSULTATION_STATUS', ['status'])
@Index('IDX_CONSULTATION_CREATED_AT', ['createdAt'])
@Index('IDX_CONSULTATION_PATIENT_STATUS', ['patientId', 'status'])
@Index('IDX_CONSULTATION_USER_CREATED', ['userId', 'createdAt'])
export class Consultation {
  @PrimaryGeneratedColumn()
  id!: number;

  // ========================================
  // SECTION IDENTIFIANTS
  // ========================================
  @ManyToOne(() => Patient, { nullable: true })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  @Column({ name: 'patientId', nullable: true })
  patientId?: number;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'medecinMembershipId' })
  medecin?: StaffMembership;

  @Column({ type: 'uuid', name: 'medecinMembershipId', nullable: true })
  medecinMembershipId?: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number;

  // ========================================
  // SECTION SÉCURITÉ CRÉATEUR-ONLY
  // ========================================
  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'createdByMembershipId' })
  createdByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: false })
  createdByMembershipId!: string;

  // ========================================
  // SECTION DÉPARTEMENT ET CONTEXTE
  // ========================================
  @ManyToOne(() => Department, { nullable: true })
  @JoinColumn({ name: 'departmentId' })
  department?: Department;

  @Column({ name: 'departmentId', nullable: true })
  departmentId?: number;

  // ========================================
  // SECTION ANAMNÈSE (fusion motif + plaintes)
  // ========================================
  @Column({ type: 'text', nullable: true })
  motifEtPlaintes?: string;

  @Column({ type: 'text', nullable: true })
  histoireMaladie?: string;

  @Column({ type: 'text', nullable: true })
  antecedents?: string;

  @Column({ type: 'text', nullable: true })
  complementAnamnese?: string;

  // ========================================
  // SECTION EXAMENS CLINIQUES UNIFIÉS
  // ========================================
  @Column({ type: 'text', nullable: true })
  etatGeneral?: string;

  @Column({ type: 'json', nullable: true })
  signesVitaux?: SignesVitauxDto; // ✅ Utilise le DTO unifié

  @Column({ type: 'text', nullable: true })
  teteEtCou?: string;

  @Column({ type: 'text', nullable: true })
  thorax?: string;

  @Column({ type: 'text', nullable: true })
  abdomen?: string;

  @Column({ type: 'text', nullable: true })
  membreSuperieur?: string;

  @Column({ type: 'text', nullable: true })
  membreInferieur?: string;

  @Column({ type: 'text', nullable: true })
  autresParticularites?: string;

  // ========================================
  // SECTION SCORES CLINIQUES UNIFIÉS
  // ========================================
  @Column({ type: 'json', nullable: true })
  scoresCliniques?: ScoresCliniquesDto; // ✅ Utilise le DTO unifié

  // ========================================
  // SECTION EXAMEN NEUROLOGIQUE COMPLET
  // ========================================
  @Column({ type: 'json', nullable: true })
  examenNeurologiqueComplet?: any;

  // ========================================
  // SECTION EXAMEN PSYCHIATRIQUE
  // ========================================
  @Column({ type: 'json', nullable: true })
  examenPsychiatrique?: any;

  // ========================================
  // SECTION ANALYSE IA (déplacé ici)
  // ========================================
  @Column({ type: 'json', nullable: true })
  analyseIA?: AnalyseIA;

  /** Nombre d'analyses IA réussies (max 2 autorisées). */
  @Column({ type: 'int', default: 0 })
  iaAnalysisCount!: number;

  // ========================================
  // SECTION ANALYSE CLINIQUE (après IA)
  // ========================================
  // ❌ SUPPRIMÉ : analyseClinique

  @Column({
    type: 'enum',
    enum: NiveauUrgence,
    default: NiveauUrgence.NON_PRECISE,
    nullable: true,
  })
  niveauUrgence?: NiveauUrgence;

  // ========================================
  // SECTION VALIDATION
  // ========================================
  @Column({ type: 'boolean', default: false })
  isValidated!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  dateValidation?: Date;

  @Column({ type: 'text', nullable: true })
  hypotheseDiagnostique?: string; // ✅ RENOMMÉ : diagnosticsConfirmes → hypotheseDiagnostique

  @Column({ type: 'text', nullable: true })
  priseEnCharge?: string; // ✅ RENOMMÉ : planTraitement → priseEnCharge

  @Column({ type: 'int', nullable: true })
  tempsConsultation?: number;

  // ========================================
  // SECTION MÉTRIQUES ET SUIVI
  // ========================================
  @Column({ type: 'json', nullable: true })
  metriquesQualite?: any;

  @Column({
    type: 'enum',
    enum: ConsultationOutcome,
    nullable: true,
  })
  outcome?: ConsultationOutcome;

  // ========================================
  // SECTION CHAMPS SUPPLÉMENTAIRES
  // ========================================
  // ❌ SUPPRIMÉ : examensSignificatifs

  @Column({
    type: 'varchar',
    length: 20,
    default: 'REGISTERED',
    nullable: true,
  })
  status?: string;

  /** Nombre de modifications effectuées (max 3 autorisées, uniquement par le créateur). */
  @Column({ type: 'int', default: 0 })
  updateCount!: number;

  @Column({ type: 'int', nullable: true })
  hospitalizationDepartmentId?: number;

  // ❌ SUPPRIMÉ : facteursBiologiques

  @Column({ type: 'text', nullable: true })
  suiviConsultation?: string;

  // ========================================
  // SECTION TIMESTAMPS
  // ========================================
  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // ========================================
  // SECTION RELATIONS
  // ========================================
  @OneToMany(() => Examen, (examen: Examen) => examen.consultation)
  examens!: Examen[];

  @OneToMany(
    () => Ordonnance,
    (ordonnance: Ordonnance) => ordonnance.consultation,
  )
  ordonnances!: Ordonnance[];

  @OneToMany(
    () => ActeChirurgical,
    (acte: ActeChirurgical) => acte.consultation,
  )
  actesChirurgicaux!: ActeChirurgical[];

  // ========================================
  // SECTION HOSPITALISATION
  // ========================================
  @OneToMany('Hospitalization', 'originConsultation')
  hospitalizations!: any[];
}
