import { Dispensation } from '../dispensation.entity';
import { LigneDispensation } from '../ligne-dispensation.entity';

/**
 * OrdonnanceCreeeEvent — Émis quand une ordonnance est créée.
 * Consommé par le module Pharmacie pour générer automatiquement une dispensation.
 */
export class OrdonnanceCreeeEvent {
  constructor(
    public readonly ordonnanceId: number,
    public readonly patientId: number,
    public readonly consultationId?: number,
    public readonly hospitalizationId?: number,
    public readonly medicaments: Array<{
      nom: string;
      forme: string;
      frequence: string;
      dci?: string;
      dosage?: string;
      duree?: string;
      voieAdministration?: string;
      medicamentId?: number;
      quantite?: number;
    }> = [],
    public readonly userId: number = 0,
    /**
     * Membership de l'auteur de l'ordonnance (prescripteur).
     * Sert à renseigner `creeParMembershipId` sur la facture auto-générée,
     * à la place d'un identifiant vide (invalide pour une colonne uuid).
     */
    public readonly membershipId?: string,
  ) {}
}

/**
 * DispensationCompleteeEvent — Émis après une dispensation réussie.
 * Consommé par FacturationPharmacieService pour la facturation automatique.
 */
export class DispensationCompleteeEvent {
  constructor(
    public readonly dispensation: Dispensation,
    public readonly lignes: LigneDispensation[],
  ) {}
}

/**
 * StockFaibleEvent — Émis quand un stock passe sous le seuil minimum.
 */
export class StockFaibleEvent {
  constructor(
    public readonly medicamentId: number,
    public readonly quantiteDisponible: number,
    public readonly seuilMinimum: number,
    public readonly userId: number,
  ) {}
}
