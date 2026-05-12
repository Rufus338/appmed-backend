import { ExamenNature, ExamenType } from '../examens.entity';

export interface ExamenTypeReference {
  code: ExamenType;
  label: string;
  description: string;
  descriptionFR: string;
  category: string;
}

export interface ExamenNatureReference {
  code: ExamenNature;
  label: string;
  description: string;
  descriptionFR: string;
  type: ExamenType;
  category: string;
  subCategory: string;
  unite?: string;
  valeurNormale?: string;
  sortOrder: number;
}

interface ExamenNatureGroup {
  subCategory: string;
  natures: ExamenNature[];
}

const EXAMEN_TYPE_REFERENCES: Record<ExamenType, ExamenTypeReference> = {
  [ExamenType.BIOLOGIE]: {
    code: ExamenType.BIOLOGIE,
    label: 'Biologie',
    description: 'Clinical biology and laboratory investigations',
    descriptionFR: 'Biologie clinique et examens de laboratoire',
    category: 'BIOLOGIE',
  },
  [ExamenType.IMAGERIE]: {
    code: ExamenType.IMAGERIE,
    label: 'Imagerie',
    description: 'Medical imaging examinations',
    descriptionFR: 'Imagerie médicale',
    category: 'IMAGERIE',
  },
  [ExamenType.MICROBIOLOGIE]: {
    code: ExamenType.MICROBIOLOGIE,
    label: 'Microbiologie',
    description: 'Microbiology and infectious disease diagnostics',
    descriptionFR: 'Microbiologie et diagnostic infectieux',
    category: 'MICROBIOLOGIE',
  },
  [ExamenType.CARDIO]: {
    code: ExamenType.CARDIO,
    label: 'Cardiologie',
    description: 'Cardiology examinations',
    descriptionFR: 'Examens cardiologiques',
    category: 'CARDIO',
  },
  [ExamenType.NEURO]: {
    code: ExamenType.NEURO,
    label: 'Neurologie',
    description: 'Neurology examinations',
    descriptionFR: 'Examens neurologiques',
    category: 'NEURO',
  },
  [ExamenType.AUTRE]: {
    code: ExamenType.AUTRE,
    label: 'Autres spécialités',
    description: 'Other specialty examinations',
    descriptionFR: 'Autres spécialités',
    category: 'AUTRE',
  },
};

