import { ExamenType, ExamenNature } from '../examens.entity';

/**
 * Mappings pour les types d'examen simplifiés (6 types principaux)
 */
export const EXAMEN_TYPE_MAPPING = {
  [ExamenType.BIOLOGIE]: {
    code: 'BIOLOGIE',
    description: 'Clinical Biology',
    descriptionFR: 'Biologie Clinique',
    category: 'BIOLOGIE'
  },
  [ExamenType.IMAGERIE]: {
    code: 'IMAGERIE',
    description: 'Medical Imaging',
    descriptionFR: 'Imagerie Médicale',
    category: 'IMAGERIE'
  },
  [ExamenType.MICROBIOLOGIE]: {
    code: 'MICROBIOLOGIE',
    description: 'Microbiology',
    descriptionFR: 'Microbiologie',
    category: 'MICROBIOLOGIE'
  },
  [ExamenType.CARDIO]: {
    code: 'CARDIO',
    description: 'Cardiology',
    descriptionFR: 'Cardiologie',
    category: 'CARDIO'
  },
  [ExamenType.NEURO]: {
    code: 'NEURO',
    description: 'Neurology',
    descriptionFR: 'Neurologie',
    category: 'NEURO'
  },
  [ExamenType.AUTRE]: {
    code: 'AUTRE',
    description: 'Other',
    descriptionFR: 'Autre',
    category: 'AUTRE'
  }
};

/**
 * Mappings pour les natures d'examen simplifiées (30 natures principales)
 */
