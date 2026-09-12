/**
 * Tests unitaires pour role-groups.ts — hiérarchie, pôles, permissions.
 */
import {
  ROLE_PRIVILEGE_LEVEL,
  getMaxPrivilegeLevel,
  canInviteRoles,
  CLINICAL_READ_ROLES,
  CLINICAL_WRITE_ROLES,
  EXAM_CREATE_ROLES,
  EXAM_UPDATE_ROLES,
  POLE_MEDICAL,
  POLE_SOINS,
  POLE_MEDICO_TECHNIQUE,
  POLE_ADMINISTRATIF,
  ALL_HOSPITAL_ROLES,
  DIRECTION_POLE,
  LAB_ROLES,
  LAB_TECH_ROLES,
  ALL_LAB_ROLES,
  ALL_MEDICAL_ROLES,
} from './role-groups';
import { StaffRole } from '../entities/membership-role.entity';

describe('Hiérarchie hospitalière', () => {
  it('SUPER_ADMIN (12) > MEDECIN_DIRECTEUR (11) > ADMIN_HOPITAL (10)', () => {
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.SUPER_ADMIN]).toBe(12);
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.MEDECIN_DIRECTEUR]).toBe(11);
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.ADMIN_HOPITAL]).toBe(10);
  });

  it('LABORANTIN (4) > TECHNICIEN_LABO (3)', () => {
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.LABORANTIN]).toBeGreaterThan(
      ROLE_PRIVILEGE_LEVEL[StaffRole.TECHNICIEN_LABO],
    );
  });

  it('Nouveaux rôles ont des niveaux valides', () => {
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.TECHNICIEN_LABO]).toBe(3);
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.COMPTABLE]).toBe(3);
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.AIDE_SOIGNANT]).toBe(2);
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.CAISSIER]).toBe(3);
    expect(ROLE_PRIVILEGE_LEVEL[StaffRole.RECEPTIONNISTE]).toBe(3);
  });
});

describe('Invitations', () => {
  it('SUPER_ADMIN peut inviter tout le monde', () => {
    expect(canInviteRoles([StaffRole.SUPER_ADMIN], [StaffRole.MEDECIN_SIMPLE]).allowed).toBe(true);
    expect(canInviteRoles([StaffRole.SUPER_ADMIN], [StaffRole.INFIRMIER_STAGIAIRE]).allowed).toBe(true);
  });

  it('MEDECIN_DIRECTEUR ne peut pas inviter SUPER_ADMIN', () => {
    const r = canInviteRoles([StaffRole.MEDECIN_DIRECTEUR], [StaffRole.SUPER_ADMIN]);
    expect(r.allowed).toBe(false);
  });

  it('MEDECIN_CHEF_SERVICE peut inviter MEDECIN_SIMPLE', () => {
    expect(canInviteRoles([StaffRole.MEDECIN_CHEF_SERVICE], [StaffRole.MEDECIN_SIMPLE]).allowed).toBe(true);
  });

  it('MEDECIN_SIMPLE ne peut pas inviter MEDECIN_SIMPLE', () => {
    expect(canInviteRoles([StaffRole.MEDECIN_SIMPLE], [StaffRole.MEDECIN_SIMPLE]).allowed).toBe(false);
  });

  it('LABORANTIN peut inviter TECHNICIEN_LABO', () => {
    expect(canInviteRoles([StaffRole.LABORANTIN], [StaffRole.TECHNICIEN_LABO]).allowed).toBe(true);
  });

  it('getMaxPrivilegeLevel — tableau vide = 0, multi-rôles = max', () => {
    expect(getMaxPrivilegeLevel([])).toBe(0);
    expect(getMaxPrivilegeLevel([StaffRole.SECRETAIRE, StaffRole.MEDECIN_DIRECTEUR])).toBe(11);
  });
});

