import { StaffRole } from '../entities/membership-role.entity';
import {
  Capability,
  CatalogueDomain,
} from '../entities/membership-capability.entity';
import {
  canGrantCapability,
  catalogueCapability,
  defaultCapabilitiesForRoles,
  hasCapability,
  resolveCapabilities,
} from './capabilities';
import {
  BILLING_CREATE_ROLES,
  BILLING_READ_ROLES,
  BILLING_UPDATE_ROLES,
  BILLING_REPORT_ROLES,
  GLOBAL_FINANCE_ROLES,
  PRICE_VIEW_ROLES,
  ROLE_PRIVILEGE_LEVEL,
  canRevokeRole,
  getActorMaxLevel,
  IT_PROVISION_ALLOWED_ROLES,
} from './role-groups';

describe('Capabilities (RBAC/ABAC v2)', () => {
  it('n’accorde aucune capacité de prix par défaut aux rôles opérationnels', () => {
    expect(defaultCapabilitiesForRoles([StaffRole.PHARMACIEN]).size).toBe(0);
    expect(defaultCapabilitiesForRoles([StaffRole.LABORANTIN]).size).toBe(0);
    expect(defaultCapabilitiesForRoles([StaffRole.TECHNICIEN_LABO]).size).toBe(0);
  });

  it('accorde les capacités de gestion au gestionnaire de pôle', () => {
    const caps = defaultCapabilitiesForRoles([StaffRole.ADMIN_PHARMACIE]);
    expect(caps.has(Capability.CATALOG_WRITE_PHARMACY)).toBe(true);
    expect(caps.has(Capability.PRICE_WRITE_PHARMACY)).toBe(true);
    expect(caps.has(Capability.FINANCE_VIEW_PHARMACY)).toBe(true);
  });

  it('résout l’union rôle ∪ habilitations actives', () => {
    const active: any = {
      capability: Capability.PRICE_WRITE_PHARMACY,
      isRevoked: false,
      validFrom: new Date(Date.now() - 1000),
    };
    const caps = resolveCapabilities([StaffRole.PHARMACIEN], [active]);
    expect(caps.has(Capability.PRICE_WRITE_PHARMACY)).toBe(true);
  });

  it('ignore les habilitations révoquées ou expirées', () => {
    const revoked: any = {
      capability: Capability.PRICE_WRITE_PHARMACY,
      isRevoked: true,
      validFrom: new Date(Date.now() - 1000),
    };
    const expired: any = {
      capability: Capability.CATALOG_WRITE_PHARMACY,
      isRevoked: false,
      validFrom: new Date(Date.now() - 10000),
      validTo: new Date(Date.now() - 1000),
    };
    const caps = resolveCapabilities([StaffRole.PHARMACIEN], [revoked, expired]);
    expect(caps.size).toBe(0);
  });

  it('bypass SUPER_ADMIN pour toute capacité', () => {
    const caps = defaultCapabilitiesForRoles([StaffRole.PHARMACIEN]);
    expect(
      hasCapability(caps, Capability.PRICE_WRITE_PHARMACY, [StaffRole.SUPER_ADMIN]),
    ).toBe(true);
    expect(hasCapability(caps, Capability.PRICE_WRITE_PHARMACY, [StaffRole.PHARMACIEN])).toBe(
      false,
    );
  });

  it('mappe domaine × nature vers la bonne capacité', () => {
    expect(catalogueCapability(CatalogueDomain.PHARMACY, 'price')).toBe(
      Capability.PRICE_WRITE_PHARMACY,
    );
    expect(catalogueCapability(CatalogueDomain.SURGERY, 'catalog')).toBe(
      Capability.CATALOG_WRITE_SURGERY,
    );
    expect(catalogueCapability(CatalogueDomain.LAB, 'cost')).toBeUndefined();
  });
});

