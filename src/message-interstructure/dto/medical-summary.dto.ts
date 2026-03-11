// src/message-interstructure/dto/medical-summary.dto.ts

export class PatientInfoSummary {
  age?: number;
  bloodType?: string;
  allergies?: string;
  antecedentsMedicaux?: string;
  antecedentsChirurgicaux?: string;
}

export class ConsultationSummary {
  date!: string;
  motif!: string;
  histoireMaladie?: string;
  etatGeneral?: string;
  signesVitaux?: {
    temperature?: number;
    pouls?: number;
    tensionArterielle?: string;
    frequenceRespiratoire?: number;
    saturationOxygene?: number;
    poids?: number;
    taille?: number;
  };
  examenClinique?: string;
  hypotheseDiagnostique?: string;
  diagnostic?: string;
  priseEnCharge?: string;
  traitement?: string;
  niveauUrgence?: string;
  // ❌ resumeAnalyseIA: RETIRÉ - Confidentialité IA
}

export class ExamenSummary {
  date!: string;
  type!: string;
  categorie!: string;
  resultat?: string;
  interpretation?: string;
}

export class OrdonnanceSummary {
  date!: string;
  medicaments!: string[];
}

export class HospitalizationSummary {
  dateDebut!: string;
  dateFin?: string;
  motif!: string;
  departement?: string;
}

export class MedicalSummaryDto {
  patientInfo?: PatientInfoSummary;
  consultations?: ConsultationSummary[];
  examens?: ExamenSummary[];
  ordonnances?: OrdonnanceSummary[];
  hospitalisations?: HospitalizationSummary[];
}