describe('Pôles hospitaliers', () => {
  it('POLE_MEDICAL contient les médecins', () => {
    expect(POLE_MEDICAL).toContain(StaffRole.MEDECIN_DIRECTEUR);
    expect(POLE_MEDICAL).toContain(StaffRole.MEDECIN_SIMPLE);
    expect(POLE_MEDICAL).toContain(StaffRole.MEDECIN_STAGIAIRE);
    expect(POLE_MEDICAL).not.toContain(StaffRole.INFIRMIER_SIMPLE);
    expect(POLE_MEDICAL).not.toContain(StaffRole.LABORANTIN);
  });

  it('POLE_SOINS contient infirmiers + AIDE_SOIGNANT', () => {
    expect(POLE_SOINS).toContain(StaffRole.INFIRMIER_CHEF);
    expect(POLE_SOINS).toContain(StaffRole.INFIRMIER_SIMPLE);
    expect(POLE_SOINS).toContain(StaffRole.AIDE_SOIGNANT);
    expect(POLE_SOINS).not.toContain(StaffRole.MEDECIN_SIMPLE);
  });

  it('POLE_MEDICO_TECHNIQUE contient PHARMACIEN + LABO', () => {
    expect(POLE_MEDICO_TECHNIQUE).toContain(StaffRole.PHARMACIEN);
    expect(POLE_MEDICO_TECHNIQUE).toContain(StaffRole.LABORANTIN);
    expect(POLE_MEDICO_TECHNIQUE).toContain(StaffRole.TECHNICIEN_LABO);
  });

  it('POLE_ADMINISTRATIF contient CAISSIER + COMPTABLE + RECEPTIONNISTE', () => {
    expect(POLE_ADMINISTRATIF).toContain(StaffRole.CAISSIER);
    expect(POLE_ADMINISTRATIF).toContain(StaffRole.COMPTABLE);
    expect(POLE_ADMINISTRATIF).toContain(StaffRole.RECEPTIONNISTE);
    expect(POLE_ADMINISTRATIF).not.toContain(StaffRole.MEDECIN_SIMPLE);
  });

  it('DIRECTION_POLE = 3 rôles', () => {
    expect(DIRECTION_POLE).toContain(StaffRole.SUPER_ADMIN);
    expect(DIRECTION_POLE).toContain(StaffRole.ADMIN_HOPITAL);
    expect(DIRECTION_POLE).toContain(StaffRole.MEDECIN_DIRECTEUR);
    expect(DIRECTION_POLE).toHaveLength(3);
  });

  it('ALL_HOSPITAL_ROLES contient les nouveaux rôles', () => {
    expect(ALL_HOSPITAL_ROLES).toContain(StaffRole.TECHNICIEN_LABO);
    expect(ALL_HOSPITAL_ROLES).toContain(StaffRole.COMPTABLE);
    expect(ALL_HOSPITAL_ROLES).toContain(StaffRole.AIDE_SOIGNANT);
    // SUPER_ADMIN est dans ALL_MEDICAL_ROLES (donc dans ALL_HOSPITAL_ROLES par composition)
    // — c'est normal car un SUPER_ADMIN peut aussi agir en tant que médecin.
  });
});

describe('Groupes fonctionnels', () => {
  it('EXAM_UPDATE_ROLES inclut LABORANTIN + TECHNICIEN_LABO', () => {
    expect(EXAM_UPDATE_ROLES).toContain(StaffRole.LABORANTIN);
    expect(EXAM_UPDATE_ROLES).toContain(StaffRole.TECHNICIEN_LABO);
  });

  it('EXAM_CREATE_ROLES exclut les stagiaires', () => {
    expect(EXAM_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
    expect(EXAM_CREATE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
  });

  it('LAB_ROLES = [LABORANTIN], LAB_TECH_ROLES = [TECHNICIEN_LABO]', () => {
    expect(LAB_ROLES).toContain(StaffRole.LABORANTIN);
    expect(LAB_ROLES).toContain(StaffRole.SUPER_ADMIN); // SUPER_ADMIN a accès partout
    expect(LAB_TECH_ROLES).toEqual([StaffRole.TECHNICIEN_LABO]);
    expect(ALL_LAB_ROLES.length).toBeGreaterThanOrEqual(3);
  });

  it('CLINICAL_READ_ROLES inclut AIDE_SOIGNANT + TECHNICIEN_LABO', () => {
    expect(CLINICAL_READ_ROLES).toContain(StaffRole.AIDE_SOIGNANT);
    expect(CLINICAL_READ_ROLES).toContain(StaffRole.TECHNICIEN_LABO);
    expect(CLINICAL_READ_ROLES).toContain(StaffRole.COMPTABLE);
  });

  it('CLINICAL_WRITE_ROLES exclut AIDE_SOIGNANT et TECHNICIEN_LABO', () => {
    expect(CLINICAL_WRITE_ROLES).not.toContain(StaffRole.AIDE_SOIGNANT);
    expect(CLINICAL_WRITE_ROLES).not.toContain(StaffRole.TECHNICIEN_LABO);
  });
});
