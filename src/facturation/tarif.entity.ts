import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  JoinColumn,
  Check,
} from 'typeorm';
import { User } from '../user/user.entity';

export enum TypeTarif {
  CONSULTATION = 'CONSULTATION',
  CONSULTATION_GENERALE = 'CONSULTATION_GENERALE',
  CONSULTATION_SPECIALISEE = 'CONSULTATION_SPECIALISEE',
  CONSULTATION_URGENCE = 'CONSULTATION_URGENCE',
  CONSULTATION_SUIVI = 'CONSULTATION_SUIVI',
  ACTE_MEDICAL = 'ACTE_MEDICAL',
  EXAMEN_LABO = 'EXAMEN_LABO',
  EXAMEN_IMAGERIE = 'EXAMEN_IMAGERIE',
  ACTE_CHIRURGICAL = 'ACTE_CHIRURGICAL',
  HOSPITALISATION = 'HOSPITALISATION',
  HOSPITALISATION_ADMISSION = 'HOSPITALISATION_ADMISSION',
  HOSPITALISATION_JOUR = 'HOSPITALISATION_JOUR',
  CHAMBRE_SIMPLE = 'CHAMBRE_SIMPLE',
  CHAMBRE_VIP = 'CHAMBRE_VIP',
  CHAMBRE_VVIP = 'CHAMBRE_VVIP',
  SUIVI_HOSPITALISATION = 'SUIVI_HOSPITALISATION',
  REANIMATION = 'REANIMATION',
  SOINS_INTENSIFS = 'SOINS_INTENSIFS',
  FRAIS_ADMIN = 'FRAIS_ADMIN',
  FRAIS_DOSSIER = 'FRAIS_DOSSIER',
  FRAIS_DUPLICATA = 'FRAIS_DUPLICATA',
  FRAIS_CERTIFICAT = 'FRAIS_CERTIFICAT',
  BLOC_OPERATOIRE = 'BLOC_OPERATOIRE',
  SOINS_INFIRMIERS = 'SOINS_INFIRMIERS',
  ACTE_INFIRMIER = 'ACTE_INFIRMIER',
  CONSOMMABLE = 'CONSOMMABLE',
  MEDICAMENT = 'MEDICAMENT',
  PRESTATION_EXTERNE = 'PRESTATION_EXTERNE',
  LOCATION_SALLE = 'LOCATION_SALLE',
  AUTRE = 'AUTRE',
}

export enum CategorieTarif {
  CONSULTATION = 'CONSULTATION',
  HOSPITALISATION = 'HOSPITALISATION',
  LABORATOIRE = 'LABORATOIRE',
  IMAGERIE = 'IMAGERIE',
  CHIRURGIE = 'CHIRURGIE',
  PHARMACIE = 'PHARMACIE',
  SOINS_INFIRMIERS = 'SOINS_INFIRMIERS',
  ADMINISTRATIF = 'ADMINISTRATIF',
  PRESTATION_EXTERNE = 'PRESTATION_EXTERNE',
  AUTRE = 'AUTRE',
}

@Entity('tarif')
@Unique('UQ_tarif_user_type_code', ['user', 'type', 'code'])
@Index('IDX_tarif_user_type', ['user', 'type'])
@Index('IDX_tarif_categorie', ['user', 'categorie'])
@Check('CHK_tarif_prix', '"prixHT" > 0')
export class Tarif {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ type: 'varchar', length: 30, nullable: false })
  type!: TypeTarif;

  @Column({ type: 'varchar', length: 30, nullable: true })
  categorie?: CategorieTarif;

  @Column({ length: 50, nullable: false })
  code!: string;

  @Column({ length: 200, nullable: false })
  libelle!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
  prixHT!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tauxTVA!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  prixTTC!: number;

  @Column({ type: 'int', nullable: true })
  dureeEstimee?: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serviceConcerne?: string;

  @Column({ type: 'date', nullable: true })
  dateDebut?: Date;

  @Column({ type: 'date', nullable: true })
  dateFin?: Date;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

