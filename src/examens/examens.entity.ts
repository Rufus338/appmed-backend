import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { Consultation } from './../consultation/consultation.entity';
import { Hospitalization } from './../hospitalization/hospitalization.entity';
import { HospitalizationFollowUp } from './../hospitalization/hospitalization-followup.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { ClinicalDiagnosis } from '../clinical-diagnosis/clinical-diagnosis.entity';

/**
 * Types d'examen simplifiés - 6 types principaux
 */
export enum ExamenType {
  BIOLOGIE = 'BIOLOGIE', // Biologie clinique
  IMAGERIE = 'IMAGERIE', // Radiologie, Scanner, IRM, Écho
  MICROBIOLOGIE = 'MICROBIOLOGIE', // Cultures, PCR, Sérologie
  CARDIO = 'CARDIO', // Cardiologie
  NEURO = 'NEURO', // Neurologie
  AUTRE = 'AUTRE', // Autres spécialités
}

/**
 * Natures d'examen étendues pour hôpital universitaire - 138 natures
 */
export enum ExamenNature {
  // ========================================
  // BIOLOGIE CLINIQUE (25 natures)
  // ========================================
  NFS = 'NFS', // Numération Formule Sanguine
  CRP = 'CRP', // Protéine C-Réactive
  GLUCOSE = 'GLUCOSE', // Glycémie
  CREATININE = 'CREATININE', // Créatinine
  ALAT = 'ALAT', // Transaminases
  ASAT = 'ASAT', // Transaminases
  BILI_T = 'BILI_T', // Bilirubine Totale
  CHOLESTEROL = 'CHOLESTEROL', // Cholestérol
  TRIGLYCERIDES = 'TRIGLYCERIDES', // Triglycérides
  TSH = 'TSH', // Hormone Thyroïdienne
  TROPONINE = 'TROPONINE', // Troponine
  BNP = 'BNP', // Peptide Natriurétique
  PSA = 'PSA', // Antigène Prostatique
  FERRITINE = 'FERRITINE', // Ferritine
  VITAMINE_D = 'VITAMINE_D', // Vitamine D

  // Nouvelles natures biologiques
  HEMOGLOBINE = 'HEMOGLOBINE', // Hémoglobine
  PLAQUETTES = 'PLAQUETTES', // Plaquettes
  LEUCOCYTES = 'LEUCOCYTES', // Leucocytes
  UREE = 'UREE', // Urée
  ACIDE_URIQUE = 'ACIDE_URIQUE', // Acide urique
  CALCIUM = 'CALCIUM', // Calcium
  PHOSPHORE = 'PHOSPHORE', // Phosphore
  MAGNESIUM = 'MAGNESIUM', // Magnésium
  SODIUM = 'SODIUM', // Sodium
  POTASSIUM = 'POTASSIUM', // Potassium
  CHLORURE = 'CHLORURE', // Chlorure
  VS = 'VS', // Vitesse de sédimentation
  WIDAL = 'WIDAL', // Test de Widal
  GOUTTE_EPAISSE = 'GOUTTE_EPAISSE', // Goutte épaisse

  // ========================================
  // IMAGERIE MÉDICALE (20 natures)
  // ========================================
  RADIO_THORAX = 'RADIO_THORAX', // Radiographie Thorax
  RADIO_ABDOMEN = 'RADIO_ABDOMEN', // Radiographie Abdomen
  SCANNER_CEREBRAL = 'SCANNER_CEREBRAL', // Scanner Cérébral
  SCANNER_THORAX = 'SCANNER_THORAX', // Scanner Thorax
  IRM_CEREBRALE = 'IRM_CEREBRALE', // IRM Cérébrale
  ECHO_ABDOMINALE = 'ECHO_ABDOMINALE', // Échographie Abdominale
  ECHO_CARDIAQUE = 'ECHO_CARDIAQUE', // Échographie Cardiaque
  MAMMOGRAPHIE = 'MAMMOGRAPHIE', // Mammographie

