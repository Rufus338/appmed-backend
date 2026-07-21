import { Dispensation } from '../dispensation.entity';
import { LigneDispensation } from '../ligne-dispensation.entity';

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
