import { StaffRole } from '../entities/membership-role.entity';
import {
  Capability,
  CatalogueDomain,
  MembershipCapability,
} from '../entities/membership-capability.entity';

/**
 * 🎯 Capacités par défaut attachées à un rôle (avant habilitations explicites).
 *
 * ⚠️ Les capacités de PRIX ne sont données par défaut qu'aux rôles
 * gestionnaires/finance — JAMAIS aux rôles opérationnels (pharmacien,
 * technicien, etc.). Ceux-ci doivent recevoir une habilitation explicite.
 */
export const ROLE_CAPABILITIES: Record<StaffRole, Capability[]> = {
  [StaffRole.SUPER_ADMIN]: Object.values(Capability),
  [StaffRole.ADMIN_HOPITAL]: [
    Capability.CATALOG_WRITE_PHARMACY,
    Capability.PRICE_WRITE_PHARMACY,
    Capability.PRICE_COST_WRITE_PHARMACY,
    Capability.PRICE_APPROVE_PHARMACY,
    Capability.FINANCE_VIEW_PHARMACY,
    Capability.CATALOG_WRITE_LAB,
    Capability.CATALOG_WRITE_IMAGING,
    Capability.PRICE_WRITE_LAB,
    Capability.PRICE_WRITE_IMAGING,
    Capability.PRICE_APPROVE_LAB,
    Capability.FINANCE_VIEW_LAB_IMAGING,
    Capability.CATALOG_WRITE_SURGERY,
    Capability.PRICE_WRITE_SURGERY,
    Capability.PRICE_APPROVE_SURGERY,
    Capability.FINANCE_VIEW_SURGERY,
    Capability.PRICE_WRITE_CONSULTATION,
    Capability.PRICE_WRITE_HOSPITALIZATION,
    Capability.PRICE_WRITE_NURSING,
    Capability.PRICE_WRITE_ADMIN_FEES,
    Capability.CASH_REFUND,
    // 📊 Analytique & recherche (périmètre hôpital uniquement)
    Capability.ANALYTICS_VIEW_AGGREGATE,
    Capability.ANALYTICS_VIEW_FINANCIAL,
    Capability.ANALYTICS_EXPORT_AGGREGATED,
    Capability.RESEARCH_CREATE_STUDY,
    Capability.RESEARCH_RUN_STUDY,
  ],
  [StaffRole.MEDECIN_DIRECTEUR]: [
    Capability.FINANCE_VIEW_PHARMACY,
    Capability.FINANCE_VIEW_LAB_IMAGING,
    Capability.FINANCE_VIEW_SURGERY,
    Capability.ANALYTICS_VIEW_AGGREGATE,
    Capability.ANALYTICS_EXPLORE_DETAIL,
    Capability.DIAGNOSIS_REVIEW,
    Capability.RESEARCH_CREATE_STUDY,
    Capability.RESEARCH_APPROVE_STUDY,
    Capability.RESEARCH_RUN_STUDY,
    Capability.RESEARCH_EXPORT_PSEUDONYMIZED,
  ],
  [StaffRole.ADMIN_PHARMACIE]: [
    Capability.CATALOG_WRITE_PHARMACY,
    Capability.PRICE_WRITE_PHARMACY,
    Capability.PRICE_COST_WRITE_PHARMACY,
    Capability.PRICE_APPROVE_PHARMACY,
    Capability.FINANCE_VIEW_PHARMACY,
  ],
  [StaffRole.ADMIN_LABO_IMAGERIE]: [
    Capability.CATALOG_WRITE_LAB,
    Capability.CATALOG_WRITE_IMAGING,
    Capability.PRICE_WRITE_LAB,
    Capability.PRICE_WRITE_IMAGING,
    Capability.PRICE_APPROVE_LAB,
    Capability.FINANCE_VIEW_LAB_IMAGING,
  ],
  [StaffRole.ADMIN_ACTES_CHIRURGICAUX]: [
    Capability.CATALOG_WRITE_SURGERY,
    Capability.PRICE_WRITE_SURGERY,
    Capability.PRICE_APPROVE_SURGERY,
    Capability.FINANCE_VIEW_SURGERY,
  ],
  [StaffRole.COMPTABLE]: [
    Capability.PRICE_WRITE_PHARMACY,
    Capability.PRICE_COST_WRITE_PHARMACY,
    Capability.PRICE_APPROVE_PHARMACY,
    Capability.FINANCE_VIEW_PHARMACY,
    Capability.PRICE_WRITE_LAB,
    Capability.PRICE_WRITE_IMAGING,
    Capability.PRICE_APPROVE_LAB,
    Capability.FINANCE_VIEW_LAB_IMAGING,
    Capability.PRICE_WRITE_SURGERY,
    Capability.PRICE_APPROVE_SURGERY,
    Capability.FINANCE_VIEW_SURGERY,
    Capability.PRICE_WRITE_CONSULTATION,
    Capability.PRICE_WRITE_HOSPITALIZATION,
    Capability.PRICE_WRITE_NURSING,
    Capability.PRICE_WRITE_ADMIN_FEES,
    Capability.CASH_REFUND,
  ],
  [StaffRole.CAISSIER]: [Capability.CASH_RECEIVE],
  // 🖥️ Informatique / support : technique uniquement (jamais clinique/financier)
  [StaffRole.INFORMATICIEN]: [
    Capability.OBSERVABILITY_READ,
    Capability.AUDIT_READ_TECHNICAL,
    Capability.SESSION_MANAGE,
    Capability.ACCOUNT_UNLOCK,
    Capability.MFA_RESET,
    Capability.STAFF_PROVISION,
    Capability.INTEGRATION_MANAGE,
    Capability.FEATURE_FLAG_MANAGE,
    Capability.SYSTEM_CONFIG,
  ],
  // Les rôles opérationnels n'ont AUCUNE capacité par défaut :
  [StaffRole.PHARMACIEN]: [],
  [StaffRole.LABORANTIN]: [],
  [StaffRole.TECHNICIEN_LABO]: [],
  [StaffRole.TECHNICIEN_IMAGERIE]: [],
  [StaffRole.MEDECIN_CHEF_SERVICE]: [],
  [StaffRole.MEDECIN_SUPERVISEUR]: [],
  [StaffRole.MEDECIN_SIMPLE]: [],
  [StaffRole.MEDECIN_STAGIAIRE]: [],
  [StaffRole.INFIRMIER_CHEF]: [],
  [StaffRole.INFIRMIER_SUPERVISEUR]: [],
  [StaffRole.INFIRMIER_SIMPLE]: [],
  [StaffRole.INFIRMIER_STAGIAIRE]: [],
  [StaffRole.SECRETAIRE]: [],
  [StaffRole.RECEPTIONNISTE]: [],
  [StaffRole.AIDE_SOIGNANT]: [],
};

