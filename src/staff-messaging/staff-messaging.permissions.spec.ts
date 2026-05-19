import {
  STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES,
  STAFF_MESSAGING_GROUP_CREATOR_ROLES,
  STAFF_MESSAGING_MODERATOR_ROLES,
  STAFF_MESSAGING_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 StaffMessaging RBAC groups', () => {
  it('autorise la lecture et la messagerie directe aux rôles staff actifs de la structure', () => {
    expect(STAFF_MESSAGING_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    expect(STAFF_MESSAGING_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    expect(STAFF_MESSAGING_ROLES).toContain(StaffRole.PHARMACIEN);
    expect(STAFF_MESSAGING_ROLES).toContain(StaffRole.LABORANTIN);
    expect(STAFF_MESSAGING_ROLES).toContain(StaffRole.SECRETAIRE);
  });

  it('réserve la création de groupes aux rôles d’encadrement et d’organisation', () => {
    expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).toContain(
      StaffRole.ADMIN_HOPITAL,
    );
    expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).toContain(
      StaffRole.MEDECIN_CHEF_SERVICE,
    );
    expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).toContain(
      StaffRole.INFIRMIER_SUPERVISEUR,
    );
    expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).toContain(
      StaffRole.SECRETAIRE,
    );
    expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).not.toContain(
      StaffRole.MEDECIN_SIMPLE,
    );
    expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).not.toContain(
      StaffRole.INFIRMIER_SIMPLE,
    );
  });

  it('étend les case rooms aux rôles cliniques de terrain sans ouvrir aux stagiaires', () => {
    STAFF_MESSAGING_GROUP_CREATOR_ROLES.forEach((role) => {
      expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).toContain(role);
    });

    expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).toContain(
      StaffRole.MEDECIN_SIMPLE,
    );
    expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).toContain(
      StaffRole.INFIRMIER_SIMPLE,
    );
    expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).toContain(
      StaffRole.PHARMACIEN,
    );
    expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).toContain(
      StaffRole.LABORANTIN,
    );
    expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).not.toContain(
      StaffRole.MEDECIN_STAGIAIRE,
    );
    expect(STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES).not.toContain(
      StaffRole.INFIRMIER_STAGIAIRE,
    );
  });

  it('restreint la modération aux rôles supervisés/admin uniquement', () => {
    STAFF_MESSAGING_MODERATOR_ROLES.forEach((role) => {
      expect(STAFF_MESSAGING_GROUP_CREATOR_ROLES).toContain(role);
      expect(STAFF_MESSAGING_ROLES).toContain(role);
    });

    expect(STAFF_MESSAGING_MODERATOR_ROLES).toContain(
      StaffRole.ADMIN_HOPITAL,
    );
    expect(STAFF_MESSAGING_MODERATOR_ROLES).toContain(
      StaffRole.MEDECIN_SUPERVISEUR,
    );
    expect(STAFF_MESSAGING_MODERATOR_ROLES).toContain(
      StaffRole.INFIRMIER_CHEF,
    );
    expect(STAFF_MESSAGING_MODERATOR_ROLES).not.toContain(
      StaffRole.SECRETAIRE,
    );
    expect(STAFF_MESSAGING_MODERATOR_ROLES).not.toContain(
      StaffRole.PHARMACIEN,
    );
  });
});