const EXAMEN_NATURE_LABEL_OVERRIDES: Partial<Record<ExamenNature, string>> = {
  [ExamenNature.NFS]: 'Numération formule sanguine',
  [ExamenNature.CRP]: 'CRP',
  [ExamenNature.GLUCOSE]: 'Glycémie',
  [ExamenNature.CREATININE]: 'Créatinine',
  [ExamenNature.ALAT]: 'ALAT',
  [ExamenNature.ASAT]: 'ASAT',
  [ExamenNature.BILI_T]: 'Bilirubine totale',
  [ExamenNature.CHOLESTEROL]: 'Cholestérol total',
  [ExamenNature.TRIGLYCERIDES]: 'Triglycérides',
  [ExamenNature.TSH]: 'TSH',
  [ExamenNature.TROPONINE]: 'Troponine',
  [ExamenNature.BNP]: 'BNP',
  [ExamenNature.PSA]: 'PSA',
  [ExamenNature.FERRITINE]: 'Ferritine',
  [ExamenNature.VITAMINE_D]: 'Vitamine D',
  [ExamenNature.HEMOGLOBINE]: 'Hémoglobine',
  [ExamenNature.PLAQUETTES]: 'Plaquettes',
  [ExamenNature.LEUCOCYTES]: 'Leucocytes',
  [ExamenNature.UREE]: 'Urée',
  [ExamenNature.ACIDE_URIQUE]: 'Acide urique',
  [ExamenNature.CALCIUM]: 'Calcium',
  [ExamenNature.PHOSPHORE]: 'Phosphore',
  [ExamenNature.MAGNESIUM]: 'Magnésium',
  [ExamenNature.SODIUM]: 'Sodium',
  [ExamenNature.POTASSIUM]: 'Potassium',
  [ExamenNature.CHLORURE]: 'Chlorure',
  [ExamenNature.VS]: 'Vitesse de sédimentation',
  [ExamenNature.WIDAL]: 'Test de Widal',
  [ExamenNature.GOUTTE_EPAISSE]: 'Goutte épaisse',
  [ExamenNature.RADIO_THORAX]: 'Radiographie thoracique',
  [ExamenNature.RADIO_ABDOMEN]: 'Radiographie abdominale',
  [ExamenNature.SCANNER_CEREBRAL]: 'Scanner cérébral',
  [ExamenNature.SCANNER_THORAX]: 'Scanner thoracique',
  [ExamenNature.IRM_CEREBRALE]: 'IRM cérébrale',
  [ExamenNature.ECHO_ABDOMINALE]: 'Échographie abdominale',
  [ExamenNature.ECHO_CARDIAQUE]: 'Échographie cardiaque',
  [ExamenNature.MAMMOGRAPHIE]: 'Mammographie',
  [ExamenNature.SCANNER_ABDOMEN]: 'Scanner abdominal',
  [ExamenNature.SCANNER_PELVIEN]: 'Scanner pelvien',
  [ExamenNature.IRM_CARDIAQUE]: 'IRM cardiaque',
  [ExamenNature.IRM_ABDOMINALE]: 'IRM abdominale',
  [ExamenNature.IRM_COLONNE]: 'IRM du rachis',
  [ExamenNature.ECHO_THYROIDIENNE]: 'Échographie thyroïdienne',
  [ExamenNature.ECHO_VASCULAIRE]: 'Échographie vasculaire',
  [ExamenNature.ECHO_OBSTETRICALE]: 'Échographie obstétricale',
  [ExamenNature.RADIO_COLONNE]: 'Radiographie du rachis',
  [ExamenNature.RADIO_MEMBRES]: 'Radiographie des membres',
  [ExamenNature.RADIO_CRANE]: 'Radiographie du crâne',
  [ExamenNature.RADIO_SINUS]: 'Radiographie des sinus',
  [ExamenNature.HEMOCULTURE]: 'Hémoculture',
  [ExamenNature.URINOCULTURE]: 'Urinoculture',
  [ExamenNature.ANTIBIOGRAMME]: 'Antibiogramme',
  [ExamenNature.PCR]: 'PCR',
  [ExamenNature.CULTURE_URINE]: 'Culture d’urine',
  [ExamenNature.CULTURE_EXPECTORATION]: 'Culture d’expectoration',
  [ExamenNature.CULTURE_LCR]: 'Culture de LCR',
  [ExamenNature.CULTURE_PLAIES]: 'Culture de plaies',
  [ExamenNature.CULTURE_SANG]: 'Culture de sang',
  [ExamenNature.CULTURE_SELLES]: 'Culture de selles',
  [ExamenNature.CULTURE_SECRETIONS]: 'Culture de sécrétions',
  [ExamenNature.CULTURE_PUS]: 'Culture de pus',
  [ExamenNature.ECBU]: 'ECBU',
  [ExamenNature.ECG]: 'ECG',
  [ExamenNature.HOLTER]: 'Holter ECG',
  [ExamenNature.ETT]: 'Échographie trans-thoracique',
  [ExamenNature.ETO]: 'Échographie trans-œsophagienne',
  [ExamenNature.TEST_EFFORT]: 'Test d’effort',
  [ExamenNature.HOLTER_TENSION]: 'Holter tensionnel',
  [ExamenNature.CORONAROGRAPHIE]: 'Coronarographie',
  [ExamenNature.ANGIOGRAPHIE]: 'Angiographie',
  [ExamenNature.SCINTIGRAPHIE_CARDIAQUE]: 'Scintigraphie cardiaque',
  [ExamenNature.ECHOCARDIOGRAMME_STRESS]: 'Échocardiogramme de stress',
  [ExamenNature.TEST_PHARMACOLOGIQUE]: 'Test pharmacologique',
  [ExamenNature.CATHETERISME_CARDIAQUE]: 'Cathétérisme cardiaque',
  [ExamenNature.ABLATION]: 'Ablation',
  [ExamenNature.POSE_STENT]: 'Pose de stent',
  [ExamenNature.POSE_PACEMAKER]: 'Pose de pacemaker',
  [ExamenNature.POSE_DEFIBRILLATEUR]: 'Pose de défibrillateur',
  [ExamenNature.EEG]: 'EEG',
  [ExamenNature.EMG]: 'EMG',
  [ExamenNature.PEV]: 'PEV',
  [ExamenNature.PEA]: 'PEA',
  [ExamenNature.PES]: 'PES',
  [ExamenNature.DOPPLER_TRANSCRANIEN]: 'Doppler transcrânien',
  [ExamenNature.DOPPLER_CAROTIDIEN]: 'Doppler carotidien',
  [ExamenNature.DOPPLER_VERTEBRAL]: 'Doppler vertébral',
  [ExamenNature.ANGIOGRAPHIE_CEREBRALE]: 'Angiographie cérébrale',
  [ExamenNature.PONCTION_LOMBAIRE]: 'Ponction lombaire',
  [ExamenNature.BIOPSIE_MUSCULAIRE]: 'Biopsie musculaire',
  [ExamenNature.BIOPSIE_NERVEUSE]: 'Biopsie nerveuse',
  [ExamenNature.FOGD]: 'FOGD',
  [ExamenNature.PET_SCANNER]: 'PET-Scanner',
  [ExamenNature.IMMUNOHISTOCHIMIE]: 'Immunohistochimie',
  [ExamenNature.ANATOMIE_PATHOLOGIQUE]: 'Anatomopathologie',
  [ExamenNature.CYTOLOGIE_URINAIRE]: 'Cytologie urinaire',
  [ExamenNature.TEST_GENETIQUE]: 'Test génétique',
  [ExamenNature.SEQUENCAGE_ADN]: 'Séquençage ADN',
  [ExamenNature.PCR_QUANTITATIVE]: 'PCR quantitative',
  [ExamenNature.FISH]: 'FISH',
  [ExamenNature.CA_125]: 'CA 125',
  [ExamenNature.CA_19_9]: 'CA 19-9',
  [ExamenNature.CEA]: 'CEA',
  [ExamenNature.AFP]: 'AFP',
  [ExamenNature.PSA_LIBRE]: 'PSA libre',
  [ExamenNature.EXAMEN_ORL]: 'Examen ORL',
};

