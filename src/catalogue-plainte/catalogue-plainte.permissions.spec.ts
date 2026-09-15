import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  COMPLAINT_CATALOG_DELETE_ROLES,
  COMPLAINT_CATALOG_MANAGE_ROLES,
  COMPLAINT_CATALOG_READ_ROLES,
} from '../staff/permissions/role-groups';

describe('Catalogue des plaintes — permissions', () => {
  it('autorise la lecture à tous les rôles cliniques', () => {
    expect(COMPLAINT_CATALOG_READ_ROLES).toContain(StaffRole.MEDECIN_STAGIAIRE);
    expect(COMPLAINT_CATALOG_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    expect(COMPLAINT_CATALOG_READ_ROLES).toContain(StaffRole.PHARMACIEN);
  });

  it('ne donne PAS le droit de modifier en lecture', () => {
    expect(COMPLAINT_CATALOG_READ_ROLES).not.toBe(
      COMPLAINT_CATALOG_MANAGE_ROLES,
    );
    expect(COMPLAINT_CATALOG_MANAGE_ROLES).not.toContain(
      StaffRole.MEDECIN_STAGIAIRE,
    );
    expect(COMPLAINT_CATALOG_MANAGE_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(COMPLAINT_CATALOG_MANAGE_ROLES).not.toContain(
      StaffRole.AIDE_SOIGNANT,
    );
  });

  it('réserve la désactivation à la direction / administration', () => {
    expect(COMPLAINT_CATALOG_DELETE_ROLES).toContain(StaffRole.SUPER_ADMIN);
    expect(COMPLAINT_CATALOG_DELETE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    expect(COMPLAINT_CATALOG_DELETE_ROLES).toContain(
      StaffRole.MEDECIN_DIRECTEUR,
    );
    expect(COMPLAINT_CATALOG_DELETE_ROLES).not.toContain(
      StaffRole.MEDECIN_SIMPLE,
    );
    expect(COMPLAINT_CATALOG_DELETE_ROLES).not.toContain(StaffRole.PHARMACIEN);
  });
});
