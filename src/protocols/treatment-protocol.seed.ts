/**
 * 🌍 Protocoles système (userId = null) fournis comme modèles.
 *
 * ⚠️ Modèles indicatifs destinés à être adaptés par chaque établissement.
 * Aucune décision thérapeutique automatique : le prescripteur modifie et valide.
 */

export interface ProtocolSeedItem {
  nom: string;
  forme?: string;
  dose?: string;
  doseUnite?: string;
  voieAdministration?: string;
  frequence: string;
  duree?: string;
  dureeUnite?: string;
  quantite?: number;
  instructions?: string;
}

export interface ProtocolSeed {
  code: string;
  nom: string;
  indication: string;
  categorie: string;
  description?: string;
  items: ProtocolSeedItem[];
}

export const PROTOCOLES_SYSTEME: ProtocolSeed[] = [
  {
    code: 'PALUDISME_SIMPLE',
    nom: 'Paludisme simple',
    indication: 'Accès palustre non compliqué confirmé',
    categorie: 'INFECTIOLOGIE',
    description:
      'Modèle à adapter selon le poids, l’âge et les recommandations nationales en vigueur.',
    items: [
      {
        nom: 'Artéméther + Luméfantrine',
        forme: 'Comprimé',
        dose: '20/120',
        doseUnite: 'mg',
        voieAdministration: 'Orale',
        frequence: '2x/jour',
        duree: '3',
        dureeUnite: 'jours',
        quantite: 6,
        instructions: 'À prendre avec un repas gras. Adapter au poids.',
      },
      {
        nom: 'Paracétamol',
        forme: 'Comprimé',
        dose: '500',
        doseUnite: 'mg',
        voieAdministration: 'Orale',
        frequence: '3x/jour',
        duree: '3',
        dureeUnite: 'jours',
        quantite: 9,
        instructions: 'Si fièvre ou douleurs.',
      },
    ],
  },
  {
    code: 'PALUDISME_GRAVE',
    nom: 'Paludisme grave',
    indication: 'Paludisme grave ou signes de gravité',
    categorie: 'INFECTIOLOGIE',
    description:
      'Modèle de référence nécessitant une surveillance rapprochée. À adapter par l’établissement.',
    items: [
      {
        nom: 'Artésunate',
        forme: 'Injectable',
        dose: '2,4',
        doseUnite: 'mg/kg',
        voieAdministration: 'IV',
        frequence: '0h, 12h, 24h puis /24h',
        duree: '3',
        dureeUnite: 'jours',
        quantite: 3,
        instructions: 'Voie IV lente. Surveillance clinique rapprochée.',
      },
      {
        nom: 'Glucose 10%',
        forme: 'Solution',
        voieAdministration: 'IV',
        frequence: 'Selon glycémie',
        instructions: 'Corriger toute hypoglycémie.',
      },
    ],
  },
  {
    code: 'PNEUMONIE_COMMUNAUTAIRE',
    nom: 'Pneumonie communautaire de l’adulte',
    indication: 'Pneumonie acquise en communauté',
    categorie: 'PNEUMOLOGIE',
    items: [
      {
        nom: 'Amoxicilline',
        forme: 'Comprimé',
        dose: '1',
        doseUnite: 'g',
        voieAdministration: 'Orale',
        frequence: '3x/jour',
        duree: '7',
        dureeUnite: 'jours',
        quantite: 21,
        instructions: 'Adapter selon la fonction rénale et l’évolution.',
      },
      {
        nom: 'Paracétamol',
        forme: 'Comprimé',
        dose: '500',
        doseUnite: 'mg',
        voieAdministration: 'Orale',
        frequence: '3x/jour',
        duree: '3',
        dureeUnite: 'jours',
        quantite: 9,
      },
    ],
  },
  {
    code: 'DIARRHEE_DESHYDRATATION_LEGERE',
    nom: 'Diarrhée avec déshydratation légère',
    indication: 'Diarrhée aiguë avec déshydratation légère',
    categorie: 'GASTROENTEROLOGIE',
    items: [
      {
        nom: 'Sels de réhydratation orale (SRO)',
        forme: 'Sachet',
        dose: '1',
        doseUnite: 'sachet',
        voieAdministration: 'Orale',
        frequence: 'Après chaque selle liquide',
        duree: '3',
        dureeUnite: 'jours',
        instructions: 'Diluer dans 1 litre d’eau propre.',
      },
      {
        nom: 'Zinc',
        forme: 'Comprimé',
        dose: '20',
        doseUnite: 'mg',
        voieAdministration: 'Orale',
        frequence: '1x/jour',
        duree: '10',
        dureeUnite: 'jours',
        quantite: 10,
      },
    ],
  },
];