export const EXAMEN_NATURE_MAPPING = {
  // Biologie (15 natures principales)
  [ExamenNature.NFS]: {
    code: 'NFS',
    description: 'Complete Blood Count',
    descriptionFR: 'Numération Formule Sanguine',
    unite: '',
    valeurNormale: '',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.CRP]: {
    code: 'CRP',
    description: 'C-Reactive Protein',
    descriptionFR: 'Protéine C-Réactive',
    unite: 'mg/L',
    valeurNormale: '<3.0',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.GLUCOSE]: {
    code: 'GLUCOSE',
    description: 'Glucose',
    descriptionFR: 'Glycémie',
    unite: 'mg/dL',
    valeurNormale: '70-100',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.CREATININE]: {
    code: 'CREATININE',
    description: 'Creatinine',
    descriptionFR: 'Créatinine',
    unite: 'mg/dL',
    valeurNormale: '0.7-1.3',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.ALAT]: {
    code: 'ALAT',
    description: 'Alanine Aminotransferase',
    descriptionFR: 'Alanine Aminotransférase',
    unite: 'U/L',
    valeurNormale: '7-55',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.ASAT]: {
    code: 'ASAT',
    description: 'Aspartate Aminotransferase',
    descriptionFR: 'Aspartate Aminotransférase',
    unite: 'U/L',
    valeurNormale: '8-48',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.BILI_T]: {
    code: 'BILI_T',
    description: 'Total Bilirubin',
    descriptionFR: 'Bilirubine Totale',
    unite: 'mg/dL',
    valeurNormale: '0.3-1.2',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.CHOLESTEROL]: {
    code: 'CHOLESTEROL',
    description: 'Total Cholesterol',
    descriptionFR: 'Cholestérol Total',
    unite: 'mg/dL',
    valeurNormale: '<200',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.TRIGLYCERIDES]: {
    code: 'TRIGLYCERIDES',
    description: 'Triglycerides',
    descriptionFR: 'Triglycérides',
    unite: 'mg/dL',
    valeurNormale: '<150',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.TSH]: {
    code: 'TSH',
    description: 'Thyroid Stimulating Hormone',
    descriptionFR: 'Hormone Thyréostimulante',
    unite: 'mIU/L',
    valeurNormale: '0.4-4.0',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.TROPONINE]: {
    code: 'TROPONINE',
    description: 'Troponin',
    descriptionFR: 'Troponine',
    unite: 'ng/mL',
    valeurNormale: '<0.04',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.BNP]: {
    code: 'BNP',
    description: 'Brain Natriuretic Peptide',
    descriptionFR: 'Peptide Natriurétique Cérébral',
    unite: 'pg/mL',
    valeurNormale: '<100',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.PSA]: {
    code: 'PSA',
    description: 'Prostate-Specific Antigen',
    descriptionFR: 'Antigène Spécifique de la Prostate',
    unite: 'ng/mL',
    valeurNormale: '<4.0',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.FERRITINE]: {
    code: 'FERRITINE',
    description: 'Ferritin',
    descriptionFR: 'Ferritine',
    unite: 'ng/mL',
    valeurNormale: '30-400',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },
  [ExamenNature.VITAMINE_D]: {
    code: 'VITAMINE_D',
    description: 'Vitamin D',
    descriptionFR: 'Vitamine D',
    unite: 'ng/mL',
    valeurNormale: '30-100',
    category: 'BIOLOGIE',
    type: ExamenType.BIOLOGIE
  },

  // Imagerie (8 natures principales)
  [ExamenNature.RADIO_THORAX]: {
    code: 'RADIO_THORAX',
    description: 'Chest X-Ray',
    descriptionFR: 'Radiographie Thorax',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.RADIO_ABDOMEN]: {
    code: 'RADIO_ABDOMEN',
    description: 'Abdominal X-Ray',
    descriptionFR: 'Radiographie Abdomen',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.SCANNER_CEREBRAL]: {
    code: 'SCANNER_CEREBRAL',
    description: 'Brain CT Scan',
    descriptionFR: 'Scanner Cérébral',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.SCANNER_THORAX]: {
    code: 'SCANNER_THORAX',
    description: 'Chest CT Scan',
    descriptionFR: 'Scanner Thorax',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.IRM_CEREBRALE]: {
    code: 'IRM_CEREBRALE',
    description: 'Brain MRI',
    descriptionFR: 'IRM Cérébrale',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.ECHO_ABDOMINALE]: {
    code: 'ECHO_ABDOMINALE',
    description: 'Abdominal Ultrasound',
    descriptionFR: 'Échographie Abdominale',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.ECHO_CARDIAQUE]: {
    code: 'ECHO_CARDIAQUE',
    description: 'Cardiac Ultrasound',
    descriptionFR: 'Échographie Cardiaque',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },
  [ExamenNature.MAMMOGRAPHIE]: {
    code: 'MAMMOGRAPHIE',
    description: 'Mammography',
    descriptionFR: 'Mammographie',
    unite: '',
    valeurNormale: '',
    category: 'IMAGERIE',
    type: ExamenType.IMAGERIE
  },

  // Microbiologie (4 natures principales)
  [ExamenNature.HEMOCULTURE]: {
    code: 'HEMOCULTURE',
    description: 'Blood Culture',
    descriptionFR: 'Hémoculture',
    unite: '',
    valeurNormale: '',
    category: 'MICROBIOLOGIE',
    type: ExamenType.MICROBIOLOGIE
  },
  [ExamenNature.URINOCULTURE]: {
    code: 'URINOCULTURE',
    description: 'Urine Culture',
    descriptionFR: 'Urinoculture',
    unite: '',
    valeurNormale: '',
    category: 'MICROBIOLOGIE',
    type: ExamenType.MICROBIOLOGIE
  },
  [ExamenNature.ANTIBIOGRAMME]: {
    code: 'ANTIBIOGRAMME',
    description: 'Antibiogram',
    descriptionFR: 'Antibiogramme',
    unite: '',
    valeurNormale: '',
    category: 'MICROBIOLOGIE',
    type: ExamenType.MICROBIOLOGIE
  },
  [ExamenNature.PCR]: {
    code: 'PCR',
    description: 'Polymerase Chain Reaction',
    descriptionFR: 'PCR',
    unite: '',
    valeurNormale: '',
    category: 'MICROBIOLOGIE',
    type: ExamenType.MICROBIOLOGIE
  },

  // Cardiologie (2 natures principales)
  [ExamenNature.ECG]: {
    code: 'ECG',
    description: 'Electrocardiogram',
    descriptionFR: 'Électrocardiogramme',
    unite: '',
    valeurNormale: '',
    category: 'CARDIO',
    type: ExamenType.CARDIO
  },
  [ExamenNature.HOLTER]: {
    code: 'HOLTER',
    description: 'Holter ECG',
    descriptionFR: 'Holter ECG',
    unite: '',
    valeurNormale: '',
    category: 'CARDIO',
    type: ExamenType.CARDIO
  },

  // Neurologie (1 nature principale)
  [ExamenNature.EEG]: {
    code: 'EEG',
    description: 'Electroencephalogram',
    descriptionFR: 'Électroencéphalogramme',
    unite: '',
    valeurNormale: '',
    category: 'NEURO',
    type: ExamenType.NEURO
  }
};