const EXAMEN_NATURE_UNITS: Partial<Record<ExamenNature, string>> = {
  [ExamenNature.CRP]: 'mg/L',
  [ExamenNature.GLUCOSE]: 'g/L',
  [ExamenNature.CREATININE]: 'mg/dL',
  [ExamenNature.ALAT]: 'U/L',
  [ExamenNature.ASAT]: 'U/L',
  [ExamenNature.BILI_T]: 'mg/dL',
  [ExamenNature.CHOLESTEROL]: 'mg/dL',
  [ExamenNature.TRIGLYCERIDES]: 'mg/dL',
  [ExamenNature.TSH]: 'mIU/L',
  [ExamenNature.TROPONINE]: 'ng/mL',
  [ExamenNature.BNP]: 'pg/mL',
  [ExamenNature.PSA]: 'ng/mL',
  [ExamenNature.FERRITINE]: 'ng/mL',
  [ExamenNature.VITAMINE_D]: 'ng/mL',
  [ExamenNature.HEMOGLOBINE]: 'g/dL',
  [ExamenNature.PLAQUETTES]: 'G/L',
  [ExamenNature.LEUCOCYTES]: 'G/L',
  [ExamenNature.UREE]: 'g/L',
  [ExamenNature.ACIDE_URIQUE]: 'mg/dL',
  [ExamenNature.CALCIUM]: 'mmol/L',
  [ExamenNature.PHOSPHORE]: 'mmol/L',
  [ExamenNature.MAGNESIUM]: 'mmol/L',
  [ExamenNature.SODIUM]: 'mmol/L',
  [ExamenNature.POTASSIUM]: 'mmol/L',
  [ExamenNature.CHLORURE]: 'mmol/L',
  [ExamenNature.VS]: 'mm/h',
};

