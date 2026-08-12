import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  JoinColumn,
  Check,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { NurseAction } from '../nurse/nurse-action.entity';
import { Dispensation } from '../pharmacie/dispensation.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LigneFacture } from './ligne-facture.entity';
import { Paiement } from './paiement.entity';
import { Remise } from './remise.entity';
import { Assurance } from './assurance.entity';
import { CompteFinancier } from './compte-financier.entity';

export enum StatutFacture {
  BROUILLON = 'BROUILLON',
  VALIDEE = 'VALIDEE',
  ENVOYEE = 'ENVOYEE',
  PAYEE = 'PAYEE',
  PARTIELLE = 'PARTIELLE',
  ANNULEE = 'ANNULEE',
  IMPAYEE = 'IMPAYEE',
}

export enum TypeFacture {
  CONSULTATION = 'CONSULTATION',
  HOSPITALISATION = 'HOSPITALISATION',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  EXAMEN = 'EXAMEN',
  PHARMACIE = 'PHARMACIE',
  MIXTE = 'MIXTE',
}

/**
 * Source de revenu / activité de facturation.
 *
 * ⚠️ DISTINCTION : un « département » est administratif (Médecine interne, Pédiatrie…)
 * tandis que la « source de revenu » est l'activité qui a réellement généré la facture
 * (Consultation, Pharmacie, Laboratoire…). Le CA est agrégé par SOURCE DE REVENU.
 *
 * L'attribution est AUTOMATIQUE à la génération de la facture (jamais saisie manuellement).
 */
export enum SourceRevenu {
  CONSULTATION = 'CONSULTATION',
  PHARMACIE = 'PHARMACIE',
  LABORATOIRE = 'LABORATOIRE',
  IMAGERIE = 'IMAGERIE',
  HOSPITALISATION = 'HOSPITALISATION',
  SOINS_INFIRMIERS = 'SOINS_INFIRMIERS',
  ACTES_CHIRURGICAUX = 'ACTES_CHIRURGICAUX',
  URGENCES = 'URGENCES',
  AUTRE = 'AUTRE',
}

@Entity('facture')
@Unique('UQ_facture_numero', ['user', 'numeroFacture'])
@Index('IDX_facture_user', ['user'])
@Index('IDX_facture_patient_date', ['patient', 'dateFacture'])
@Index('IDX_facture_date', ['dateFacture'])
@Index('IDX_facture_statut', ['statut'])
@Index('IDX_facture_type', ['type'])
@Index('IDX_facture_assurance', ['assurance'])  
@Check(
  'CHK_facture_montants',
  '"montantNet" >= 0 AND "montantPaye" >= 0 AND "montantPaye" <= "montantNet"',
)
export class Facture {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patient_id' })
  patient?: Patient;

  @Column({ name: 'patient_id', nullable: true })
  patientId?: number;

  // Client externe (sans dossier patient) — ex: vente pharmacie à un client
  @Column({ name: 'nom_client', type: 'varchar', length: 200, nullable: true })
  nomClient?: string;

  // Numérotation
  @Column({ length: 50 })
  numeroFacture!: string;

  @Column({ type: 'date' })
  dateFacture!: Date;

  @Column({ type: 'date', nullable: true })
  dateEcheance?: Date;