/**
 * Fonctions utilitaires simplifiées
 */
export const getExamenTypeInfo = (type: ExamenType) => {
  return EXAMEN_TYPE_MAPPING[type] || EXAMEN_TYPE_MAPPING[ExamenType.AUTRE];
};

export const getExamenNatureInfo = (nature: ExamenNature) => {
  return (EXAMEN_NATURE_MAPPING as any)[nature] || EXAMEN_NATURE_MAPPING[ExamenNature.NFS];
};

export const getExamenTypesByCategory = (category: string) => {
  return Object.entries(EXAMEN_TYPE_MAPPING)
    .filter(([_, info]) => info.category === category)
    .map(([type, info]) => ({ type, ...info }));
};

export const getExamenNaturesByType = (type: ExamenType) => {
  return Object.entries(EXAMEN_NATURE_MAPPING)
    .filter(([_, info]) => info.type === type)
    .map(([nature, info]) => ({ nature, ...info }));
};

/**
 * Mappings par spécialité simplifiés
 */
export const EXAMEN_NATURES_BY_SPECIALITY = {
  [ExamenType.BIOLOGIE]: [
    ExamenNature.NFS, ExamenNature.CRP, ExamenNature.GLUCOSE, ExamenNature.CREATININE,
    ExamenNature.ALAT, ExamenNature.ASAT, ExamenNature.BILI_T, ExamenNature.CHOLESTEROL,
    ExamenNature.TRIGLYCERIDES, ExamenNature.TSH, ExamenNature.TROPONINE, ExamenNature.BNP,
    ExamenNature.PSA, ExamenNature.FERRITINE, ExamenNature.VITAMINE_D
  ],
  [ExamenType.IMAGERIE]: [
    ExamenNature.RADIO_THORAX, ExamenNature.RADIO_ABDOMEN, ExamenNature.SCANNER_CEREBRAL,
    ExamenNature.SCANNER_THORAX, ExamenNature.IRM_CEREBRALE, ExamenNature.ECHO_ABDOMINALE,
    ExamenNature.ECHO_CARDIAQUE, ExamenNature.MAMMOGRAPHIE
  ],
  [ExamenType.MICROBIOLOGIE]: [
    ExamenNature.HEMOCULTURE, ExamenNature.URINOCULTURE, ExamenNature.ANTIBIOGRAMME, ExamenNature.PCR
  ],
  [ExamenType.CARDIO]: [
    ExamenNature.ECG, ExamenNature.HOLTER
  ],
  [ExamenType.NEURO]: [
    ExamenNature.EEG
  ],
  [ExamenType.AUTRE]: []
};

/**
 * Fonction pour obtenir les natures disponibles par spécialité
 */
export const getNaturesBySpeciality = (speciality: ExamenType) => {
  return (EXAMEN_NATURES_BY_SPECIALITY as any)[speciality] || [];
}; 