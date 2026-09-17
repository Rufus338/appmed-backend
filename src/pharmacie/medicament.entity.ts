import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { VoieAdministration } from '../shared/pharmacie-ordonnance.constants';

export enum MedicamentType {
  MEDICAMENT = 'MEDICAMENT',
  CONSOMMABLE = 'CONSOMMABLE',
  MATERIEL = 'MATERIEL',
}

/**
 * 🏥 Classes pharmacologiques — Standard ATC/OMS adapté à la pratique hospitalière.
 *
 * Organisation :
 * - Niveau 1 : grande classe thérapeutique (ex: ANTIINFECTIEUX)
 * - Niveau 2 : sous-classe (ex: ANTIINFECTIEUX_ANTIBIOTIQUE)
 *
 * ⚠️ Migration : les anciennes valeurs (ANTIBIOTIQUE, ANALGESIQUE...) sont conservées
 * pour rétrocompatibilité avec les données existantes.
 */
export enum CategorieMedicament {
  // ==========================================
  // A. APPAREIL DIGESTIF & MÉTABOLISME
  // ==========================================
  DIGESTIF_ANTIACIDE = 'DIGESTIF_ANTIACIDE',
  DIGESTIF_ANTIEMETIQUE = 'DIGESTIF_ANTIEMETIQUE',
  DIGESTIF_ANTIDIARRHEIQUE = 'DIGESTIF_ANTIDIARRHEIQUE',
  DIGESTIF_LAXATIF = 'DIGESTIF_LAXATIF',
  DIGESTIF_HEPATOPROTECTEUR = 'DIGESTIF_HEPATOPROTECTEUR',
  METABOLISME_ANTIDIABETIQUE = 'METABOLISME_ANTIDIABETIQUE',
  METABOLISME_HYPOLIPEMIANT = 'METABOLISME_HYPOLIPEMIANT',
  METABOLISME_VITAMINE = 'METABOLISME_VITAMINE',
  METABOLISME_ELECTROLYTE = 'METABOLISME_ELECTROLYTE',

  // ==========================================
  // B. SANG & ORGANES HÉMATOPOÏÉTIQUES
  // ==========================================
  SANG_ANTICOAGULANT = 'SANG_ANTICOAGULANT',
  SANG_ANTIAGREGANT = 'SANG_ANTIAGREGANT',
  SANG_HEMOSTATIQUE = 'SANG_HEMOSTATIQUE',
  SANG_ANTIANEMIQUE = 'SANG_ANTIANEMIQUE',
  SANG_SUBSTITUT_PLASMA = 'SANG_SUBSTITUT_PLASMA',

  // ==========================================
  // C. SYSTÈME CARDIOVASCULAIRE
  // ==========================================
  CARDIO_ANTIHYPERTENSEUR = 'CARDIO_ANTIHYPERTENSEUR',
  CARDIO_DIURETIQUE = 'CARDIO_DIURETIQUE',
  CARDIO_ANTIARYTHMIQUE = 'CARDIO_ANTIARYTHMIQUE',
  CARDIO_INOTROPE = 'CARDIO_INOTROPE',
  CARDIO_ANTIANGOREUX = 'CARDIO_ANTIANGOREUX',
  CARDIO_VASODILATATEUR = 'CARDIO_VASODILATATEUR',

  // ==========================================
  // D. DERMATOLOGIE
  // ==========================================
  DERMATO_CORTICOIDE = 'DERMATO_CORTICOIDE',
  DERMATO_ANTISEPTIQUE = 'DERMATO_ANTISEPTIQUE',
  DERMATO_ANTIFONGIQUE = 'DERMATO_ANTIFONGIQUE',
  DERMATO_ANTIPRURIGINEUX = 'DERMATO_ANTIPRURIGINEUX',
  DERMATO_CICATRISANT = 'DERMATO_CICATRISANT',

  // ==========================================
  // G. SYSTÈME GÉNITO-URINAIRE & HORMONES SEXUELLES
  // ==========================================
  GENITO_CONTRACEPTIF = 'GENITO_CONTRACEPTIF',
  GENITO_OCYTOCIQUE = 'GENITO_OCYTOCIQUE',
  GENITO_UROLOGIQUE = 'GENITO_UROLOGIQUE',

