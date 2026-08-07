/**
 * Evenements de facturation automatique du module Finances & Facturation.
 *
 * Chaque module metier emet un evenement lorsqu'un acte facturable est cree.
 * Le module Finances & Facturation ecoute ces evenements et genere
 * automatiquement les factures correspondantes.
 */

// ============================================
// CONSULTATION
// ============================================

export const CONSULTATION_FACTURABLE = 'consultation.facturable';

export class ConsultationFacturableEvent {
  constructor(
    public readonly consultationId: number,
    public readonly patientId: number,
    public readonly typeConsultation: string,
    public readonly medecinId: number,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly dateConsultation: Date = new Date(),
    public readonly departmentId?: number,
  ) {}
}

// ============================================
// HOSPITALISATION
// ============================================

export const HOSPITALISATION_FACTURABLE = 'hospitalisation.facturable';
export const HOSPITALISATION_JOUR_FACTURABLE = 'hospitalisation.jour.facturable';
export const HOSPITALISATION_SORTIE = 'hospitalisation.sortie';

export class HospitalisationFacturableEvent {
  constructor(
    public readonly hospitalizationId: number,
    public readonly patientId: number,
    public readonly typeAdmission: string,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly dateAdmission: Date = new Date(),
    public readonly forfaitNuit?: boolean,
  ) {}
}

export class HospitalisationJourFacturableEvent {
  constructor(
    public readonly hospitalizationId: number,
    public readonly patientId: number,
    public readonly jourCount: number,
    public readonly typeChambre: string,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly dateJour: Date = new Date(),
  ) {}
}

export class HospitalisationSortieEvent {
  constructor(
    public readonly hospitalizationId: number,
    public readonly patientId: number,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly fraisSupplementaires?: Array<{
      libelle: string;
      montant: number;
    }>,
  ) {}
}

// ============================================
// EXAMENS (Laboratoire & Imagerie)
// ============================================

export const EXAMEN_FACTURABLE = 'examen.facturable';

export class ExamenFacturableEvent {
  constructor(
    public readonly examenId: number,
    public readonly patientId: number,
    public readonly codeExamen: string,
    public readonly typeExamen: 'LABO' | 'IMAGERIE',
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly consultationId?: number,
    public readonly hospitalizationId?: number,
    public readonly hospitalizationFollowUpId?: number,
    public readonly prixUnitaire?: number,
    public readonly quantite?: number,
  ) {}
}

// ============================================
// PHARMACIE
// ============================================

export const DISPENSATION_FACTURABLE = 'dispensation.facturable';

export class DispensationFacturableEvent {
  constructor(
    public readonly dispensationId: number,
    public readonly patientId: number,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly consultationId?: number,
    public readonly hospitalizationId?: number,
    public readonly lignes?: Array<{
      medicamentNom: string;
      quantite: number;
      prixUnitaire: number;
    }>,
  ) {}
}

// ============================================
// SUIVIS HOSPITALISATION
// ============================================

export const SUIVI_HOSPITALISATION_FACTURABLE = 'hospitalisation.suivi.facturable';

export class SuiviHospitalisationFacturableEvent {
  constructor(
    public readonly followupId: number,
    public readonly hospitalizationId: number,
    public readonly patientId: number,
    public readonly typeSuivi: string,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly dateSuivi: Date = new Date(),
  ) {}
}

// ============================================

export const ACTE_INFIRMIER_FACTURABLE = 'acte-infirmier.facturable';

export class ActeInfirmierFacturableEvent {
  constructor(
    public readonly acteId: number,
    public readonly patientId: number,
    public readonly typeActe: string,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly contexte?: string,
    public readonly consultationId?: number,
    public readonly hospitalizationId?: number,
  ) {}
}

// ============================================
// BLOC OPERATOIRE
// ============================================

export const ACTE_CHIRURGICAL_FACTURABLE = 'acte-chirurgical.facturable';

export class ActeChirurgicalFacturableEvent {
  constructor(
    public readonly acteId: number,
    public readonly patientId: number,
    public readonly codeIntervention: string,
    public readonly userId: number,
    public readonly membershipId: string,
    public readonly consultationId?: number,
    public readonly hospitalizationId?: number,
    public readonly prixCatalogue?: number,
    public readonly categorie?: string,
    public readonly statut?: string,
  ) {}
}

// ============================================
// PAIEMENT — Notification aux modules metier
// ============================================

export const PAIEMENT_ENREGISTRE = 'paiement.enregistre';

export class PaiementEnregistreEvent {
  constructor(
    public readonly factureId: number,
    public readonly userId: number,
    public readonly montantPaye: number,
    public readonly montantRestantApres: number,
    public readonly statutFacture: string,
    public readonly lignesFactureIds: number[],
  ) {}
}