export type CatalogueCapabilityKind =
  | 'catalog'
  | 'price'
  | 'cost'
  | 'approve'
  | 'finance';

/** Correspondance domaine × nature de droit → capacité. */
export const DOMAIN_CAPABILITIES: Record<
  CatalogueDomain,
  Partial<Record<CatalogueCapabilityKind, Capability>>
> = {
  [CatalogueDomain.PHARMACY]: {
    catalog: Capability.CATALOG_WRITE_PHARMACY,
    price: Capability.PRICE_WRITE_PHARMACY,
    cost: Capability.PRICE_COST_WRITE_PHARMACY,
    approve: Capability.PRICE_APPROVE_PHARMACY,
    finance: Capability.FINANCE_VIEW_PHARMACY,
  },
  [CatalogueDomain.LAB]: {
    catalog: Capability.CATALOG_WRITE_LAB,
    price: Capability.PRICE_WRITE_LAB,
    approve: Capability.PRICE_APPROVE_LAB,
    finance: Capability.FINANCE_VIEW_LAB_IMAGING,
  },
  [CatalogueDomain.IMAGING]: {
    catalog: Capability.CATALOG_WRITE_IMAGING,
    price: Capability.PRICE_WRITE_IMAGING,
    approve: Capability.PRICE_APPROVE_LAB,
    finance: Capability.FINANCE_VIEW_LAB_IMAGING,
  },
  [CatalogueDomain.SURGERY]: {
    catalog: Capability.CATALOG_WRITE_SURGERY,
    price: Capability.PRICE_WRITE_SURGERY,
    approve: Capability.PRICE_APPROVE_SURGERY,
    finance: Capability.FINANCE_VIEW_SURGERY,
  },
  [CatalogueDomain.CONSULTATION]: {
    price: Capability.PRICE_WRITE_CONSULTATION,
  },
  [CatalogueDomain.HOSPITALIZATION]: {
    price: Capability.PRICE_WRITE_HOSPITALIZATION,
  },
  [CatalogueDomain.NURSING]: {
    price: Capability.PRICE_WRITE_NURSING,
  },
  [CatalogueDomain.ADMIN_FEES]: {
    price: Capability.PRICE_WRITE_ADMIN_FEES,
  },
};

export function catalogueCapability(
  domain: CatalogueDomain,
  kind: CatalogueCapabilityKind,
): Capability | undefined {
  return DOMAIN_CAPABILITIES[domain]?.[kind];
}

/** Capacités implicites liées aux rôles (union). */
export function defaultCapabilitiesForRoles(
  roles: StaffRole[],
): Set<Capability> {
  const set = new Set<Capability>();
  for (const role of roles) {
    for (const cap of ROLE_CAPABILITIES[role] ?? []) {
      set.add(cap);
    }
  }
  return set;
}