describe('Role-groups (invariants de la refonte)', () => {
  it('retire le PHARMACIEN des groupes financiers', () => {
    expect(BILLING_CREATE_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(BILLING_READ_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(BILLING_UPDATE_ROLES).not.toContain(StaffRole.PHARMACIEN);
  });

  it('restreint les finances globales à direction + comptable', () => {
    expect(GLOBAL_FINANCE_ROLES).toEqual(
      expect.arrayContaining([
        StaffRole.SUPER_ADMIN,
        StaffRole.ADMIN_HOPITAL,
        StaffRole.COMPTABLE,
        StaffRole.MEDECIN_DIRECTEUR,
      ]),
    );
    // Aucun rôle opérationnel dans la finance globale
    expect(GLOBAL_FINANCE_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(GLOBAL_FINANCE_ROLES).not.toContain(StaffRole.MEDECIN_CHEF_SERVICE);
    expect(GLOBAL_FINANCE_ROLES).not.toContain(StaffRole.CAISSIER);
    expect(BILLING_REPORT_ROLES).not.toContain(StaffRole.PHARMACIEN);
  });

  it('exclut les opérationnels de la vue des prix', () => {
    expect(PRICE_VIEW_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(PRICE_VIEW_ROLES).not.toContain(StaffRole.LABORANTIN);
    expect(PRICE_VIEW_ROLES).not.toContain(StaffRole.TECHNICIEN_LABO);
    expect(PRICE_VIEW_ROLES).not.toContain(StaffRole.TECHNICIEN_IMAGERIE);
    expect(PRICE_VIEW_ROLES).toContain(StaffRole.ADMIN_PHARMACIE);
    expect(PRICE_VIEW_ROLES).toContain(StaffRole.ADMIN_LABO_IMAGERIE);
  });

  it('déclare un niveau de privilège pour chaque rôle (complet)', () => {
    for (const role of Object.values(StaffRole)) {
      expect(typeof ROLE_PRIVILEGE_LEVEL[role]).toBe('number');
    }
  });
});

describe('Autorité de révocation (RBAC v2)', () => {
  it('place le Médecin Directeur au-dessus de l’Administrateur, sous le Super Admin', () => {
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.SUPER_ADMIN]).toBeGreaterThan(
      ROLE_PRIVILEGE_LEVEL[StaffRole.MEDECIN_DIRECTEUR],
    );
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.MEDECIN_DIRECTEUR]).toBeGreaterThan(
      ROLE_PRIVILEGE_LEVEL[StaffRole.ADMIN_HOPITAL],
    );
  });

  it('interdit à un ADMIN_HOPITAL de révoquer un MEDECIN_DIRECTEUR', () => {
    const result = canRevokeRole(
      [StaffRole.ADMIN_HOPITAL],
      StaffRole.MEDECIN_DIRECTEUR,
    );
    expect(result.allowed).toBe(false);
    expect(result.reason).toMatch(/insuffisant/i);
  });

  it('autorise un MEDECIN_DIRECTEUR à révoquer un ADMIN_HOPITAL', () => {
    expect(
      canRevokeRole([StaffRole.MEDECIN_DIRECTEUR], StaffRole.ADMIN_HOPITAL).allowed,
    ).toBe(true);
  });

  it('interdit de révoquer un SUPER_ADMIN (même par un SUPER_ADMIN)', () => {
    expect(
      canRevokeRole([StaffRole.SUPER_ADMIN], StaffRole.SUPER_ADMIN).allowed,
    ).toBe(false);
    expect(
      canRevokeRole([StaffRole.SUPER_ADMIN], StaffRole.ADMIN_HOPITAL).allowed,
    ).toBe(true);
  });

  it('interdit de révoquer un rôle de niveau égal ou supérieur', () => {
    expect(
      canRevokeRole([StaffRole.ADMIN_PHARMACIE], StaffRole.ADMIN_LABO_IMAGERIE)
        .allowed,
    ).toBe(false);
    expect(
      canRevokeRole([StaffRole.ADMIN_PHARMACIE], StaffRole.PHARMACIEN).allowed,
    ).toBe(true);
  });

  it('calcule le niveau maximal d’un acteur', () => {
    expect(getActorMaxLevel([StaffRole.PHARMACIEN, StaffRole.ADMIN_HOPITAL])).toBe(
      10,
    );
  });
});