const EXAMEN_NATURE_REFERENCE_RANGES: Partial<Record<ExamenNature, string>> = {
  [ExamenNature.CRP]: '< 5',
  [ExamenNature.GLUCOSE]: '0.7 - 1.1',
  [ExamenNature.CREATININE]: '0.7 - 1.3',
  [ExamenNature.ALAT]: '7 - 55',
  [ExamenNature.ASAT]: '8 - 48',
  [ExamenNature.BILI_T]: '0.3 - 1.2',
  [ExamenNature.CHOLESTEROL]: '< 200',
  [ExamenNature.TRIGLYCERIDES]: '< 150',
  [ExamenNature.TSH]: '0.4 - 4.0',
  [ExamenNature.TROPONINE]: '< 0.04',
  [ExamenNature.BNP]: '< 100',
  [ExamenNature.PSA]: '< 4.0',
  [ExamenNature.FERRITINE]: '30 - 400',
  [ExamenNature.VITAMINE_D]: '30 - 100',
  [ExamenNature.VS]: '< 20',
};

const BIOLOGIE_GROUPS: ExamenNatureGroup[] = [
  {
    subCategory: 'Hématologie',
    natures: [
      ExamenNature.NFS,
      ExamenNature.HEMOGLOBINE,
      ExamenNature.PLAQUETTES,
      ExamenNature.LEUCOCYTES,
      ExamenNature.VS,
    ],
  },
  {
    subCategory: 'Biochimie',
    natures: [
      ExamenNature.GLUCOSE,
      ExamenNature.CREATININE,
      ExamenNature.UREE,
      ExamenNature.ACIDE_URIQUE,
      ExamenNature.CALCIUM,
      ExamenNature.PHOSPHORE,
      ExamenNature.MAGNESIUM,
      ExamenNature.SODIUM,
      ExamenNature.POTASSIUM,
      ExamenNature.CHLORURE,
      ExamenNature.ALAT,
      ExamenNature.ASAT,
      ExamenNature.BILI_T,
      ExamenNature.CHOLESTEROL,
      ExamenNature.TRIGLYCERIDES,
    ],
  },
  {
    subCategory: 'Inflammation et carences',
    natures: [
      ExamenNature.CRP,
      ExamenNature.FERRITINE,
      ExamenNature.VITAMINE_D,
    ],
  },
  {
    subCategory: 'Hormones et marqueurs',
    natures: [
      ExamenNature.TSH,
      ExamenNature.TROPONINE,
      ExamenNature.BNP,
      ExamenNature.PSA,
    ],
  },
  {
    subCategory: 'Sérologie',
    natures: [ExamenNature.WIDAL],
  },
  {
    subCategory: 'Parasitologie',
    natures: [ExamenNature.GOUTTE_EPAISSE],
  },
];

const IMAGERIE_GROUPS: ExamenNatureGroup[] = [
  {
    subCategory: 'Radiologie',
    natures: [
      ExamenNature.RADIO_THORAX,
      ExamenNature.RADIO_ABDOMEN,
      ExamenNature.RADIO_COLONNE,
      ExamenNature.RADIO_MEMBRES,
      ExamenNature.RADIO_CRANE,
      ExamenNature.RADIO_SINUS,
      ExamenNature.MAMMOGRAPHIE,
    ],
  },
  {
    subCategory: 'Scanner',
    natures: [
      ExamenNature.SCANNER_CEREBRAL,
      ExamenNature.SCANNER_THORAX,
      ExamenNature.SCANNER_ABDOMEN,
      ExamenNature.SCANNER_PELVIEN,
    ],
  },
  {
    subCategory: 'IRM',
    natures: [
      ExamenNature.IRM_CEREBRALE,
      ExamenNature.IRM_CARDIAQUE,
      ExamenNature.IRM_ABDOMINALE,
      ExamenNature.IRM_COLONNE,
    ],
  },
  {
    subCategory: 'Échographie',
    natures: [
      ExamenNature.ECHO_ABDOMINALE,
      ExamenNature.ECHO_CARDIAQUE,
      ExamenNature.ECHO_THYROIDIENNE,
      ExamenNature.ECHO_VASCULAIRE,
      ExamenNature.ECHO_OBSTETRICALE,
    ],
  },
];