  // ==========================================
  // H. HORMONES SYSTÉMIQUES (hors sexuelles)
  // ==========================================
  HORMONE_CORTICOIDE = 'HORMONE_CORTICOIDE',
  HORMONE_THYROIDIEN = 'HORMONE_THYROIDIEN',
  HORMONE_INSULINE = 'HORMONE_INSULINE',

  // ==========================================
  // J. ANTI-INFECTIEUX (usage systémique)
  // ==========================================
  ANTIINFECTIEUX_ANTIBIOTIQUE = 'ANTIINFECTIEUX_ANTIBIOTIQUE',
  ANTIINFECTIEUX_ANTIVIRAL = 'ANTIINFECTIEUX_ANTIVIRAL',
  ANTIINFECTIEUX_ANTIFONGIQUE = 'ANTIINFECTIEUX_ANTIFONGIQUE',
  ANTIINFECTIEUX_ANTIPARASITAIRE = 'ANTIINFECTIEUX_ANTIPARASITAIRE',
  ANTIINFECTIEUX_ANTITUBERCULEUX = 'ANTIINFECTIEUX_ANTITUBERCULEUX',
  ANTIINFECTIEUX_ANTIPALUDEEN = 'ANTIINFECTIEUX_ANTIPALUDEEN',

  // ==========================================
  // L. ANTINÉOPLASIQUES & IMMUNOMODULATEURS
  // ==========================================
  CANCER_CHIMIOTHERAPIE = 'CANCER_CHIMIOTHERAPIE',
  CANCER_IMMUNOTHERAPIE = 'CANCER_IMMUNOTHERAPIE',
  CANCER_HORMONOTHERAPIE = 'CANCER_HORMONOTHERAPIE',
  IMMUNO_IMMUNOSUPPRESSEUR = 'IMMUNO_IMMUNOSUPPRESSEUR',
  IMMUNO_IMMUNOSTIMULANT = 'IMMUNO_IMMUNOSTIMULANT',

  // ==========================================
  // M. SYSTÈME MUSCULO-SQUELETTIQUE
  // ==========================================
  MUSCULO_AINS = 'MUSCULO_AINS',
  MUSCULO_ANTALGIQUE = 'MUSCULO_ANTALGIQUE',
  MUSCULO_MYORELAXANT = 'MUSCULO_MYORELAXANT',
  MUSCULO_ANTIGOUTTEUX = 'MUSCULO_ANTIGOUTTEUX',

  // ==========================================
  // N. SYSTÈME NERVEUX
  // ==========================================
  NEURO_ANESTHESIQUE = 'NEURO_ANESTHESIQUE',
  NEURO_ANALGESIQUE = 'NEURO_ANALGESIQUE',
  NEURO_ANTIPYRETIQUE = 'NEURO_ANTIPYRETIQUE',
  NEURO_ANTIEPILEPTIQUE = 'NEURO_ANTIEPILEPTIQUE',
  NEURO_ANTIPARKINSONIEN = 'NEURO_ANTIPARKINSONIEN',
  NEURO_ANTIPSYCHOTIQUE = 'NEURO_ANTIPSYCHOTIQUE',
  NEURO_ANXIOLYTIQUE = 'NEURO_ANXIOLYTIQUE',
  NEURO_ANTIDEPRESSEUR = 'NEURO_ANTIDEPRESSEUR',
  NEURO_SEDATIF = 'NEURO_SEDATIF',

  // ==========================================
  // P. ANTIPARASITAIRES & INSECTICIDES
  // ==========================================
  PARASITAIRE_ANTIHELMINTHIQUE = 'PARASITAIRE_ANTIHELMINTHIQUE',
  PARASITAIRE_ANTIPROTOZOAIRE = 'PARASITAIRE_ANTIPROTOZOAIRE',

  // ==========================================
  // R. SYSTÈME RESPIRATOIRE
  // ==========================================
  RESPIRATOIRE_BRONCHODILATATEUR = 'RESPIRATOIRE_BRONCHODILATATEUR',
  RESPIRATOIRE_CORTICOIDE = 'RESPIRATOIRE_CORTICOIDE',
  RESPIRATOIRE_ANTIHISTAMINIQUE = 'RESPIRATOIRE_ANTIHISTAMINIQUE',
  RESPIRATOIRE_ANTITUSSIF = 'RESPIRATOIRE_ANTITUSSIF',
  RESPIRATOIRE_MUCOLYTIQUE = 'RESPIRATOIRE_MUCOLYTIQUE',