  // Source de facturation
  @ManyToOne(() => Consultation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'consultation_id' })
  consultation?: Consultation;

  @Column({ name: 'consultation_id', nullable: true })
  consultationId?: number;

  @ManyToOne(() => Hospitalization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hospitalization_id' })
  hospitalization?: Hospitalization;

  @Column({ name: 'hospitalization_id', nullable: true })
  hospitalizationId?: number;

  @ManyToOne(() => ActeChirurgical, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acteChirurgical_id' })
  acteChirurgical?: ActeChirurgical;

  @Column({ name: 'acteChirurgical_id', nullable: true })
  acteChirurgicalId?: number;

  @ManyToOne(() => NurseAction, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acte_infirmier_id' })
  acteInfirmier?: NurseAction;

  @Column({ name: 'acte_infirmier_id', nullable: true })
  acteInfirmierId?: number;

  @ManyToOne(() => Dispensation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dispensation_id' })
  dispensation?: Dispensation;

  @Column({ name: 'dispensation_id', nullable: true })
  dispensationId?: number;

  // Suivi d'hospitalisation (idempotence facturation)
  @Column({ name: 'followup_id', nullable: true })
  followupId?: number;

  // Ancre de facturation pour idempotence robuste (ADMISSION | JOUR_<n> | SORTIE)
  @Column({ name: 'billing_anchor', type: 'varchar', length: 50, nullable: true })
  billingAnchor?: string;

  // Montants
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantHT!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTVA!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantTTC!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantRemise!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantNet!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantPaye!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantRestant!: number;

  // Assurance
  @ManyToOne(() => Assurance, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assurance_id' })
  assurance?: Assurance;

  @Column({ name: 'assurance_id', nullable: true })
  assuranceId?: number;

  // Compte financier
  @ManyToOne(() => CompteFinancier, (cf) => cf.factures, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'compte_financier_id' })
  compteFinancier?: CompteFinancier;

  @Column({ name: 'compte_financier_id', nullable: true })
  compteFinancierId?: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantAssurance!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantPatient!: number;

  // Statut
  @Column({
    type: 'varchar',
    length: 20,
    default: StatutFacture.BROUILLON,
  })
  statut!: StatutFacture;

  @Column({
    type: 'varchar',
    length: 20,
    default: TypeFacture.CONSULTATION,
  })
  type!: TypeFacture;

  // ✅ Source de revenu (activité) — attribuée automatiquement à la génération
  @Column({ name: 'source_revenu', type: 'varchar', length: 30, nullable: true })
  sourceRevenu?: SourceRevenu;

  // ✅ Devise de la facture
  @Column({ type: 'varchar', length: 10, default: 'FC' })
  currency!: string;

  // Personnel
  // ⚠️ Legacy columns cree_par_id / validee_par_id existent en base et seront migrées
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cree_par_membership_id' })
  creeParMembership?: StaffMembership;

  @Column({ name: 'cree_par_membership_id', type: 'uuid', nullable: true })
  creeParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'validee_par_membership_id' })
  valideeParMembership?: StaffMembership;

  @Column({ name: 'validee_par_membership_id', type: 'uuid', nullable: true })
  valideeParMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  dateValidation?: Date;

  // Informations
  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'text', nullable: true })
  conditionsPaiement?: string;

  // Relations
  @OneToMany(() => LigneFacture, (ligne) => ligne.facture, { cascade: true })
  lignes!: LigneFacture[];

  @OneToMany(() => Paiement, (paiement) => paiement.facture)
  paiements!: Paiement[];

  @OneToMany(() => Remise, (remise) => remise.facture)
  remises!: Remise[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Méthodes métier
  calculerMontants(): void {
    if (!this.lignes || this.lignes.length === 0) {
      this.montantHT = 0;
      this.montantTVA = 0;
      this.montantTTC = 0;
    } else {
      this.montantHT = this.lignes.reduce((sum, ligne) => sum + Number(ligne.montantHT || 0), 0);
      this.montantTVA = this.lignes.reduce((sum, ligne) => sum + Number(ligne.montantTVA || 0), 0);
      this.montantTTC = this.montantHT + this.montantTVA;
    }

    const totalRemises = this.remises
      ? this.remises.reduce((sum, remise) => sum + Number(remise.montant || 0), 0)
      : 0;
    this.montantRemise = totalRemises;
    this.montantNet = Math.max(0, this.montantTTC - this.montantRemise);

    const totalPaiements = this.paiements
      ? this.paiements
          .filter((p) => p.statut === 'VALIDE')
          .reduce((sum, p) => sum + Number(p.montant || 0), 0)
      : 0;
    // ✅ Clamp : montantPaye ne doit jamais dépasser montantNet (sinon CHK_facture_montants échoue)
    this.montantPaye = Math.min(totalPaiements, this.montantNet);
    this.montantRestant = this.montantNet - this.montantPaye;

    // Calcul assurance
    if (this.assurance && this.assurance.tauxPriseEnCharge > 0) {
      this.montantAssurance = (this.montantNet * this.assurance.tauxPriseEnCharge) / 100;
      this.montantPatient = this.montantNet - this.montantAssurance;
    } else {
      this.montantAssurance = 0;
      this.montantPatient = this.montantNet;
    }
  }

  isPayee(): boolean {
    return this.montantRestant <= 0;
  }

  isEnRetard(): boolean {
    return (
      !!this.dateEcheance &&
      new Date() > new Date(this.dateEcheance) &&
      !this.isPayee()
    );
  }
}