/** Capacités effectives = rôles ∪ habilitations explicites actives. */
export function resolveCapabilities(
  roles: StaffRole[],
  explicitGrants: Pick<MembershipCapability, 'capability' | 'isRevoked' | 'validFrom' | 'validTo'>[] = [],
): Set<Capability> {
  const set = defaultCapabilitiesForRoles(roles);
  const now = new Date();
  for (const grant of explicitGrants) {
    if (grant.isRevoked) continue;
    if (grant.validFrom && grant.validFrom > now) continue;
    if (grant.validTo && grant.validTo <= now) continue;
    set.add(grant.capability);
  }
  return set;
}

export function hasCapability(
  effective: Set<Capability>,
  required: Capability | Capability[],
  roles: StaffRole[] = [],
): boolean {
  // Bypass système : SUPER_ADMIN dispose de tout.
  if (roles.includes(StaffRole.SUPER_ADMIN)) return true;
  const list = Array.isArray(required) ? required : [required];
  return list.some((cap) => effective.has(cap));
}

/**
 * 🔐 Politique d'OCTROI d'une habilitation.
 *
 * Règle : on n'accorde que ce que son périmètre autorise.
 * - SUPER_ADMIN : tout.
 * - Direction (ADMIN_HOPITAL, MEDECIN_DIRECTEUR) : capacités opérationnelles
 *   (catalogue/prix/caisse) de tous les pôles.
 * - Gestionnaire de pôle : capacités de SON pôle uniquement.
 * - Capacités financières sensibles (coût, agrégats) : direction + comptable.
 * - Les capacités IT ne s'octroient pas via ce flux (rôle).
 */
const POLE_GRANTER_ROLE: Partial<Record<Capability, StaffRole>> = {
  [Capability.CATALOG_WRITE_PHARMACY]: StaffRole.ADMIN_PHARMACIE,
  [Capability.PRICE_WRITE_PHARMACY]: StaffRole.ADMIN_PHARMACIE,
  [Capability.PRICE_APPROVE_PHARMACY]: StaffRole.ADMIN_PHARMACIE,
  [Capability.CATALOG_WRITE_LAB]: StaffRole.ADMIN_LABO_IMAGERIE,
  [Capability.PRICE_WRITE_LAB]: StaffRole.ADMIN_LABO_IMAGERIE,
  [Capability.PRICE_APPROVE_LAB]: StaffRole.ADMIN_LABO_IMAGERIE,
  [Capability.CATALOG_WRITE_IMAGING]: StaffRole.ADMIN_LABO_IMAGERIE,
  [Capability.PRICE_WRITE_IMAGING]: StaffRole.ADMIN_LABO_IMAGERIE,
  [Capability.CATALOG_WRITE_SURGERY]: StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  [Capability.PRICE_WRITE_SURGERY]: StaffRole.ADMIN_ACTES_CHIRURGICAUX,
  [Capability.PRICE_APPROVE_SURGERY]: StaffRole.ADMIN_ACTES_CHIRURGICAUX,
};

const DIRECTION_GRANTERS: StaffRole[] = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

const FINANCE_GRANTERS: StaffRole[] = [
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
  StaffRole.COMPTABLE,
];

const FINANCE_SENSITIVE = new Set<Capability>([
  Capability.PRICE_COST_WRITE_PHARMACY,
  Capability.FINANCE_VIEW_PHARMACY,
  Capability.FINANCE_VIEW_LAB_IMAGING,
  Capability.FINANCE_VIEW_SURGERY,
]);

const IT_CAPABILITIES = new Set<Capability>([
  Capability.OBSERVABILITY_READ,
  Capability.AUDIT_READ_TECHNICAL,
  Capability.SESSION_MANAGE,
  Capability.ACCOUNT_UNLOCK,
  Capability.MFA_RESET,
  Capability.STAFF_PROVISION,
  Capability.INTEGRATION_MANAGE,
  Capability.FEATURE_FLAG_MANAGE,
  Capability.SYSTEM_CONFIG,
]);

export function canGrantCapability(
  granterRoles: StaffRole[],
  capability: Capability,
): { allowed: boolean; reason?: string } {
  if (granterRoles.includes(StaffRole.SUPER_ADMIN)) return { allowed: true };

  if (IT_CAPABILITIES.has(capability)) {
    return {
      allowed: false,
      reason:
        "Les habilitations informatiques relèvent du rôle IT (non octroyables ici).",
    };
  }

  if (FINANCE_SENSITIVE.has(capability)) {
    return granterRoles.some((r) => FINANCE_GRANTERS.includes(r))
      ? { allowed: true }
      : {
          allowed: false,
          reason:
            'Capacité financière sensible : réservée à la direction ou à la comptabilité.',
        };
  }

  if (granterRoles.some((r) => DIRECTION_GRANTERS.includes(r))) {
    return { allowed: true };
  }

  const poleRole = POLE_GRANTER_ROLE[capability];
  if (poleRole && granterRoles.includes(poleRole)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason:
      "Vous ne pouvez accorder que les habilitations de votre pôle (ou en tant que direction).",
  };
}