const MICROBIOLOGIE_GROUPS: ExamenNatureGroup[] = [
  {
    subCategory: 'Cultures et prélèvements',
    natures: [
      ExamenNature.HEMOCULTURE,
      ExamenNature.URINOCULTURE,
      ExamenNature.CULTURE_URINE,
      ExamenNature.CULTURE_EXPECTORATION,
      ExamenNature.CULTURE_LCR,
      ExamenNature.CULTURE_PLAIES,
      ExamenNature.CULTURE_SANG,
      ExamenNature.CULTURE_SELLES,
      ExamenNature.CULTURE_SECRETIONS,
      ExamenNature.CULTURE_PUS,
      ExamenNature.ECBU,
    ],
  },
  {
    subCategory: 'Biologie moléculaire',
    natures: [ExamenNature.PCR],
  },
  {
    subCategory: 'Sensibilité bactérienne',
    natures: [ExamenNature.ANTIBIOGRAMME],
  },
];

const CARDIO_GROUPS: ExamenNatureGroup[] = [
  {
    subCategory: 'Explorations non invasives',
    natures: [
      ExamenNature.ECG,
      ExamenNature.HOLTER,
      ExamenNature.ETT,
      ExamenNature.ETO,
      ExamenNature.TEST_EFFORT,
      ExamenNature.HOLTER_TENSION,
      ExamenNature.ECHOCARDIOGRAMME_STRESS,
      ExamenNature.TEST_PHARMACOLOGIQUE,
      ExamenNature.SCINTIGRAPHIE_CARDIAQUE,
    ],
  },
  {
    subCategory: 'Cardiologie interventionnelle',
    natures: [
      ExamenNature.CORONAROGRAPHIE,
      ExamenNature.ANGIOGRAPHIE,
      ExamenNature.CATHETERISME_CARDIAQUE,
      ExamenNature.ABLATION,
      ExamenNature.POSE_STENT,
      ExamenNature.POSE_PACEMAKER,
      ExamenNature.POSE_DEFIBRILLATEUR,
    ],
  },
];

const NEURO_GROUPS: ExamenNatureGroup[] = [
  {
    subCategory: 'Explorations neurophysiologiques',
    natures: [
      ExamenNature.EEG,
      ExamenNature.EMG,
      ExamenNature.PEV,
      ExamenNature.PEA,
      ExamenNature.PES,
    ],
  },
  {
    subCategory: 'Explorations vasculaires et invasives',
    natures: [
      ExamenNature.DOPPLER_TRANSCRANIEN,
      ExamenNature.DOPPLER_CAROTIDIEN,
      ExamenNature.DOPPLER_VERTEBRAL,
      ExamenNature.ANGIOGRAPHIE_CEREBRALE,
      ExamenNature.PONCTION_LOMBAIRE,
      ExamenNature.BIOPSIE_MUSCULAIRE,
      ExamenNature.BIOPSIE_NERVEUSE,
    ],
  },
];