  // Nouvelles natures d'imagerie
  SCANNER_ABDOMEN = 'SCANNER_ABDOMEN', // Scanner Abdomen
  SCANNER_PELVIEN = 'SCANNER_PELVIEN', // Scanner Pelvien
  IRM_CARDIAQUE = 'IRM_CARDIAQUE', // IRM Cardiaque
  IRM_ABDOMINALE = 'IRM_ABDOMINALE', // IRM Abdominale
  IRM_COLONNE = 'IRM_COLONNE', // IRM Colonne vertébrale
  ECHO_THYROIDIENNE = 'ECHO_THYROIDIENNE', // Écho Thyroïdienne
  ECHO_VASCULAIRE = 'ECHO_VASCULAIRE', // Écho Vasculaire
  ECHO_OBSTETRICALE = 'ECHO_OBSTETRICALE', // Écho Obstétricale
  RADIO_COLONNE = 'RADIO_COLONNE', // Radio Colonne
  RADIO_MEMBRES = 'RADIO_MEMBRES', // Radio Membres
  RADIO_CRANE = 'RADIO_CRANE', // Radio Crâne
  RADIO_SINUS = 'RADIO_SINUS', // Radio Sinus

  // ========================================
  // MICROBIOLOGIE (12 natures)
  // ========================================
  HEMOCULTURE = 'HEMOCULTURE', // Hémoculture
  URINOCULTURE = 'URINOCULTURE', // Urinoculture
  ANTIBIOGRAMME = 'ANTIBIOGRAMME', // Antibiogramme
  PCR = 'PCR', // PCR

  // Nouvelles natures microbiologiques
  CULTURE_URINE = 'CULTURE_URINE', // Culture d'urine
  CULTURE_EXPECTORATION = 'CULTURE_EXPECTORATION', // Culture d'expectoration
  CULTURE_LCR = 'CULTURE_LCR', // Culture LCR
  CULTURE_PLAIES = 'CULTURE_PLAIES', // Culture de plaies
  CULTURE_SANG = 'CULTURE_SANG', // Culture de sang
  CULTURE_SELLES = 'CULTURE_SELLES', // Culture de selles
  CULTURE_SECRETIONS = 'CULTURE_SECRETIONS', // Culture de sécrétions
  CULTURE_PUS = 'CULTURE_PUS', // Culture de pus
  ECBU = 'ECBU', // Examen cytobactériologique des urines

  // ========================================
  // CARDIOLOGIE (15 natures)
  // ========================================
  ECG = 'ECG', // Électrocardiogramme
  HOLTER = 'HOLTER', // Holter ECG

  // Nouvelles natures cardiologiques
  ETT = 'ETT', // Échographie trans-thoracique
  ETO = 'ETO', // Échographie trans-œsophagienne
  TEST_EFFORT = 'TEST_EFFORT', // Test d'effort
  HOLTER_TENSION = 'HOLTER_TENSION', // Holter tensionnel
  CORONAROGRAPHIE = 'CORONAROGRAPHIE', // Coronarographie
  ANGIOGRAPHIE = 'ANGIOGRAPHIE', // Angiographie
  SCINTIGRAPHIE_CARDIAQUE = 'SCINTIGRAPHIE_CARDIAQUE', // Scintigraphie cardiaque
  ECHOCARDIOGRAMME_STRESS = 'ECHOCARDIOGRAMME_STRESS', // Échocardiogramme de stress
  TEST_PHARMACOLOGIQUE = 'TEST_PHARMACOLOGIQUE', // Test pharmacologique
  CATHETERISME_CARDIAQUE = 'CATHETERISME_CARDIAQUE', // Cathétérisme cardiaque
  ABLATION = 'ABLATION', // Ablation
  POSE_STENT = 'POSE_STENT', // Pose de stent
  POSE_PACEMAKER = 'POSE_PACEMAKER', // Pose de pacemaker
  POSE_DEFIBRILLATEUR = 'POSE_DEFIBRILLATEUR', // Pose de défibrillateur

  // ========================================
  // NEUROLOGIE (12 natures)
  // ========================================
  EEG = 'EEG', // Électroencéphalogramme

  // Nouvelles natures neurologiques
  EMG = 'EMG', // Électromyographie
  PEV = 'PEV', // Potentiels évoqués visuels
  PEA = 'PEA', // Potentiels évoqués auditifs
  PES = 'PES', // Potentiels évoqués somesthésiques
  DOPPLER_TRANSCRANIEN = 'DOPPLER_TRANSCRANIEN', // Doppler transcrânien
  DOPPLER_CAROTIDIEN = 'DOPPLER_CAROTIDIEN', // Doppler carotidien
  DOPPLER_VERTEBRAL = 'DOPPLER_VERTEBRAL', // Doppler vertébral
  ANGIOGRAPHIE_CEREBRALE = 'ANGIOGRAPHIE_CEREBRALE', // Angiographie cérébrale
  PONCTION_LOMBAIRE = 'PONCTION_LOMBAIRE', // Ponction lombaire
  BIOPSIE_MUSCULAIRE = 'BIOPSIE_MUSCULAIRE', // Biopsie musculaire
  BIOPSIE_NERVEUSE = 'BIOPSIE_NERVEUSE', // Biopsie nerveuse

