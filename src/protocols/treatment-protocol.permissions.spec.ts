import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  PRESCRIPTION_CREATE_ROLES,
  TREATMENT_PROTOCOL_APPLY_ROLES,
  TREATMENT_PROTOCOL_DELETE_ROLES,
  TREATMENT_PROTOCOL_MANAGE_ROLES,
  TREATMENT_PROTOCOL_READ_ROLES,
} from '../staff/permissions/role-groups';

describe('Protocoles thérapeutiques — permissions', () => {
  it('autorise la lecture à tous les rôles cliniques', () => {
    expect(TREATMENT_PROTOCOL_READ_ROLES).toContain(
      StaffRole.MEDECIN_STAGIAIRE,
    );
    expect(TREATMENT_PROTOCOL_READ_ROLES).toContain(StaffRole.PHARMACIEN);
  });

  it('sépare lecture et gestion', () => {
    expect(TREATMENT_PROTOCOL_READ_ROLES).not.toBe(
      TREATMENT_PROTOCOL_MANAGE_ROLES,
    );
    expect(TREATMENT_PROTOCOL_MANAGE_ROLES).not.toContain(
      StaffRole.PHARMACIEN,
    );
    expect(TREATMENT_PROTOCOL_MANAGE_ROLES).not.toContain(
      StaffRole.MEDECIN_STAGIAIRE,
    );
  });

  it('aligne strictement l’application sur le droit de prescrire', () => {
    expect(TREATMENT_PROTOCOL_APPLY_ROLES).toEqual(PRESCRIPTION_CREATE_ROLES);
    expect(TREATMENT_PROTOCOL_APPLY_ROLES).not.toContain(
      StaffRole.MEDECIN_STAGIAIRE,
    );
  });

  it('réserve la désactivation à la direction / administration', () => {
    expect(TREATMENT_PROTOCOL_DELETE_ROLES).toContain(StaffRole.SUPER_ADMIN);
    expect(TREATMENT_PROTOCOL_DELETE_ROLES).toContain(
      StaffRole.ADMIN_HOPITAL,
    );
    expect(TREATMENT_PROTOCOL_DELETE_ROLES).not.toContain(
      StaffRole.MEDECIN_SIMPLE,
    );
  });
});
