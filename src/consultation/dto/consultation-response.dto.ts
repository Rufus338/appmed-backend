import { ApiProperty } from '@nestjs/swagger';
import { Type, Expose } from 'class-transformer';
import { ScoresCliniquesDto } from './scores-cliniques.dto';
import { SignesVitauxDto } from './signes-vitaux.dto';

export class ConsultationResponseDto {
  @Expose()
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 1 })
  patientId?: number;

  @ApiProperty({ example: 1 })
  medecinId?: number;

  @ApiProperty({ example: '201cdd74-eaf6-4687-8e04-cde42148c0b4', required: false })
  medecinMembershipId?: string;

  @ApiProperty({ example: 1 })
  userId?: number;

  @ApiProperty({ example: 1 })
  departmentId?: number;

  @ApiProperty({ example: 'Douleur thoracique aiguë' })
  motifEtPlaintes?: string;

  @ApiProperty({ example: 'Patient de 65 ans avec antécédents cardiovasculaires' })
  histoireMaladie?: string;

  @ApiProperty({ example: 'HTA, diabète type 2, tabagisme' })
  antecedents?: string;

  @ApiProperty({ example: 'Compléments d\'anamnèse' })
  complementAnamnese?: string;

  @ApiProperty({ example: 'Patient conscient, orienté, en bon état général' })
  etatGeneral?: string;

  @ApiProperty({ 
    required: false, 
    type: SignesVitauxDto,
    description: 'Structure JSON des signes vitaux structurés',
    example: {
      tensionArterielle: {
        systolique: 140,
        diastolique: 90,
        position: 'ASSIS',
        bras: 'DROIT'
      },
      frequenceCardiaque: {
        valeur: 80,
        rythme: 'REGULIER'
      },
      temperature: {
        valeur: 37.2,
        voie: 'AXILLAIRE'
      }
    }
  })
  @Type(() => SignesVitauxDto)
  signesVitaux?: SignesVitauxDto;

  @ApiProperty({ example: 'Pas de signes méningés' })
  teteEtCou?: string;

  @ApiProperty({ example: 'Auscultation cardiaque normale' })
  thorax?: string;

  @ApiProperty({ example: 'Abdomen souple, non douloureux' })
  abdomen?: string;

  @ApiProperty({ example: 'Membres supérieurs normaux' })
  membreSuperieur?: string;

  @ApiProperty({ example: 'Membres inférieurs normaux' })
  membreInferieur?: string;

  @ApiProperty({ example: 'Autres particularités' })
  autresParticularites?: string;

  @ApiProperty({ required: false, type: ScoresCliniquesDto })
  @Type(() => ScoresCliniquesDto)
  scoresCliniques?: ScoresCliniquesDto;

  @ApiProperty({ example: {} })
  examenNeurologiqueComplet?: any;

  @ApiProperty({ example: {} })
  examenPsychiatrique?: any;

  @ApiProperty({ example: {} })
  analyseIA?: any;

  // ❌ SUPPRIMÉ : analyseClinique

  @ApiProperty({ enum: ['NON_PRECISE', 'FAIBLE', 'MODEREE', 'ELEVEE', 'CRITIQUE'] })
  niveauUrgence?: string;

  @ApiProperty({ example: false })
  isValidated!: boolean;

  @ApiProperty({ example: '2024-01-15T10:30:00Z' })
  dateValidation?: Date;

  @ApiProperty({ example: 'Pneumonie communautaire', description: 'Hypothèse diagnostique' })
  hypotheseDiagnostique?: string; // ✅ RENOMMÉ : diagnosticsConfirmes → hypotheseDiagnostique

  @ApiProperty({ example: 'Antibiothérapie orale', description: 'Prise en charge proposée' })
  priseEnCharge?: string; // ✅ RENOMMÉ : planTraitement → priseEnCharge

  @ApiProperty({ example: 25 })
  tempsConsultation?: number;

  @ApiProperty({ example: {} })
  metriquesQualite?: any;

  @ApiProperty({ enum: ['GUERISON', 'AMELIORATION', 'STABILISATION', 'AGGRAVATION', 'DECES', 'TRANSFERT', 'ABANDON'] })
  outcome?: string;

  // ❌ SUPPRIMÉ : examensSignificatifs

  @ApiProperty({ example: 'REGISTERED' })
  status?: string;

  @ApiProperty({ example: 1 })
  hospitalizationDepartmentId?: number;

  // ❌ SUPPRIMÉ : facteursBiologiques

  @ApiProperty({ example: 'Surveillance clinique' })
  suiviConsultation?: string;

  @ApiProperty({ example: '2024-01-15T10:00:00Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2024-01-15T10:30:00Z' })
  updatedAt!: Date;

  // Relations
  @ApiProperty({ 
    example: { 
      id: 1, 
      nom: 'Dupont', 
      prenom: 'Jean', 
      sexe: 'male',
      dateOfBirth: '1980-01-01'
    },
    description: 'Informations du patient'
  })
  patient?: any;

  @ApiProperty({ 
    example: { 
      id: '201cdd74-eaf6-4687-8e04-cde42148c0b4', 
      identity: {
        fullName: 'Dr Pierre Martin',
        prenom: 'Pierre',
        nom: 'Martin',
        email: 'pierre.martin@example.com'
      },
      role: 'MEDECIN'
    },
    description: 'Informations du médecin'
  })
  medecin?: any;

  @ApiProperty({ example: [] })
  examens!: any[];

  @ApiProperty({ example: [] })
  ordonnances!: any[];

  @ApiProperty({ example: [] })
  actesChirurgicaux!: any[];

  @ApiProperty({ example: [] })
  hospitalizations!: any[];
}