  // ========================================
  // ENDOSCOPIE (10 natures)
  // ========================================
  FOGD = 'FOGD', // Fibroscopie œso-gastro-duodénale
  COLOSCOPIE = 'COLOSCOPIE', // Coloscopie
  BRONCHOSCOPIE = 'BRONCHOSCOPIE', // Bronchoscopie

  // Nouvelles natures endoscopiques
  SIGMOIDOSCOPIE = 'SIGMOIDOSCOPIE', // Sigmoïdoscopie
  RECTOSCOPIE = 'RECTOSCOPIE', // Rectoscopie
  LARYNGOSCOPIE = 'LARYNGOSCOPIE', // Laryngoscopie
  RHINOSCOPIE = 'RHINOSCOPIE', // Rhinoscopie
  CYSTOSCOPIE = 'CYSTOSCOPIE', // Cystoscopie
  HYSTEROSCOPIE = 'HYSTEROSCOPIE', // Hystéroscopie
  LAPAROSCOPIE = 'LAPAROSCOPIE', // Laparoscopie

  // ========================================
  // MÉDECINE NUCLÉAIRE (8 natures)
  // ========================================
  SCINTIGRAPHIE_OSSEUSE = 'SCINTIGRAPHIE_OSSEUSE', // Scintigraphie osseuse
  SCINTIGRAPHIE_RENALE = 'SCINTIGRAPHIE_RENALE', // Scintigraphie rénale
  SCINTIGRAPHIE_THYROIDIENNE = 'SCINTIGRAPHIE_THYROIDIENNE', // Scintigraphie thyroïdienne
  SCINTIGRAPHIE_PULMONAIRE = 'SCINTIGRAPHIE_PULMONAIRE', // Scintigraphie pulmonaire
  PET_SCANNER = 'PET_SCANNER', // PET-Scanner
  SCINTIGRAPHIE_MYOCARDIQUE = 'SCINTIGRAPHIE_MYOCARDIQUE', // Scintigraphie myocardique
  SCINTIGRAPHIE_CEREBRALE = 'SCINTIGRAPHIE_CEREBRALE', // Scintigraphie cérébrale
  SCINTIGRAPHIE_HEPATIQUE = 'SCINTIGRAPHIE_HEPATIQUE', // Scintigraphie hépatique

  // ========================================
  // ANATOMOPATHOLOGIE (6 natures)
  // ========================================
  BIOPSIE = 'BIOPSIE', // Biopsie
  CYTOLOGIE = 'CYTOLOGIE', // Cytologie
  HISTOLOGIE = 'HISTOLOGIE', // Histologie
  IMMUNOHISTOCHIMIE = 'IMMUNOHISTOCHIMIE', // Immunohistochimie
  ANATOMIE_PATHOLOGIQUE = 'ANATOMIE_PATHOLOGIQUE', // Anatomie pathologique
  CYTOLOGIE_URINAIRE = 'CYTOLOGIE_URINAIRE', // Cytologie urinaire

  // ========================================
  // GÉNÉTIQUE (6 natures)
  // ========================================
  CARYOTYPE = 'CARYOTYPE', // Caryotype
  TEST_GENETIQUE = 'TEST_GENETIQUE', // Test génétique
  SEQUENCAGE_ADN = 'SEQUENCAGE_ADN', // Séquençage ADN
  PCR_QUANTITATIVE = 'PCR_QUANTITATIVE', // PCR quantitative
  FISH = 'FISH', // FISH (Fluorescence In Situ Hybridization)
  MICROARRAY = 'MICROARRAY', // Microarray

  // ========================================
  // IMMUNOLOGIE (8 natures)
  // ========================================
  TEST_ALLERGIE = 'TEST_ALLERGIE', // Test d'allergie
  AUTO_ANTICORPS = 'AUTO_ANTICORPS', // Auto-anticorps
  IMMUNOGLOBULINES = 'IMMUNOGLOBULINES', // Immunoglobulines
  COMPLEMENT = 'COMPLEMENT', // Complément
  TEST_CUTANE = 'TEST_CUTANE', // Test cutané
  TEST_PRICKS = 'TEST_PRICKS', // Test Pricks
  TEST_PATCH = 'TEST_PATCH', // Test Patch
  TEST_PROVOCATION = 'TEST_PROVOCATION', // Test de provocation

