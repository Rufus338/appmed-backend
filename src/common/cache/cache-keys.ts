/**
 * ✅ Cache Keys Centralisé
 * Centralise toutes les clés de cache pour éviter les collisions et faciliter l'invalidation
 */
export class CacheKeys {
  // TTL en secondes
  readonly TTL = {
    LIST: 60, // Listes: 60 secondes
    DETAIL: 300, // Détails: 5 minutes
    STATS: 300, // Stats: 5 minutes
    LONG: 3600, // Long terme: 1 heure
  };

  // Clés de cache par module
  medicament(userId: number, id?: number): string {
    return id ? `medicament:${userId}:${id}` : `medicaments:${userId}`;
  }

  stocks(userId: number, filters?: string): string {
    return `stocks:${userId}:${filters || 'all'}`;
  }

  stock(userId: number, medicamentId: number): string {
    return `stock:${userId}:${medicamentId}`;
  }

  dispensation(userId: number, id?: number): string {
    return id ? `dispensation:${userId}:${id}` : `dispensations:${userId}`;
  }

  dispensations(userId: number, filters?: string): string {
    return `dispensations:${userId}:${filters || 'all'}`;
  }

  entreeStock(userId: number, id?: number): string {
    return id ? `entree:${userId}:${id}` : `entrees:${userId}`;
  }

  inventaire(userId: number, id?: number): string {
    return id ? `inventaire:${userId}:${id}` : `inventaires:${userId}`;
  }

  sortie(userId: number, id?: number): string {
    return id ? `sortie:${userId}:${id}` : `sorties:${userId}`;
  }

  facture(userId: number, id?: number): string {
    return id ? `facture:${userId}:${id}` : `factures:${userId}`;
  }

  factures(userId: number, filters?: string): string {
    return `factures:${userId}:${filters || 'all'}`;
  }

  paiement(userId: number, id?: number): string {
    return id ? `paiement:${userId}:${id}` : `paiements:${userId}`;
  }

  tarif(userId: number, filters?: string): string {
    return `tarifs:${userId}:${filters || 'all'}`;
  }

  assurance(userId: number, filters?: string): string {
    return `assurances:${userId}:${filters || 'all'}`;
  }

  dashboardStats(userId: number, filters?: string): string {
    return `dashboard:stats:${userId}:${filters || 'all'}`;
  }

  statsFacturation(userId: number, startDate?: string, endDate?: string): string {
    const period = startDate && endDate ? `${startDate}:${endDate}` : 'all';
    return `stats:facturation:${userId}:${period}`;
  }

  // Pattern pour invalidation par préfixe
  invalidatePrefix(prefix: string): string {
    return `${prefix}:*`;
  }
}

