import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  DIAGNOSIS_CATALOG_DELETE_ROLES,
  DIAGNOSIS_CATALOG_MANAGE_ROLES,
  DIAGNOSIS_CATALOG_READ_ROLES,
  DIAGNOSIS_REVIEW_ROLES,
} from '../staff/permissions/role-groups';

describe('Référentiel diagnostique — permissions', () => {
  it('autorise la lecture à tous les rôles cliniques', () => {
    expect(DIAGNOSIS_CATALOG_READ_ROLES).toContain(StaffRole.MEDECIN_STAGIAIRE);
    expect(DIAGNOSIS_CATALOG_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    expect(DIAGNOSIS_CATALOG_READ_ROLES).toContain(StaffRole.PHARMACIEN);
  });

  it('ne donne PAS le droit de modifier le référentiel aux rôles junior/support', () => {
    expect(DIAGNOSIS_CATALOG_MANAGE_ROLES).not.toContain(
      StaffRole.MEDECIN_STAGIAIRE,
    );
    expect(DIAGNOSIS_CATALOG_MANAGE_ROLES).not.toContain(StaffRole.PHARMACIEN);
    expect(DIAGNOSIS_CATALOG_MANAGE_ROLES).not.toContain(
      StaffRole.AIDE_SOIGNANT,
    );
  });

  it('autorise un médecin chef de service à gérer le référentiel', () => {
    expect(DIAGNOSIS_CATALOG_MANAGE_ROLES).toContain(
      StaffRole.MEDECIN_CHEF_SERVICE,
    );
    expect(DIAGNOSIS_CATALOG_MANAGE_ROLES).toContain(StaffRole.MEDECIN_SUPERVISEUR);
  });

  it('réserve la désactivation à la direction / administration', () => {
    expect(DIAGNOSIS_CATALOG_DELETE_ROLES).toContain(StaffRole.SUPER_ADMIN);
    expect(DIAGNOSIS_CATALOG_DELETE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    expect(DIAGNOSIS_CATALOG_DELETE_ROLES).toContain(
      StaffRole.MEDECIN_DIRECTEUR,
    );
    expect(DIAGNOSIS_CATALOG_DELETE_ROLES).not.toContain(
      StaffRole.MEDECIN_CHEF_SERVICE,
    );
    expect(DIAGNOSIS_CATALOG_DELETE_ROLES).not.toContain(StaffRole.PHARMACIEN);
  });

  it('réserve la revue des mappings à la direction médicale et à l’IT', () => {
    expect(DIAGNOSIS_REVIEW_ROLES).toContain(StaffRole.MEDECIN_SUPERVISEUR);
    expect(DIAGNOSIS_REVIEW_ROLES).toContain(StaffRole.INFORMATICIEN);
    expect(DIAGNOSIS_REVIEW_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
    expect(DIAGNOSIS_REVIEW_ROLES).not.toContain(StaffRole.SECRETAIRE);
  });
});