  // ========================================
  // ONCOLOGIE (6 natures)
  // ========================================
  MARQUEUR_TUMORAL = 'MARQUEUR_TUMORAL', // Marqueur tumoral
  CA_125 = 'CA_125', // CA-125
  CA_19_9 = 'CA_19_9', // CA-19-9
  CEA = 'CEA', // CEA
  AFP = 'AFP', // AFP
  PSA_LIBRE = 'PSA_LIBRE', // PSA libre

  // ========================================
  // AUTRES SPÉCIALITÉS (10 natures)
  // ========================================
  TEST_FERTILITE = 'TEST_FERTILITE', // Test de fertilité
  EXAMEN_OPHTALMOLOGIQUE = 'EXAMEN_OPHTALMOLOGIQUE', // Examen ophtalmologique
  EXAMEN_ORL = 'EXAMEN_ORL', // Examen ORL
  EXAMEN_DERMATOLOGIQUE = 'EXAMEN_DERMATOLOGIQUE', // Examen dermatologique
  EXAMEN_GYNECOLOGIQUE = 'EXAMEN_GYNECOLOGIQUE', // Examen gynécologique
  EXAMEN_UROLOGIQUE = 'EXAMEN_UROLOGIQUE', // Examen urologique
  EXAMEN_RHUMATOLOGIQUE = 'EXAMEN_RHUMATOLOGIQUE', // Examen rhumatologique
  EXAMEN_ENDOCRINOLOGIQUE = 'EXAMEN_ENDOCRINOLOGIQUE', // Examen endocrinologique
  EXAMEN_PEDIATRIQUE = 'EXAMEN_PEDIATRIQUE', // Examen pédiatrique
  EXAMEN_GERIATRIQUE = 'EXAMEN_GERIATRIQUE', // Examen gériatrique

  // ========================================
  // AUTRE (1 nature)
  // ========================================
  AUTRE = 'AUTRE', // Autre
}

/**
 * Statut de l'examen simplifié
 */
export enum ExamenStatus {
  PRESCRIT = 'PRESCRIT',               // Prescrit par le médecin
  DEMANDE = 'DEMANDE',                 // Demande créée (legacy)
  EN_COURS = 'EN_COURS',               // En cours de réalisation
  REALISE = 'REALISE',                 // Réalisé par le technicien
  RESULTATS_DISPONIBLES = 'RESULTATS_DISPONIBLES', // Résultats saisis
  TERMINE = 'TERMINE',                 // Terminé (legacy)
  VALIDE = 'VALIDE',                   // Validé par le médecin
  ANNULE = 'ANNULE',                   // Annulé
}

/**
 * Priorité de l'examen simplifiée
 */
export enum ExamenPriorite {
  NORMALE = 'NORMALE', // Priorité normale
  URGENTE = 'URGENTE', // Urgente
  CRITIQUE = 'CRITIQUE', // Critique
}

/**
 * Interface pour les fichiers de résultats
 */
export interface FichierResultat {
  nom: string; // Nom du fichier
  chemin: string; // Chemin du fichier
  type: 'PDF' | 'IMAGE' | 'DOCUMENT'; // Type de fichier
  taille: number; // Taille en bytes
  dateUpload: Date; // Date d'upload
  description?: string; // Description optionnelle
}

/**
 * Structure d'un paramètre de résultat avec statut biologique (nouveau format)
 */
export interface ParametreResultat {
  /** Prélèvement / échantillon (ex: LCR, Sérum, Urine…) */
  prelevement?: string;
  /** Nom du paramètre (issu du catalogue) */
  nom: string;
  /** Valeur saisie par le technicien */
  valeur: string | number;
  /** Unité de mesure (issue du catalogue) */
  unite?: string;
  /** Valeurs normales de référence (issues du catalogue) */
  valeurNormale: string;
  /** Statut biologique : Normal, Élevé ou Faible */
  statutBiologique: 'NORMAL' | 'ELEVE' | 'FAIBLE';
  /** Interprétation facultative du paramètre */
  interpretation?: string;
}

/**
 * Interface pour les résultats structurés simplifiés
 */
export interface ResultatStructure {
  // ═══════════════════════════════════════════════
  // PARAMÈTRES BIOLOGIQUES (format legacy)
  // Conservé pour compatibilité ascendante
  // ═══════════════════════════════════════════════
  parametres?: {
    nom: string;
    valeur: string | number;
    unite?: string;
    valeurNormale: string;
    statut: 'NORMAL' | 'ELEVE' | 'DIMINUE' | 'CRITIQUE';
  }[];