const AUTRE_GROUPS: ExamenNatureGroup[] = [
  {
    subCategory: 'Endoscopie',
    natures: [
      ExamenNature.FOGD,
      ExamenNature.COLOSCOPIE,
      ExamenNature.BRONCHOSCOPIE,
      ExamenNature.SIGMOIDOSCOPIE,
      ExamenNature.RECTOSCOPIE,
      ExamenNature.LARYNGOSCOPIE,
      ExamenNature.RHINOSCOPIE,
      ExamenNature.CYSTOSCOPIE,
      ExamenNature.HYSTEROSCOPIE,
      ExamenNature.LAPAROSCOPIE,
    ],
  },
  {
    subCategory: 'Médecine nucléaire',
    natures: [
      ExamenNature.SCINTIGRAPHIE_OSSEUSE,
      ExamenNature.SCINTIGRAPHIE_RENALE,
      ExamenNature.SCINTIGRAPHIE_THYROIDIENNE,
      ExamenNature.SCINTIGRAPHIE_PULMONAIRE,
      ExamenNature.PET_SCANNER,
      ExamenNature.SCINTIGRAPHIE_MYOCARDIQUE,
      ExamenNature.SCINTIGRAPHIE_CEREBRALE,
      ExamenNature.SCINTIGRAPHIE_HEPATIQUE,
    ],
  },
  {
    subCategory: 'Anatomopathologie',
    natures: [
      ExamenNature.BIOPSIE,
      ExamenNature.CYTOLOGIE,
      ExamenNature.HISTOLOGIE,
      ExamenNature.IMMUNOHISTOCHIMIE,
      ExamenNature.ANATOMIE_PATHOLOGIQUE,
      ExamenNature.CYTOLOGIE_URINAIRE,
    ],
  },
  {
    subCategory: 'Génétique et moléculaire',
    natures: [
      ExamenNature.CARYOTYPE,
      ExamenNature.TEST_GENETIQUE,
      ExamenNature.SEQUENCAGE_ADN,
      ExamenNature.PCR_QUANTITATIVE,
      ExamenNature.FISH,
      ExamenNature.MICROARRAY,
    ],
  },
  {
    subCategory: 'Immunologie',
    natures: [
      ExamenNature.TEST_ALLERGIE,
      ExamenNature.AUTO_ANTICORPS,
      ExamenNature.IMMUNOGLOBULINES,
      ExamenNature.COMPLEMENT,
      ExamenNature.TEST_CUTANE,
      ExamenNature.TEST_PRICKS,
      ExamenNature.TEST_PATCH,
      ExamenNature.TEST_PROVOCATION,
    ],
  },
  {
    subCategory: 'Oncologie',
    natures: [
      ExamenNature.MARQUEUR_TUMORAL,
      ExamenNature.CA_125,
      ExamenNature.CA_19_9,
      ExamenNature.CEA,
      ExamenNature.AFP,
      ExamenNature.PSA_LIBRE,
    ],
  },
  {
    subCategory: 'Autres spécialités',
    natures: [
      ExamenNature.TEST_FERTILITE,
      ExamenNature.EXAMEN_OPHTALMOLOGIQUE,
      ExamenNature.EXAMEN_ORL,
      ExamenNature.EXAMEN_DERMATOLOGIQUE,
      ExamenNature.EXAMEN_GYNECOLOGIQUE,
      ExamenNature.EXAMEN_UROLOGIQUE,
      ExamenNature.EXAMEN_RHUMATOLOGIQUE,
      ExamenNature.EXAMEN_ENDOCRINOLOGIQUE,
      ExamenNature.EXAMEN_PEDIATRIQUE,
      ExamenNature.EXAMEN_GERIATRIQUE,
      ExamenNature.AUTRE,
    ],
  },
];

const EXAMEN_NATURE_GROUPS_BY_TYPE: Record<ExamenType, ExamenNatureGroup[]> = {
  [ExamenType.BIOLOGIE]: BIOLOGIE_GROUPS,
  [ExamenType.IMAGERIE]: IMAGERIE_GROUPS,
  [ExamenType.MICROBIOLOGIE]: MICROBIOLOGIE_GROUPS,
  [ExamenType.CARDIO]: CARDIO_GROUPS,
  [ExamenType.NEURO]: NEURO_GROUPS,
  [ExamenType.AUTRE]: AUTRE_GROUPS,
};

const ACRONYM_SEGMENTS = new Set([
  'ALAT',
  'ASAT',
  'BNP',
  'CEA',
  'CRP',
  'ECBU',
  'ECG',
  'EEG',
  'EMG',
  'ETO',
  'ETT',
  'FISH',
  'FOGD',
  'LCR',
  'NFS',
  'PCR',
  'PEA',
  'PES',
  'PET',
  'PEV',
  'PSA',
  'TSH',
  'VS',
]);