describe('Rôle INFORMATICIEN (IT)', () => {
  it('a exactement les capacités techniques, jamais clinique/finance', () => {
    const caps = defaultCapabilitiesForRoles([StaffRole.INFORMATICIEN]);
    expect(caps.has(Capability.OBSERVABILITY_READ)).toBe(true);
    expect(caps.has(Capability.AUDIT_READ_TECHNICAL)).toBe(true);
    expect(caps.has(Capability.STAFF_PROVISION)).toBe(true);
    // Jamais de prix ni de clinique
    expect(caps.has(Capability.PRICE_WRITE_PHARMACY)).toBe(false);
    expect([...caps]).not.toContain(Capability.FINANCE_VIEW_PHARMACY);
  });

  it('n’est ni dans la finance globale ni dans la vue des prix', () => {
    expect(GLOBAL_FINANCE_ROLES).not.toContain(StaffRole.INFORMATICIEN);
    expect(PRICE_VIEW_ROLES).not.toContain(StaffRole.INFORMATICIEN);
  });

  it('provisionne uniquement des rôles non privilégiés (allowlist)', () => {
    expect(IT_PROVISION_ALLOWED_ROLES).toContain(StaffRole.SECRETAIRE);
    expect(IT_PROVISION_ALLOWED_ROLES).toContain(StaffRole.CAISSIER);
    expect(IT_PROVISION_ALLOWED_ROLES).not.toContain(StaffRole.MEDECIN_DIRECTEUR);
    expect(IT_PROVISION_ALLOWED_ROLES).not.toContain(StaffRole.ADMIN_HOPITAL);
    expect(IT_PROVISION_ALLOWED_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(IT_PROVISION_ALLOWED_ROLES).not.toContain(StaffRole.SUPER_ADMIN);
  });
});

describe('Politique d’octroi des habilitations (canGrantCapability)', () => {
  it('SUPER_ADMIN peut tout octroyer (hors IT)', () => {
    expect(
      canGrantCapability([StaffRole.SUPER_ADMIN], Capability.CATALOG_WRITE_LAB)
        .allowed,
    ).toBe(true);
    expect(
      canGrantCapability([StaffRole.SUPER_ADMIN], Capability.CASH_RECEIVE).allowed,
    ).toBe(true);
  });

  it('direction : peut octroyer catalogue/prix/caisse de tous les pôles', () => {
    expect(
      canGrantCapability([StaffRole.ADMIN_HOPITAL], Capability.CASH_RECEIVE).allowed,
    ).toBe(true);
    expect(
      canGrantCapability(
        [StaffRole.MEDECIN_DIRECTEUR],
        Capability.PRICE_WRITE_SURGERY,
      ).allowed,
    ).toBe(true);
  });

  it('gestionnaire de pôle : seulement SON pôle', () => {
    expect(
      canGrantCapability(
        [StaffRole.ADMIN_PHARMACIE],
        Capability.CATALOG_WRITE_PHARMACY,
      ).allowed,
    ).toBe(true);
    expect(
      canGrantCapability(
        [StaffRole.ADMIN_PHARMACIE],
        Capability.CATALOG_WRITE_LAB,
      ).allowed,
    ).toBe(false);
    expect(
      canGrantCapability([StaffRole.ADMIN_LABO_IMAGERIE], Capability.PRICE_WRITE_LAB)
        .allowed,
    ).toBe(true);
    expect(
      canGrantCapability(
        [StaffRole.ADMIN_ACTES_CHIRURGICAUX],
        Capability.PRICE_WRITE_SURGERY,
      ).allowed,
    ).toBe(true);
  });

  it('un opérationnel ne peut rien octroyer', () => {
    expect(
      canGrantCapability([StaffRole.PHARMACIEN], Capability.CATALOG_WRITE_PHARMACY)
        .allowed,
    ).toBe(false);
    expect(
      canGrantCapability([StaffRole.TECHNICIEN_LABO], Capability.PRICE_WRITE_LAB)
        .allowed,
    ).toBe(false);
  });

  it('capacités financières sensibles : direction + comptabilité, jamais un pôle', () => {
    expect(
      canGrantCapability([StaffRole.COMPTABLE], Capability.FINANCE_VIEW_PHARMACY)
        .allowed,
    ).toBe(true);
    expect(
      canGrantCapability(
        [StaffRole.ADMIN_PHARMACIE],
        Capability.PRICE_COST_WRITE_PHARMACY,
      ).allowed,
    ).toBe(false);
  });

  it('les habilitations IT ne s’octroient pas par ce flux', () => {
    expect(
      canGrantCapability([StaffRole.ADMIN_HOPITAL], Capability.SESSION_MANAGE)
        .allowed,
    ).toBe(false);
  });
});
