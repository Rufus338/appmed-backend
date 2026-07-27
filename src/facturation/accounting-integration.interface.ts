/**
 * Interfaces de preparation pour l'integration comptable future.
 *
 * Ces interfaces definissent le contrat entre le module Finances & Facturation
 * et un futur module de Comptabilite (Grand livre, Balance, Exercices comptables).
 *
 * Aucune de ces interfaces n'est implementee pour le moment.
 * Elles servent uniquement a preparer l'architecture.
 */

/**
 * Nature d'une ecriture comptable
 */
export enum NatureEcritureComptable {
  PRODUIT = 'PRODUIT',
  CHARGE = 'CHARGE',
  TRESORERIE = 'TRESORERIE',
  DETTE = 'DETTE',
  CREANCE = 'CREANCE',
}

/**
 * Compte comptable (plan comptable SYSCOHADA ou plan personnalise)
 */
export interface CompteComptable {
  code: string;          // Ex: 701 (ventes), 411 (clients), 571 (caisse)
  libelle: string;
  type: NatureEcritureComptable;
  isActif: boolean;
}

/**
 * Ecriture comptable unitaire
 */
export interface EcritureComptable {
  dateEcriture: Date;
  compteDebit: string;     // Code compte debit (ex: 411)
  compteCredit: string;    // Code compte credit (ex: 701)
  libelle: string;
  montant: number;
  devise: string;
  factureId?: number;
  paiementId?: number;
  cautionId?: number;
  exerciceId?: number;
  centreCoutId?: number;
}

/**
 * Exercice comptable
 */
export interface ExerciceComptable {
  code: string;            // Ex: EX2026
  libelle: string;         // Ex: "Exercice 2026"
  dateDebut: Date;
  dateFin: Date;
  isCloture: boolean;
  dateCloture?: Date;
}

/**
 * Centre de cout
 */
export interface CentreCout {
  code: string;
  libelle: string;
  service: string;         // Service hospitalier concerne
  budgetAnnuel?: number;
}

/**
 * Interface que le module Finances & Facturation exposera
 * pour permettre au module Comptabilite de consommer les ecritures.
 *
 * A implementer lors du developpement du module de comptabilite.
 */
export interface IComptabiliteIntegration {
  /**
   * Generer les ecritures comptables pour une facture validee
   */
  genererEcrituresFromFacture(factureId: number, userId: number): Promise<EcritureComptable[]>;

  /**
   * Generer les ecritures comptables pour un paiement
   */
  genererEcrituresFromPaiement(paiementId: number, userId: number): Promise<EcritureComptable[]>;

  /**
   * Obtenir le solde d'un compte comptable sur une periode
   */
  getSoldeCompte(compteCode: string, dateDebut: Date, dateFin: Date, userId: number): Promise<number>;

  /**
   * Cloturer un exercice comptable
   */
  cloturerExercice(exerciceId: number, userId: number): Promise<void>;
}