  // ═══════════════════════════════════════════════
  // PARAMÈTRES BIOLOGIQUES (nouveau format structuré)
  // Avec statut biologique et interprétation par paramètre
  // ═══════════════════════════════════════════════
  parametresResultats?: ParametreResultat[];

  // ═══════════════════════════════════════════════
  // CHAMPS IMAGERIE
  // Compte rendu structuré pour les examens d'imagerie
  // ═══════════════════════════════════════════════
  /** Compte rendu détaillé (imagerie) */
  compteRendu?: string;
  /** Conclusion médicale (imagerie) */
  conclusion?: string;
  /** Interprétation médicale (imagerie) */
  interpretation?: string;

  // ═══════════════════════════════════════════════
  // CHAMPS LEGACY (inchangés)
  // ═══════════════════════════════════════════════
  resume?: string;
  laboratoire?: string;
  datePrelevement?: Date;
  methodeAnalyse?: string;
}

/**
 * Interface pour l'interprétation IA simplifiée
 */
export interface InterpretationIA {
  resume: string;
  evaluation: {
    normalite: 'NORMAL' | 'ANORMAL' | 'CRITIQUE';
    urgence: 'BASSE' | 'MOYENNE' | 'HAUTE' | 'CRITIQUE';
  };
  diagnosticsSuggeres?: {
    diagnostic: string;
    probabilite: number; // 0-100
  }[];
}

@Entity('examens')
@Index(['consultationId', 'type'])
@Index(['hospitalisationId', 'type'])
@Index(['patientId', 'createdAt'])
@Index(['status', 'priorite'])
export class Examen {
  @PrimaryGeneratedColumn()
  id!: number;

  // ========================================
  // SECTION ASSOCIATIONS
  // ========================================

  @ManyToOne(
    () => Consultation,
    (consultation: Consultation) => consultation.examens,
    {
      onDelete: 'CASCADE',
      nullable: true,
    },
  )
  @JoinColumn({ name: 'consultationId' })
  consultation?: Consultation;

  @Column({ name: 'consultationId', nullable: true })
  consultationId?: number;

  @ManyToOne(
    () => Hospitalization,
    (hospitalization: Hospitalization) => hospitalization.examens,
    {
      onDelete: 'CASCADE',
      nullable: true,
    },
  )
  @JoinColumn({ name: 'hospitalisationId' })
  hospitalization?: Hospitalization;

  @Column({ name: 'hospitalisationId', nullable: true })
  hospitalisationId?: number;

  @ManyToOne(
    () => HospitalizationFollowUp,
    (followUp: HospitalizationFollowUp) => followUp.examens,
    {
      onDelete: 'CASCADE',
      nullable: true,
    },
  )
  @JoinColumn({ name: 'hospitalizationFollowUpId' })
  hospitalizationFollowUp?: HospitalizationFollowUp;

  @Column({ name: 'hospitalizationFollowUpId', nullable: true })
  hospitalizationFollowUpId?: number;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patientId' })
  patient?: Patient;

  @Column({ name: 'patientId', nullable: true })
  patientId?: number;

  /** Client externe (nom pour les patients sans dossier — prescription externe) */
  @Column({ name: 'nom_client', type: 'varchar', length: 200, nullable: true })
  nomClient?: string;

  /** Téléphone du client externe */
  @Column({ name: 'telephone_client', type: 'varchar', length: 30, nullable: true })
  telephoneClient?: string;

  /** Prescription provenant d'un médecin extérieur à la structure */
  @Column({ name: 'est_prescription_externe', type: 'boolean', default: false })
  estPrescriptionExterne!: boolean;