function humanizeExamenNatureLabel(code: ExamenNature): string {
  const override = EXAMEN_NATURE_LABEL_OVERRIDES[code];
  if (override) {
    return override;
  }

  return code
    .split('_')
    .map((segment) => {
      if (ACRONYM_SEGMENTS.has(segment) || segment.length <= 3) {
        return segment;
      }

      return `${segment.charAt(0)}${segment.slice(1).toLowerCase()}`;
    })
    .join(' ');
}

function buildNatureReferencesForType(
  type: ExamenType,
): ExamenNatureReference[] {
  const typeInfo = EXAMEN_TYPE_REFERENCES[type];
  const groups = EXAMEN_NATURE_GROUPS_BY_TYPE[type];

  return groups.flatMap((group, groupIndex) =>
    group.natures.map((nature, natureIndex) => {
      const label = humanizeExamenNatureLabel(nature);

      return {
        code: nature,
        label,
        description: label,
        descriptionFR: label,
        type,
        category: typeInfo.category,
        subCategory: group.subCategory,
        unite: EXAMEN_NATURE_UNITS[nature],
        valeurNormale: EXAMEN_NATURE_REFERENCE_RANGES[nature],
        sortOrder: groupIndex * 100 + natureIndex,
      };
    }),
  );
}

const EXAMEN_NATURE_REFERENCES = Object.values(ExamenType).flatMap((type) =>
  buildNatureReferencesForType(type),
);

export const EXAMEN_TYPE_MAPPING = EXAMEN_TYPE_REFERENCES;

export const EXAMEN_NATURE_MAPPING = Object.fromEntries(
  EXAMEN_NATURE_REFERENCES.map((reference) => [reference.code, reference]),
) as Record<ExamenNature, ExamenNatureReference>;

export const EXAMEN_NATURES_BY_SPECIALITY = Object.fromEntries(
  Object.entries(EXAMEN_NATURE_GROUPS_BY_TYPE).map(([type, groups]) => [
    type,
    groups.flatMap((group) => group.natures),
  ]),
) as Record<ExamenType, ExamenNature[]>;

export const getExamenTypeInfo = (type: ExamenType) => {
  return EXAMEN_TYPE_MAPPING[type] || EXAMEN_TYPE_MAPPING[ExamenType.AUTRE];
};

export const getExamenNatureInfo = (nature: ExamenNature) => {
  return EXAMEN_NATURE_MAPPING[nature] || EXAMEN_NATURE_MAPPING[ExamenNature.NFS];
};

export const getExamenTypesByCategory = (category: string) => {
  return Object.values(EXAMEN_TYPE_MAPPING).filter(
    (info) => info.category === category,
  );
};

export const getExamenNaturesByType = (type: ExamenType) => {
  const natures = EXAMEN_NATURES_BY_SPECIALITY[type] || [];
  return natures.map((nature) => getExamenNatureInfo(nature));
};

export const getNaturesBySpeciality = (speciality: ExamenType) => {
  return EXAMEN_NATURES_BY_SPECIALITY[speciality] || [];
};

export const isExamenNatureAllowedForType = (
  type: ExamenType,
  nature: ExamenNature,
) => {
  return (EXAMEN_NATURES_BY_SPECIALITY[type] || []).includes(nature);
};

export const getExamenReferential = () => {
  const types = Object.values(EXAMEN_TYPE_MAPPING).map((info) => ({
    ...info,
    naturesCount: (EXAMEN_NATURES_BY_SPECIALITY[info.code] || []).length,
  }));

  return {
    version: '2026-05-12-task4',
    generatedAt: new Date().toISOString(),
    types,
    natures: EXAMEN_NATURE_REFERENCES,
    naturesByType: Object.fromEntries(
      Object.values(ExamenType).map((type) => [type, getExamenNaturesByType(type)]),
    ) as Record<ExamenType, ExamenNatureReference[]>,
    defaultNatureByType: Object.fromEntries(
      Object.values(ExamenType)
        .map((type) => {
          const [firstNature] = EXAMEN_NATURES_BY_SPECIALITY[type] || [];
          return firstNature ? [type, firstNature] : null;
        })
        .filter((entry): entry is [ExamenType, ExamenNature] => entry !== null),
    ) as Partial<Record<ExamenType, ExamenNature>>,
  };
};
