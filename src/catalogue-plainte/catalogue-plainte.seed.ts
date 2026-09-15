/**
 * 🌍 Catalogue système des plaintes / symptômes (userId = null).
 *
 * Fourni comme aide à la saisie. Volontairement non exhaustif : chaque
 * structure peut enrichir son propre catalogue et le texte libre reste possible.
 */

export interface PlainteSystemeSeed {
  code: string;
  label: string;
  synonymes?: string[];
  categorie: string;
  ordre?: number;
}

export const PLAINTES_SYSTEME: PlainteSystemeSeed[] = [
  // ===== NEUROLOGIQUE =====
  { code: 'CEPHALEE', label: 'Céphalée', synonymes: ['Mal de tête', 'Céphalées'], categorie: 'NEUROLOGIQUE', ordre: 10 },
  { code: 'CEPHALEE_FRONTALE', label: 'Céphalée frontale', categorie: 'NEUROLOGIQUE', ordre: 11 },
  { code: 'CEPHALEE_OCCIPITALE', label: 'Céphalée occipitale', categorie: 'NEUROLOGIQUE', ordre: 12 },
  { code: 'VERTIGE', label: 'Vertige', synonymes: ['Étourdissement'], categorie: 'NEUROLOGIQUE', ordre: 20 },
  { code: 'CONVULSION', label: 'Convulsions', synonymes: ['Crise convulsive'], categorie: 'NEUROLOGIQUE', ordre: 30 },
  { code: 'PARALYSIE', label: 'Déficit moteur', synonymes: ['Paralysie', 'Hémiplégie'], categorie: 'NEUROLOGIQUE', ordre: 40 },
  { code: 'PERTE_CONSCIENCE', label: 'Perte de connaissance', synonymes: ['Syncope', 'Lipothymie'], categorie: 'NEUROLOGIQUE', ordre: 50 },

  // ===== GÉNÉRAL =====
  { code: 'FIEVRE', label: 'Fièvre', synonymes: ['Hyperthermie'], categorie: 'GENERAL', ordre: 10 },
  { code: 'ASTHENIE', label: 'Asthénie', synonymes: ['Fatigue générale', 'Faiblesse'], categorie: 'GENERAL', ordre: 20 },
  { code: 'ANOREXIE', label: 'Anorexie', synonymes: ["Perte d'appétit"], categorie: 'GENERAL', ordre: 30 },
  { code: 'AMAIGRISSEMENT', label: 'Amaigrissement', synonymes: ['Perte de poids'], categorie: 'GENERAL', ordre: 40 },
  { code: 'SUEURS_NOCTURNES', label: 'Sueurs nocturnes', categorie: 'GENERAL', ordre: 50 },
  { code: 'FRISSONS', label: 'Frissons', categorie: 'GENERAL', ordre: 60 },
  { code: 'DOULEUR_GENERALE', label: 'Douleurs diffuses', synonymes: ['Myalgies', 'Arthralgies'], categorie: 'GENERAL', ordre: 70 },

  // ===== RESPIRATOIRE =====
  { code: 'TOUX', label: 'Toux', categorie: 'RESPIRATOIRE', ordre: 10 },
  { code: 'TOUX_PRODUCTIVE', label: 'Toux productive', synonymes: ['Toux grasse', 'Expectoration'], categorie: 'RESPIRATOIRE', ordre: 11 },
  { code: 'DYSPNEE', label: 'Dyspnée', synonymes: ['Essoufflement', 'Difficulté respiratoire'], categorie: 'RESPIRATOIRE', ordre: 20 },
  { code: 'DOULEUR_THORACIQUE', label: 'Douleur thoracique', synonymes: ['Douleur poitrine'], categorie: 'RESPIRATOIRE', ordre: 30 },
  { code: 'HEMOPTYSIE', label: 'Hémoptysie', synonymes: ['Crachat de sang'], categorie: 'RESPIRATOIRE', ordre: 40 },
  { code: 'RHINORRHEE', label: 'Rhinorrhée', synonymes: ['Écoulement nasal', 'Rhinites'], categorie: 'RESPIRATOIRE', ordre: 50 },

  // ===== CARDIOVASCULAIRE =====
  { code: 'PALPITATIONS', label: 'Palpitations', categorie: 'CARDIOVASCULAIRE', ordre: 10 },
  { code: 'OEDEMES', label: 'Œdèmes des membres', synonymes: ['Gonflement des jambes'], categorie: 'CARDIOVASCULAIRE', ordre: 20 },
  { code: 'HYPERTENSION_SYMPT', label: 'Céphalées avec HTA connue', categorie: 'CARDIOVASCULAIRE', ordre: 30 },

  // ===== DIGESTIF =====
  { code: 'DOULEUR_ABDOMINALE', label: 'Douleur abdominale', synonymes: ['Douleur ventre', 'Crampes abdominales'], categorie: 'DIGESTIF', ordre: 10 },
  { code: 'NAUSEES', label: 'Nausées', categorie: 'DIGESTIF', ordre: 20 },
  { code: 'VOMISSEMENTS', label: 'Vomissements', categorie: 'DIGESTIF', ordre: 30 },
  { code: 'DIARRHEE', label: 'Diarrhée', categorie: 'DIGESTIF', ordre: 40 },
  { code: 'CONSTIPATION', label: 'Constipation', categorie: 'DIGESTIF', ordre: 50 },
  { code: 'MELAENA', label: 'Méléna', synonymes: ['Selles noires'], categorie: 'DIGESTIF', ordre: 60 },
  { code: 'HEMATEMESE', label: 'Hématémèse', synonymes: ['Vomissement de sang'], categorie: 'DIGESTIF', ordre: 70 },
  { code: 'ICTERE', label: 'Ictère', synonymes: ['Jaunisse'], categorie: 'DIGESTIF', ordre: 80 },
  { code: 'DYSPHAGIE', label: 'Dysphagie', synonymes: ['Difficulté à avaler'], categorie: 'DIGESTIF', ordre: 90 },

  // ===== URINAIRE =====
  { code: 'DYSURIE', label: 'Dysurie', synonymes: ['Brûlures mictionnelles'], categorie: 'URINAIRE', ordre: 10 },
  { code: 'POLLAKIURIE', label: 'Pollakiurie', synonymes: ['Mictions fréquentes'], categorie: 'URINAIRE', ordre: 20 },
  { code: 'HEMATURIE', label: 'Hématurie', synonymes: ['Sang dans les urines'], categorie: 'URINAIRE', ordre: 30 },
  { code: 'OLIGURIE', label: 'Oligurie', synonymes: ['Diminution des urines'], categorie: 'URINAIRE', ordre: 40 },
  { code: 'LOMBALGIE', label: 'Douleur lombaire', synonymes: ['Lombalgie'], categorie: 'URINAIRE', ordre: 50 },

  // ===== GYNÉCO-OBSTÉTRIQUE =====
  { code: 'METRORRAGIE', label: 'Métrorragies', synonymes: ['Saignements vaginaux'], categorie: 'GYNECOLOGIE', ordre: 10 },
  { code: 'DOULEUR_PELVIENNE', label: 'Douleur pelvienne', categorie: 'GYNECOLOGIE', ordre: 20 },
  { code: 'LEUCORRHEE', label: 'Leucorrhées', synonymes: ['Pertes vaginales'], categorie: 'GYNECOLOGIE', ordre: 30 },
  { code: 'CONTUCTIONS_UTERINES', label: 'Contractions utérines', categorie: 'OBSTETRIQUE', ordre: 40 },

  // ===== DERMATOLOGIQUE =====
  { code: 'PRURIT', label: 'Prurit', synonymes: ['Démangeaisons'], categorie: 'DERMATOLOGIE', ordre: 10 },
  { code: 'ERUPTION', label: 'Éruption cutanée', synonymes: ['Rash', 'Exanthème'], categorie: 'DERMATOLOGIE', ordre: 20 },
  { code: 'PLAIE', label: 'Plaie', synonymes: ['Lésion cutanée'], categorie: 'DERMATOLOGIE', ordre: 30 },

  // ===== OSTÉO-ARTICULAIRE =====
  { code: 'ARTHRALGIE', label: 'Arthralgie', synonymes: ['Douleur articulaire'], categorie: 'OSTEOARTICULAIRE', ordre: 10 },
  { code: 'TRAUMATISME', label: 'Traumatisme', synonymes: ['Chute', 'Accident'], categorie: 'OSTEOARTICULAIRE', ordre: 20 },
  { code: 'LIMITATION_MOBILITE', label: 'Limitation de la mobilité', categorie: 'OSTEOARTICULAIRE', ordre: 30 },

  // ===== PSYCHIATRIQUE =====
  { code: 'ANXIETE', label: 'Anxiété', synonymes: ['Angoisse'], categorie: 'PSYCHIATRIQUE', ordre: 10 },
  { code: 'INSOMNIE', label: 'Insomnie', synonymes: ['Trouble du sommeil'], categorie: 'PSYCHIATRIQUE', ordre: 20 },
  { code: 'AGITATION', label: 'Agitation psychomotrice', categorie: 'PSYCHIATRIQUE', ordre: 30 },
  { code: 'HUMEUR_DEPRESSIVE', label: 'Humeur dépressive', synonymes: ['Tristesse'], categorie: 'PSYCHIATRIQUE', ordre: 40 },
];
