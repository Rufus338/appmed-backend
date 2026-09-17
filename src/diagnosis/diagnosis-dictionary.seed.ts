/**
 * 🌍 Référentiel diagnostic système (userId = null).
 *
 * Sous-ensemble à fort volume volontairement non exhaustif (pas d'import CIM-10
 * complet — plus de 70 000 entrées disproportionnées). Chaque hôpital peut
 * enrichir son propre périmètre ; le texte clinique libre reste toujours possible.
 *
 * Les codes CIM-10 fournis sont indicatifs (version CIM10-2019-FR). Ils servent
 * de pivot d'agrégation, jamais de vérité médico-légale : le texte d'origine
 * (`clinical_diagnosis.origin`) fait foi.
 */

export interface DiagnosisSeedEntry {
  code: string;
  label: string;
  cim10Code?: string;
  cim10Parent?: string;
  synonymes?: string[];
  categorie: string;
  estChronique?: boolean;
  estSurveillance?: boolean;
  ordre?: number;
}

export const DIAGNOSIS_SYSTEME: DiagnosisSeedEntry[] = [
  // ===== PALUDISME =====
  { code: 'PALUDISME', label: 'Paludisme', cim10Code: 'B54', cim10Parent: 'B50-B54', synonymes: ['Malaria', 'Accès palustre'], categorie: 'PARASITOSE', estSurveillance: true, ordre: 10 },
  { code: 'PALUDISME_SIMPLE', label: 'Paludisme simple', cim10Code: 'B50.9', cim10Parent: 'B50', synonymes: ['Paludisme non compliqué'], categorie: 'PARASITOSE', estSurveillance: true, ordre: 11 },
  { code: 'PALUDISME_GRAVE', label: 'Paludisme grave', cim10Code: 'B50.0', cim10Parent: 'B50', synonymes: ['Neuropaludisme', 'Paludisme sévère'], categorie: 'PARASITOSE', estSurveillance: true, ordre: 12 },
  { code: 'PALUDISME_FALCIPARUM', label: 'Paludisme à Plasmodium falciparum', cim10Code: 'B50.9', cim10Parent: 'B50', categorie: 'PARASITOSE', estSurveillance: true, ordre: 13 },

  // ===== INFECTIONS RESPIRATOIRES =====
  { code: 'PNEUMONIE', label: 'Pneumonie, sans précision', cim10Code: 'J18.9', cim10Parent: 'J18', synonymes: ['Pneumopathie', 'Infection pulmonaire'], categorie: 'RESPIRATOIRE', ordre: 20 },
  { code: 'BRONCHOPNEUMONIE', label: 'Bronchopneumonie', cim10Code: 'J18.0', cim10Parent: 'J18', categorie: 'RESPIRATOIRE', ordre: 21 },
  { code: 'BRONCHITE_AIGUE', label: 'Bronchite aiguë', cim10Code: 'J20.9', cim10Parent: 'J20', synonymes: ['Bronchite'], categorie: 'RESPIRATOIRE', ordre: 22 },
  { code: 'BRONCHIOLITE', label: 'Bronchiolite aiguë', cim10Code: 'J21.9', cim10Parent: 'J21', categorie: 'RESPIRATOIRE', ordre: 23 },
  { code: 'RHINOPHARYNGITE', label: 'Rhinopharyngite aiguë', cim10Code: 'J00', synonymes: ['Rhume', 'Infection ORL'], categorie: 'RESPIRATOIRE', ordre: 24 },
  { code: 'ANGINE', label: 'Angine', cim10Code: 'J03.9', cim10Parent: 'J03', synonymes: ['Amygdalite'], categorie: 'RESPIRATOIRE', ordre: 25 },
  { code: 'SINUSITE', label: 'Sinusite', cim10Code: 'J01.9', cim10Parent: 'J01', categorie: 'RESPIRATOIRE', ordre: 26 },
  { code: 'OTITE_MOYENNE', label: 'Otite moyenne', cim10Code: 'H66.9', cim10Parent: 'H66', synonymes: ['Otite'], categorie: 'ORL', ordre: 27 },
  { code: 'BPCO', label: 'Bronchopneumopathie chronique obstructive', cim10Code: 'J44.9', cim10Parent: 'J44', synonymes: ['BPCO'], categorie: 'RESPIRATOIRE', estChronique: true, ordre: 28 },
  { code: 'ASTHME', label: 'Asthme', cim10Code: 'J45.9', cim10Parent: 'J45', categorie: 'RESPIRATOIRE', estChronique: true, ordre: 29 },
  { code: 'INSUFFISANCE_RESPIRATOIRE', label: 'Insuffisance respiratoire', cim10Code: 'J96.9', cim10Parent: 'J96', categorie: 'RESPIRATOIRE', estChronique: true, ordre: 30 },

  // ===== TUBERCULOSE =====
  { code: 'TUBERCULOSE', label: 'Tuberculose', cim10Code: 'A15.9', cim10Parent: 'A15', synonymes: ['TB', 'Bacillose'], categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 40 },
  { code: 'TUBERCULOSE_PULMONAIRE', label: 'Tuberculose pulmonaire', cim10Code: 'A15.0', cim10Parent: 'A15', synonymes: ['TB pulmonaire'], categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 41 },
  { code: 'TUBERCULOSE_EXTRAPULMONAIRE', label: 'Tuberculose extrapulmonaire', cim10Code: 'A18.3', cim10Parent: 'A18', categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 42 },

  // ===== VIH / INFECTIONS =====
  { code: 'VIH', label: 'Infection à VIH', cim10Code: 'B24', synonymes: ['VIH', 'HIV'], categorie: 'INFECTIEUSE', estChronique: true, estSurveillance: true, ordre: 50 },
  { code: 'HEPATITE_B', label: 'Hépatite virale B', cim10Code: 'B16.9', cim10Parent: 'B16', synonymes: ['VHB'], categorie: 'INFECTIEUSE', estChronique: true, ordre: 51 },
  { code: 'HEPATITE_C', label: 'Hépatite virale C', cim10Code: 'B17.1', cim10Parent: 'B17', synonymes: ['VHC'], categorie: 'INFECTIEUSE', estChronique: true, ordre: 52 },
  { code: 'TYPHOIDE', label: 'Fièvre typhoïde', cim10Code: 'A01.0', cim10Parent: 'A01', synonymes: ['Salmonellose typhique'], categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 53 },
  { code: 'SEPSIS', label: 'Sepsis', cim10Code: 'A41.9', cim10Parent: 'A41', synonymes: ['Septicémie'], categorie: 'INFECTIEUSE', ordre: 54 },
  { code: 'TETANOS', label: 'Tétanos', cim10Code: 'A35', categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 55 },
  { code: 'ROUGEOLE', label: 'Rougeole', cim10Code: 'B05.9', cim10Parent: 'B05', categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 56 },
  { code: 'DENGUE', label: 'Dengue', cim10Code: 'A90', categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 57 },
  { code: 'COVID19', label: 'COVID-19', cim10Code: 'U07.1', synonymes: ['Coronavirus', 'SARS-CoV-2'], categorie: 'INFECTIEUSE', estSurveillance: true, ordre: 58 },

  // ===== DIARRHÉES / DIGESTIF =====
  { code: 'GASTROENTERITE', label: 'Gastro-entérite aiguë', cim10Code: 'A09.9', cim10Parent: 'A09', synonymes: ['Gastro', 'Diarrhée aiguë'], categorie: 'DIGESTIF', ordre: 60 },
  { code: 'DIARRHEE_INFANTILE', label: 'Diarrhée infectieuse du nourrisson', cim10Code: 'A09.0', cim10Parent: 'A09', categorie: 'PEDIATRIE', ordre: 61 },
  { code: 'AMOEBIASE', label: 'Amœbiase intestinale', cim10Code: 'A06.0', cim10Parent: 'A06', synonymes: ['Amibiase'], categorie: 'PARASITOSE', ordre: 62 },
  { code: 'GIARDIASE', label: 'Giardiase', cim10Code: 'A07.1', cim10Parent: 'A07', categorie: 'PARASITOSE', ordre: 63 },
  { code: 'GASTRITE', label: 'Gastrite', cim10Code: 'K29.7', cim10Parent: 'K29', categorie: 'DIGESTIF', ordre: 64 },
  { code: 'ULCERE_GASTRIQUE', label: 'Ulcère gastrique', cim10Code: 'K25.9', cim10Parent: 'K25', categorie: 'DIGESTIF', estChronique: true, ordre: 65 },
  { code: 'ULCERE_DUODENAL', label: 'Ulcère duodénal', cim10Code: 'K26.9', cim10Parent: 'K26', categorie: 'DIGESTIF', estChronique: true, ordre: 66 },
  { code: 'RGO', label: 'Reflux gastro-œsophagien', cim10Code: 'K21.9', cim10Parent: 'K21', synonymes: ['RGO'], categorie: 'DIGESTIF', estChronique: true, ordre: 67 },
  { code: 'APPENDICITE', label: 'Appendicite aiguë', cim10Code: 'K35.8', cim10Parent: 'K35', categorie: 'DIGESTIF', ordre: 68 },
  { code: 'OCCLUSION_INTESTINALE', label: 'Occlusion intestinale', cim10Code: 'K56.6', cim10Parent: 'K56', categorie: 'DIGESTIF', ordre: 69 },
  { code: 'HEMORROIDES', label: 'Hémorroïdes', cim10Code: 'K64.9', cim10Parent: 'K64', categorie: 'DIGESTIF', ordre: 70 },
  { code: 'CIRRHOSE', label: 'Cirrhose hépatique', cim10Code: 'K74.6', cim10Parent: 'K74', categorie: 'DIGESTIF', estChronique: true, ordre: 71 },
  { code: 'PANCREATITE_AIGUE', label: 'Pancréatite aiguë', cim10Code: 'K85.9', cim10Parent: 'K85', categorie: 'DIGESTIF', ordre: 72 },
  { code: 'CHOLECYSTITE', label: 'Cholécystite aiguë', cim10Code: 'K81.0', cim10Parent: 'K81', categorie: 'DIGESTIF', ordre: 73 },

  // ===== MALNUTRITION / MÉTABOLISME =====
  { code: 'MALNUTRITION', label: 'Malnutrition protéino-énergétique', cim10Code: 'E46', categorie: 'NUTRITION', estSurveillance: true, ordre: 80 },
  { code: 'MALNUTRITION_AIGUE_SEVERE', label: 'Malnutrition aiguë sévère', cim10Code: 'E43', categorie: 'NUTRITION', estSurveillance: true, ordre: 81 },
  { code: 'ANEMIE', label: 'Anémie', cim10Code: 'D64.9', cim10Parent: 'D64', categorie: 'HEMATOLOGIE', ordre: 82 },
  { code: 'ANEMIE_FERRIPRIVE', label: 'Anémie ferriprive', cim10Code: 'D50.9', cim10Parent: 'D50', synonymes: ['Anémie par carence en fer'], categorie: 'HEMATOLOGIE', estChronique: true, ordre: 83 },
  { code: 'OBESITE', label: 'Obésité', cim10Code: 'E66.9', cim10Parent: 'E66', categorie: 'METABOLIQUE', estChronique: true, ordre: 84 },
  { code: 'DESHYDRATATION', label: 'Déshydratation', cim10Code: 'E86', categorie: 'METABOLIQUE', ordre: 85 },

  // ===== CARDIOVASCULAIRE =====
  { code: 'HTA', label: 'Hypertension artérielle', cim10Code: 'I10', synonymes: ['HTA', 'Hypertension'], categorie: 'CARDIOVASCULAIRE', estChronique: true, ordre: 90 },
  { code: 'HTA_GRAVIDIQUE', label: 'Hypertension artérielle gravidique', cim10Code: 'O13', cim10Parent: 'O13', synonymes: ['HTA de la grossesse'], categorie: 'OBSTETRIQUE', ordre: 91 },
  { code: 'PREECLAMPSIE', label: 'Pré-éclampsie', cim10Code: 'O14.9', cim10Parent: 'O14', synonymes: ['Toxémie gravidique'], categorie: 'OBSTETRIQUE', estSurveillance: true, ordre: 92 },
  { code: 'ECLAMPSIE', label: 'Éclampsie', cim10Code: 'O15.9', cim10Parent: 'O15', categorie: 'OBSTETRIQUE', estSurveillance: true, ordre: 93 },
  { code: 'INSUFFISANCE_CARDIAQUE', label: 'Insuffisance cardiaque', cim10Code: 'I50.9', cim10Parent: 'I50', categorie: 'CARDIOVASCULAIRE', estChronique: true, ordre: 94 },
  { code: 'IDM', label: 'Infarctus du myocarde', cim10Code: 'I21.9', cim10Parent: 'I21', synonymes: ['IDM', 'Crise cardiaque'], categorie: 'CARDIOVASCULAIRE', ordre: 95 },
  { code: 'ANGOR', label: 'Angine de poitrine', cim10Code: 'I20.9', cim10Parent: 'I20', synonymes: ['Angor'], categorie: 'CARDIOVASCULAIRE', estChronique: true, ordre: 96 },
  { code: 'ACV', label: 'Accident vasculaire cérébral', cim10Code: 'I64', synonymes: ['AVC'], categorie: 'NEUROLOGIE', ordre: 97 },
  { code: 'THROMBOSE_VEINEUSE', label: 'Thrombose veineuse profonde', cim10Code: 'I80.2', cim10Parent: 'I80', synonymes: ['TVP', 'Phlébite'], categorie: 'CARDIOVASCULAIRE', ordre: 98 },
  { code: 'EMBOLIE_PULMONAIRE', label: 'Embolie pulmonaire', cim10Code: 'I26.9', cim10Parent: 'I26', categorie: 'CARDIOVASCULAIRE', ordre: 99 },

  // ===== DIABÈTE / ENDOCRINOLOGIE =====
  { code: 'DIABETE', label: 'Diabète', cim10Code: 'E14.9', cim10Parent: 'E14', synonymes: ['Diabète sucré'], categorie: 'ENDOCRINOLOGIE', estChronique: true, ordre: 100 },
  { code: 'DIABETE_TYPE2', label: 'Diabète de type 2', cim10Code: 'E11.9', cim10Parent: 'E11', synonymes: ['DT2'], categorie: 'ENDOCRINOLOGIE', estChronique: true, ordre: 101 },
  { code: 'DIABETE_TYPE1', label: 'Diabète de type 1', cim10Code: 'E10.9', cim10Parent: 'E10', synonymes: ['DT1'], categorie: 'ENDOCRINOLOGIE', estChronique: true, ordre: 102 },
  { code: 'DIABETE_GESTATIONNEL', label: 'Diabète gestationnel', cim10Code: 'O24.4', cim10Parent: 'O24', categorie: 'OBSTETRIQUE', ordre: 103 },
  { code: 'HYPOTHYROIDIE', label: 'Hypothyroïdie', cim10Code: 'E03.9', cim10Parent: 'E03', categorie: 'ENDOCRINOLOGIE', estChronique: true, ordre: 104 },
  { code: 'HYPERTHYROIDIE', label: 'Hyperthyroïdie', cim10Code: 'E05.9', cim10Parent: 'E05', categorie: 'ENDOCRINOLOGIE', estChronique: true, ordre: 105 },

  // ===== HÉMATOLOGIE (DRÉPANOCYTOSE) =====
  { code: 'DREPANOCYTOSE', label: 'Drépanocytose', cim10Code: 'D57.1', cim10Parent: 'D57', synonymes: ['Anémie falciforme'], categorie: 'HEMATOLOGIE', estChronique: true, ordre: 110 },
  { code: 'CRISE_VASO_OCCLUSIVE', label: "Crise vaso-occlusive drépanocytaire", cim10Code: 'D57.0', cim10Parent: 'D57', synonymes: ['Crise drépanocytaire'], categorie: 'HEMATOLOGIE', ordre: 111 },
  { code: 'TROUBLE_COAGULATION', label: 'Trouble de la coagulation', cim10Code: 'D68.9', cim10Parent: 'D68', categorie: 'HEMATOLOGIE', ordre: 112 },

  // ===== URO-NÉPHROLOGIE =====
  { code: 'INFECTION_URINAIRE', label: 'Infection urinaire', cim10Code: 'N39.0', cim10Parent: 'N39', synonymes: ['Cystite', 'Pyélonéphrite'], categorie: 'UROLOGIQUE', ordre: 120 },
  { code: 'PYELONEPHRITE', label: 'Pyélonéphrite aiguë', cim10Code: 'N10', categorie: 'UROLOGIQUE', ordre: 121 },
  { code: 'INSUFFISANCE_RENALE', label: 'Insuffisance rénale', cim10Code: 'N19', categorie: 'NEPHROLOGIE', estChronique: true, ordre: 122 },
  { code: 'INSUFFISANCE_RENALE_CHRONIQUE', label: 'Insuffisance rénale chronique', cim10Code: 'N18.9', cim10Parent: 'N18', synonymes: ['IRC'], categorie: 'NEPHROLOGIE', estChronique: true, ordre: 123 },
  { code: 'LITHIASE_RENALE', label: 'Lithiase rénale', cim10Code: 'N20.0', cim10Parent: 'N20', synonymes: ['Calcul rénal', 'Colique néphrétique'], categorie: 'UROLOGIQUE', ordre: 124 },
  { code: 'HBP', label: 'Hypertrophie bénigne de la prostate', cim10Code: 'N40', synonymes: ['HBP', 'Prostatisme'], categorie: 'UROLOGIQUE', estChronique: true, ordre: 125 },

  // ===== GYNÉCO-OBSTÉTRIQUE =====
  { code: 'GROSSESSE_NORMALE', label: 'Grossesse normale', cim10Code: 'Z34.9', cim10Parent: 'Z34', synonymes: ['Grossesse évolutive'], categorie: 'OBSTETRIQUE', ordre: 130 },
  { code: 'MENACE_ACCOUCHEMENT_PREMATURE', label: "Menace d'accouchement prématuré", cim10Code: 'O60.0', cim10Parent: 'O60', synonymes: ['MAP'], categorie: 'OBSTETRIQUE', ordre: 131 },
  { code: 'TRAVAIL_PREMATURE', label: 'Accouchement prématuré', cim10Code: 'O60.1', cim10Parent: 'O60', categorie: 'OBSTETRIQUE', ordre: 132 },
  { code: 'HEMORRAGIE_POST_PARTUM', label: 'Hémorragie du post-partum', cim10Code: 'O72.1', cim10Parent: 'O72', synonymes: ['HPP'], categorie: 'OBSTETRIQUE', estSurveillance: true, ordre: 133 },
  { code: 'AVORTEMENT_SPONTANE', label: 'Avortement spontané', cim10Code: 'O03.9', cim10Parent: 'O03', synonymes: ['Fausse couche'], categorie: 'OBSTETRIQUE', ordre: 134 },
  { code: 'GEU', label: 'Grossesse extra-utérine', cim10Code: 'O00.9', cim10Parent: 'O00', synonymes: ['GEU'], categorie: 'OBSTETRIQUE', ordre: 135 },
  { code: 'PLACENTA_PRAEVIA', label: 'Placenta prævia', cim10Code: 'O44.1', cim10Parent: 'O44', categorie: 'OBSTETRIQUE', ordre: 136 },
  { code: 'RUPTURE_PREMATURE_MEMBRANES', label: 'Rupture prématurée des membranes', cim10Code: 'O42.9', cim10Parent: 'O42', synonymes: ['RPM'], categorie: 'OBSTETRIQUE', ordre: 137 },
  { code: 'FIBROME_UTERIN', label: 'Fibrome utérin', cim10Code: 'D25.9', cim10Parent: 'D25', synonymes: ['Myome'], categorie: 'GYNECOLOGIE', ordre: 138 },
  { code: 'KYSTE_OVARIEN', label: 'Kyste ovarien', cim10Code: 'N83.2', cim10Parent: 'N83', categorie: 'GYNECOLOGIE', ordre: 139 },
  { code: 'INFECTION_VAGINALE', label: 'Infection vaginale', cim10Code: 'N76.0', cim10Parent: 'N76', synonymes: ['Vaginite', 'Leucorrhées infectieuses'], categorie: 'GYNECOLOGIE', ordre: 140 },
  { code: 'MST', label: 'Infection sexuellement transmissible', cim10Code: 'A64', synonymes: ['IST', 'MST'], categorie: 'GYNECOLOGIE', estSurveillance: true, ordre: 141 },

  // ===== PÉDIATRIE =====
  { code: 'BRONCHIOLITE_NOURRISSON', label: 'Bronchiolite du nourrisson', cim10Code: 'J21.0', cim10Parent: 'J21', categorie: 'PEDIATRIE', ordre: 150 },
  { code: 'ICTERE_NEONATAL', label: 'Ictère néonatal', cim10Code: 'P59.9', cim10Parent: 'P59', categorie: 'NEONATOLOGIE', ordre: 151 },
  { code: 'DETRESSE_RESPIRATOIRE_NEONATALE', label: 'Détresse respiratoire néonatale', cim10Code: 'P22.9', cim10Parent: 'P22', categorie: 'NEONATOLOGIE', ordre: 152 },
  { code: 'SEPSIS_NEONATAL', label: 'Infection néonatale', cim10Code: 'P36.9', cim10Parent: 'P36', categorie: 'NEONATOLOGIE', ordre: 153 },
  { code: 'PREMATURITE', label: 'Prématurité', cim10Code: 'P07.3', cim10Parent: 'P07', categorie: 'NEONATOLOGIE', ordre: 154 },
  { code: 'ROUGEOLE_PEDIATRIQUE', label: 'Rougeole (pédiatrie)', cim10Code: 'B05.9', cim10Parent: 'B05', categorie: 'PEDIATRIE', estSurveillance: true, ordre: 155 },

  // ===== NEUROLOGIE / PSYCHIATRIE =====
  { code: 'MENINGITE', label: 'Méningite', cim10Code: 'G03.9', cim10Parent: 'G03', categorie: 'NEUROLOGIE', estSurveillance: true, ordre: 160 },
  { code: 'EPILEPSIE', label: 'Épilepsie', cim10Code: 'G40.9', cim10Parent: 'G40', synonymes: ['Convulsions chroniques'], categorie: 'NEUROLOGIE', estChronique: true, ordre: 161 },
  { code: 'CEPHALEE', label: 'Céphalée', cim10Code: 'R51', synonymes: ['Céphalées', 'Mal de tête'], categorie: 'NEUROLOGIE', ordre: 162 },
  { code: 'MIGRAINE', label: 'Migraine', cim10Code: 'G43.9', cim10Parent: 'G43', categorie: 'NEUROLOGIE', estChronique: true, ordre: 163 },
  { code: 'TROUBLE_ANXIEUX', label: 'Trouble anxieux', cim10Code: 'F41.9', cim10Parent: 'F41', synonymes: ['Anxiété'], categorie: 'PSYCHIATRIE', estChronique: true, ordre: 164 },
  { code: 'DEPRESSION', label: 'Épisode dépressif', cim10Code: 'F32.9', cim10Parent: 'F32', synonymes: ['Dépression'], categorie: 'PSYCHIATRIE', estChronique: true, ordre: 165 },
  { code: 'PSYCHOSE', label: 'Trouble psychotique', cim10Code: 'F29', categorie: 'PSYCHIATRIE', estChronique: true, ordre: 166 },

  // ===== TRAUMATOLOGIE =====
  { code: 'FRACTURE', label: 'Fracture', cim10Code: 'T14.2', categorie: 'TRAUMATOLOGIE', ordre: 170 },
  { code: 'FRACTURE_FEMUR', label: 'Fracture du fémur', cim10Code: 'S72.9', cim10Parent: 'S72', categorie: 'TRAUMATOLOGIE', ordre: 171 },
  { code: 'FRACTURE_TIBIA', label: 'Fracture du tibia', cim10Code: 'S82.2', cim10Parent: 'S82', categorie: 'TRAUMATOLOGIE', ordre: 172 },
  { code: 'FRACTURE_AVANT_BRAS', label: "Fracture de l'avant-bras", cim10Code: 'S52.9', cim10Parent: 'S52', categorie: 'TRAUMATOLOGIE', ordre: 173 },
  { code: 'PLAIE', label: 'Plaie', cim10Code: 'T14.1', categorie: 'TRAUMATOLOGIE', ordre: 174 },
  { code: 'BRULURE', label: 'Brûlure', cim10Code: 'T30.0', cim10Parent: 'T30', categorie: 'TRAUMATOLOGIE', ordre: 175 },
  { code: 'TRAUMATISME_CRANIEN', label: 'Traumatisme crânien', cim10Code: 'S09.9', cim10Parent: 'S09', categorie: 'TRAUMATOLOGIE', ordre: 176 },
  { code: 'LUXATION', label: 'Luxation', cim10Code: 'T14.3', categorie: 'TRAUMATOLOGIE', ordre: 177 },
  { code: 'ENTORSE', label: 'Entorse', cim10Code: 'T14.3', categorie: 'TRAUMATOLOGIE', ordre: 178 },

  // ===== DERMATOLOGIE =====
  { code: 'DERMATOSE', label: 'Dermatose infectieuse', cim10Code: 'L08.9', cim10Parent: 'L08', categorie: 'DERMATOLOGIE', ordre: 180 },
  { code: 'ABSCES', label: 'Abcès cutané', cim10Code: 'L02.9', cim10Parent: 'L02', categorie: 'DERMATOLOGIE', ordre: 181 },
  { code: 'GALE', label: 'Gale', cim10Code: 'B86', categorie: 'DERMATOLOGIE', estSurveillance: true, ordre: 182 },
  { code: 'MYCOSE', label: 'Mycose cutanée', cim10Code: 'B35.9', cim10Parent: 'B35', synonymes: ['Dermatophytose'], categorie: 'DERMATOLOGIE', ordre: 183 },
  { code: 'URTICAIRE', label: 'Urticaire', cim10Code: 'L50.9', cim10Parent: 'L50', categorie: 'DERMATOLOGIE', ordre: 184 },
  { code: 'ECZEMA', label: 'Eczéma', cim10Code: 'L30.9', cim10Parent: 'L30', categorie: 'DERMATOLOGIE', estChronique: true, ordre: 185 },

  // ===== RHUMATOLOGIE =====
  { code: 'ARTHROSE', label: 'Arthrose', cim10Code: 'M19.9', cim10Parent: 'M19', synonymes: ['Gonarthrose'], categorie: 'RHUMATOLOGIE', estChronique: true, ordre: 190 },
  { code: 'POLYARTHRITE_RHUMATOIDE', label: 'Polyarthrite rhumatoïde', cim10Code: 'M06.9', cim10Parent: 'M06', synonymes: ['PR'], categorie: 'RHUMATOLOGIE', estChronique: true, ordre: 191 },
  { code: 'LOMBALGIE', label: 'Lombalgie', cim10Code: 'M54.5', cim10Parent: 'M54', synonymes: ['Mal de dos'], categorie: 'RHUMATOLOGIE', ordre: 192 },
  { code: 'GOUTTE', label: 'Goutte', cim10Code: 'M10.9', cim10Parent: 'M10', categorie: 'RHUMATOLOGIE', estChronique: true, ordre: 193 },

  // ===== OPHTALMOLOGIE =====
  { code: 'CONJONCTIVITE', label: 'Conjonctivite', cim10Code: 'H10.9', cim10Parent: 'H10', categorie: 'OPHTALMOLOGIE', ordre: 200 },
  { code: 'CATARACTE', label: 'Cataracte', cim10Code: 'H26.9', cim10Parent: 'H26', categorie: 'OPHTALMOLOGIE', estChronique: true, ordre: 201 },
  { code: 'GLAUCOME', label: 'Glaucome', cim10Code: 'H40.9', cim10Parent: 'H40', categorie: 'OPHTALMOLOGIE', estChronique: true, ordre: 202 },

  // ===== NÉOPLASIES FRÉQUENTES =====
  { code: 'CANCER_SEIN', label: 'Tumeur maligne du sein', cim10Code: 'C50.9', cim10Parent: 'C50', synonymes: ['Cancer du sein'], categorie: 'ONCOLOGIE', estChronique: true, ordre: 210 },
  { code: 'CANCER_COL_UTERIN', label: "Tumeur maligne du col de l'utérus", cim10Code: 'C53.9', cim10Parent: 'C53', synonymes: ['Cancer du col'], categorie: 'ONCOLOGIE', estChronique: true, ordre: 211 },
  { code: 'CANCER_PROSTATE', label: 'Tumeur maligne de la prostate', cim10Code: 'C61', synonymes: ['Cancer de la prostate'], categorie: 'ONCOLOGIE', estChronique: true, ordre: 212 },
  { code: 'CANCER_POUMON', label: 'Tumeur maligne du poumon', cim10Code: 'C34.9', cim10Parent: 'C34', synonymes: ['Cancer du poumon'], categorie: 'ONCOLOGIE', estChronique: true, ordre: 213 },
  { code: 'CANCER_FOIE', label: 'Tumeur maligne du foie', cim10Code: 'C22.9', cim10Parent: 'C22', categorie: 'ONCOLOGIE', estChronique: true, ordre: 214 },

  // ===== AUTRES =====
  { code: 'FIEVRE', label: 'Fièvre, sans précision', cim10Code: 'R50.9', cim10Parent: 'R50', synonymes: ['Hyperthermie'], categorie: 'GENERAL', ordre: 220 },
  { code: 'ASTHENIE', label: 'Asthénie', cim10Code: 'R53', synonymes: ['Fatigue'], categorie: 'GENERAL', ordre: 221 },
  { code: 'DOULEUR_ABDOMINALE', label: 'Douleur abdominale', cim10Code: 'R10.4', cim10Parent: 'R10', categorie: 'GENERAL', ordre: 222 },
  { code: 'DOULEUR_THORACIQUE', label: 'Douleur thoracique', cim10Code: 'R07.4', cim10Parent: 'R07', categorie: 'GENERAL', ordre: 223 },
  { code: 'DYSPNEE', label: 'Dyspnée', cim10Code: 'R06.0', cim10Parent: 'R06', synonymes: ['Essoufflement'], categorie: 'GENERAL', ordre: 224 },
  { code: 'VERTIGE', label: 'Vertige', cim10Code: 'R42', synonymes: ['Étourdissement'], categorie: 'NEUROLOGIE', ordre: 225 },
  { code: 'SYNCOPE', label: 'Syncope', cim10Code: 'R55', synonymes: ['Perte de connaissance'], categorie: 'GENERAL', ordre: 226 },
  { code: 'ALLERGIE', label: 'Allergie', cim10Code: 'T78.4', cim10Parent: 'T78', categorie: 'IMMUNOLOGIE', estChronique: true, ordre: 227 },
  { code: 'CHOC_ANAPHYLACTIQUE', label: 'Choc anaphylactique', cim10Code: 'T78.2', cim10Parent: 'T78', categorie: 'IMMUNOLOGIE', ordre: 228 },
  { code: 'ANEMIE_SEVERE', label: 'Anémie sévère', cim10Code: 'D64.9', cim10Parent: 'D64', categorie: 'HEMATOLOGIE', ordre: 229 },
];