  // ==========================================
  // S. ORGANES SENSORIELS
  // ==========================================
  SENSORIEL_OPHTALMIQUE = 'SENSORIEL_OPHTALMIQUE',
  SENSORIEL_OTOLOGIQUE = 'SENSORIEL_OTOLOGIQUE',

  // ==========================================
  // V. DIVERS
  // ==========================================
  DIVERS_SOLUTE_PERFUSION = 'DIVERS_SOLUTE_PERFUSION',
  DIVERS_CONTRASTE = 'DIVERS_CONTRASTE',
  DIVERS_VACCIN = 'DIVERS_VACCIN',
  DIVERS_ANTIDOTE = 'DIVERS_ANTIDOTE',
  DIVERS_NUTRITION_PARENTERALE = 'DIVERS_NUTRITION_PARENTERALE',

  // ==========================================
  // LEGACY (rétrocompatibilité)
  // ==========================================
  ANTIBIOTIQUE = 'ANTIBIOTIQUE',
  ANALGESIQUE = 'ANALGESIQUE',
  ANTIPYRETIQUE = 'ANTIPYRETIQUE',
  ANTIINFLAMMATOIRE = 'ANTIINFLAMMATOIRE',
  ANTIVIRAL = 'ANTIVIRAL',
  ANTIFONGIQUE = 'ANTIFONGIQUE',
  VITAMINE = 'VITAMINE',
  AUTRE = 'AUTRE',
}

// ✅ Ré-export depuis shared pour rétrocompatibilité
export { VoieAdministration } from '../shared/pharmacie-ordonnance.constants';

@Entity('medicament')
@Index('IDX_medicament_user', ['user'])
@Index('IDX_medicament_nom', ['nom'])
@Index('IDX_medicament_dci', ['dci'])
export class Medicament {
  @PrimaryGeneratedColumn()
  id!: number;

  // Identification
  @Column({ length: 200, nullable: false })
  nom!: string;

  @Column({ length: 200, nullable: false })
  dci!: string;

  @Column({ length: 50, nullable: false })
  forme!: string;

  @Column({ length: 100, nullable: true })
  dosage?: string;

  @Column({ length: 50, nullable: true })
  unite?: string;

  // Classification
  @Column({
    type: 'varchar',
    length: 20,
    default: MedicamentType.MEDICAMENT,
  })
  type!: MedicamentType;

  @Column({ type: 'varchar', length: 50, nullable: true })
  categorie?: CategorieMedicament;

  @Column({ type: 'varchar', length: 50, nullable: true })
  voieAdministration?: VoieAdministration;

  /**
   * 🏷️ Classification ATC (crochet optionnel, non peuplé par défaut).
   * Renseigné manuellement ou par proposition algorithmique validée par un humain :
   * aucune transformation automatique massive n'est autorisée.
   */
  @Column({ type: 'varchar', length: 10, nullable: true, name: 'atcCode' })
  atcCode?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'atcClass' })
  atcClass?: string | null;

  // Réglementation
  @Column({ type: 'boolean', default: false })
  prescriptionObligatoire!: boolean;

  @Column({ type: 'boolean', default: false, name: 'stupfiant' })
  stupéfiant!: boolean;

  @Column({ type: 'boolean', default: false })
  psychotrope!: boolean;

  @Column({ length: 50, nullable: true })
  numeroAutorisation?: string;

  // Informations commerciales
  @Column({ length: 200, nullable: true })
  laboratoire?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixAchat?: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixVente?: number;

  // ✅ Devise des prix (FC, USD, EUR, FCFA)
  @Column({ type: 'varchar', length: 10, default: 'FC' })
  currency!: string;

  @Column({ length: 50, nullable: true })
  codeBarre?: string;

  // Gestion
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Relations (seront définies dans les autres entités)
  // @OneToMany(() => Stock, (stock) => stock.medicament)
  // stocks!: Stock[];
}