  /** Source de la prescription externe (ex: "Hôpital Central", "Clinique X") */
  @Column({ name: 'source_externe', type: 'varchar', length: 255, nullable: true })
  sourceExterne?: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'prescripteurMembershipId' })
  prescripteurMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'prescripteurMembershipId', nullable: true })
  prescripteurMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'technicienMembershipId' })
  technicienMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'technicienMembershipId', nullable: true })
  technicienMembershipId?: string;

  // ✅ SÉCURITÉ: Isolation multi-tenant + Ownership
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ name: 'userId', nullable: true })
  userId?: number;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string;

  // ========================================
  // SECTION ANALYTIQUE (crochets non peuplés par défaut)
  // ========================================

  /** Service demandeur (nullable) — comble l'absence de departmentId direct. */
  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'departmentId' })
  department?: Department | null;

  @Column({ type: 'int', name: 'departmentId', nullable: true })
  departmentId?: number | null;

  /** Diagnostic d'indication (normalisé) — pont diagnostic → examen. */
  @ManyToOne(() => ClinicalDiagnosis, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'indicationDiagnosisId' })
  indicationDiagnosis?: ClinicalDiagnosis | null;

  @Column({ type: 'int', name: 'indicationDiagnosisId', nullable: true })
  indicationDiagnosisId?: number | null;

  /** Crochet d'interopérabilité LOINC (non peuplé par défaut). */
  @Column({ type: 'varchar', length: 20, nullable: true, name: 'loincCode' })
  loincCode?: string | null;

  // ========================================
  // SECTION DEMANDE
  // ========================================

  @Column({ type: 'text' })
  type!: ExamenType;

  @Column({ type: 'text' })
  nature!: ExamenNature;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({
    type: 'text',
    default: ExamenStatus.DEMANDE,
  })
  status!: ExamenStatus;

  @Column({
    type: 'text',
    default: ExamenPriorite.NORMALE,
  })
  priorite!: ExamenPriorite;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  datePrescription!: Date;

  @Column({ type: 'timestamp', nullable: true })
  datePrevue?: Date;

  @Column({ type: 'text', nullable: true })
  instructions?: string;

  // ========================================
  // SECTION FACTURATION
  // ========================================
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prix?: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  code?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  delaiEstime?: string;

  // ========================================
  // SECTION RÉSULTATS
  // ========================================

  @Column({ type: 'timestamp', nullable: true })
  dateRealisation?: Date;

  @Column({ type: 'timestamp', nullable: true })
  dateReceptionResultats?: Date;

  @Column({ type: 'simple-json', nullable: true })
  resultatsStructures?: ResultatStructure;

  @Column({ type: 'text', nullable: true })
  resultats?: string;

  @Column({ type: 'simple-json', nullable: true })
  fichiersResultats?: FichierResultat[];

  // ========================================
  // SECTION VALIDATION MÉDICALE
  // ========================================

  @Column({ type: 'boolean', default: false })
  isValidated!: boolean;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'validatedByMembershipId' })
  validatedByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'validatedByMembershipId', nullable: true })
  validatedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  validatedAt?: Date;

  @Column({ type: 'simple-json', nullable: true })
  diagnosticsConfirmes?: string[];

  @Column({ type: 'text', nullable: true })
  priseEnCharge?: string;

  // ========================================
  // SECTION INTERPRÉTATION IA
  // ========================================

  @Column({ type: 'simple-json', nullable: true })
  interpretationIA?: InterpretationIA;

  // ========================================
  // SECTION OBSERVATIONS INFIRMIÈRES
  // ========================================

  @Column({ type: 'text', nullable: true })
  notesInfirmieres?: string;

  // ========================================
  // SECTION TIMESTAMPS
  // ========================================

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @BeforeInsert()
  beforeInsert() {
    if (!this.datePrescription) {
      this.datePrescription = new Date();
    }
  }

  @BeforeInsert()
  @BeforeUpdate()
  validateAssociations() {
    // Un examen doit être lié à une consultation, une hospitalisation, un patient OU un client externe
    if (!this.consultationId && !this.hospitalisationId && !this.patientId && !this.nomClient) {
      throw new Error(
        'Un examen doit etre lie a une consultation, une hospitalisation, un patient ou un client externe',
      );
    }

    // Un examen ne peut pas être lié aux deux en même temps
    if (this.consultationId && this.hospitalisationId) {
      throw new Error(
        'Un examen ne peut pas etre lie a la fois a une consultation et a une hospitalisation',
      );
    }
  }

  /**
   * Méthode utilitaire pour obtenir l'ID de la source (consultation ou hospitalisation)
   */
  getSourceId(): number {
    return this.consultationId || this.hospitalisationId || 0;
  }

  /**
   * Méthode utilitaire pour obtenir le type de source
   */
  getSourceType(): 'consultation' | 'hospitalisation' {
    return this.consultationId ? 'consultation' : 'hospitalisation';
  }

  /**
   * Méthode utilitaire pour obtenir la source (consultation ou hospitalisation)
   */
  getSource(): Consultation | Hospitalization | undefined {
    return this.consultation || this.hospitalization;
  }
}
