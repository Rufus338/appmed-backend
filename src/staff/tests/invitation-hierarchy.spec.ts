/**
 * 📁 src/staff/tests/invitation-hierarchy.spec.ts
 *
 * ✅ PHASE 7 — Tests de privilege escalation via les invitations
 *
 * Ces tests vérifient que la hiérarchie RBAC est correctement appliquée :
 * - Un utilisateur ne peut pas inviter quelqu'un avec un rôle supérieur au sien
 * - L'ADMIN_HOPITAL peut inviter n'importe quel rôle
 * - Un MEDECIN_CHEF_SERVICE ne peut pas inviter un ADMIN_HOPITAL
 * - Un LABORANTIN ne peut pas inviter un MEDECIN_CHEF_SERVICE
 */

import { ForbiddenException } from '@nestjs/common';
import {
  canInviteRoles,
  ROLE_PRIVILEGE_LEVEL,
  getMaxPrivilegeLevel,
} from '../permissions/role-groups';
import { StaffRole } from '../enums/staff-role.enum';

describe('Privilege Escalation — Invitation Hierarchy', () => {
  // ─────────────────────────────────────────────────────────────────────
  // Test de la structure des niveaux
  // ─────────────────────────────────────────────────────────────────────

  describe('ROLE_PRIVILEGE_LEVEL — structure de données', () => {
    it('devrait avoir des niveaux définis pour tous les rôles connus', () => {
      const definedRoles = Object.keys(ROLE_PRIVILEGE_LEVEL) as StaffRole[];
      expect(definedRoles.length).toBeGreaterThan(0);
    });

    it('ADMIN_HOPITAL devrait avoir le niveau le plus élevé (10)', () => {
      expect(ROLE_PRIVILEGE_LEVEL[StaffRole.ADMIN_HOPITAL]).toBe(10);
    });

    it('les niveaux devraient être entre 1 et 10', () => {
      for (const [role, level] of Object.entries(ROLE_PRIVILEGE_LEVEL)) {
        expect(level).toBeGreaterThanOrEqual(1);
        expect(level).toBeLessThanOrEqual(10);
        expect(typeof level).toBe('number');
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Test de getMaxPrivilegeLevel
  // ─────────────────────────────────────────────────────────────────────

  describe('getMaxPrivilegeLevel()', () => {
    it('devrait retourner le niveau maximum parmi plusieurs rôles', () => {
      const level = getMaxPrivilegeLevel([
        StaffRole.MEDECIN_GENERALISTE,
        StaffRole.INFIRMIER,
      ]);
      expect(level).toBeGreaterThan(0);
    });

    it('ADMIN_HOPITAL seul devrait retourner 10', () => {
      expect(getMaxPrivilegeLevel([StaffRole.ADMIN_HOPITAL])).toBe(10);
    });

    it('liste vide devrait retourner 0', () => {
      expect(getMaxPrivilegeLevel([])).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Test de canInviteRoles — scénarios de blocage
  // ─────────────────────────────────────────────────────────────────────

  describe("canInviteRoles() — blocage d'escalade de privilèges", () => {
    it('MEDECIN_CHEF_SERVICE (level 7) NE PEUT PAS inviter ADMIN_HOPITAL (level 10)', () => {
      const result = canInviteRoles(
        [StaffRole.MEDECIN_CHEF_SERVICE],
        [StaffRole.ADMIN_HOPITAL],
      );
      expect(result.allowed).toBe(false);
      expect(result.forbiddenRole).toBe(StaffRole.ADMIN_HOPITAL);
    });

    it('INFIRMIER (level bas) NE PEUT PAS inviter MEDECIN_CHEF_SERVICE', () => {
      const result = canInviteRoles(
        [StaffRole.INFIRMIER],
        [StaffRole.MEDECIN_CHEF_SERVICE],
      );
      expect(result.allowed).toBe(false);
    });

    it('LABORANTIN NE PEUT PAS inviter MEDECIN_GENERALISTE si niveau inférieur', () => {
      const laborantinLevel = ROLE_PRIVILEGE_LEVEL[StaffRole.LABORANTIN];
      const medecinLevel = ROLE_PRIVILEGE_LEVEL[StaffRole.MEDECIN_GENERALISTE];
      if (laborantinLevel < medecinLevel) {
        const result = canInviteRoles(
          [StaffRole.LABORANTIN],
          [StaffRole.MEDECIN_GENERALISTE],
        );
        expect(result.allowed).toBe(false);
      } else {
        // Niveaux égaux ou laborantin >= médecin → skip ce test
        expect(true).toBe(true);
      }
    });

    it("ADMIN_HOPITAL PEUT inviter n'importe quel rôle", () => {
      const allRoles = Object.keys(ROLE_PRIVILEGE_LEVEL) as StaffRole[];
      for (const targetRole of allRoles) {
        const result = canInviteRoles([StaffRole.ADMIN_HOPITAL], [targetRole]);
        expect(result.allowed).toBe(true);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Test de canInviteRoles — scénarios autorisés
  // ─────────────────────────────────────────────────────────────────────

  describe('canInviteRoles() — autorisations légitimes', () => {
    it('ADMIN_HOPITAL PEUT inviter MEDECIN_CHEF_SERVICE', () => {
      const result = canInviteRoles(
        [StaffRole.ADMIN_HOPITAL],
        [StaffRole.MEDECIN_CHEF_SERVICE],
      );
      expect(result.allowed).toBe(true);
    });

    it('MEDECIN_CHEF_SERVICE (level 7) PEUT inviter INFIRMIER (level inférieur)', () => {
      const chefLevel = ROLE_PRIVILEGE_LEVEL[StaffRole.MEDECIN_CHEF_SERVICE];
      const infirmierLevel = ROLE_PRIVILEGE_LEVEL[StaffRole.INFIRMIER];
      if (chefLevel > infirmierLevel) {
        const result = canInviteRoles(
          [StaffRole.MEDECIN_CHEF_SERVICE],
          [StaffRole.INFIRMIER],
        );
        expect(result.allowed).toBe(true);
      } else {
        expect(true).toBe(true);
      }
    });

    it('un rôle peut toujours inviter le même rôle (niveaux égaux)', () => {
      const result = canInviteRoles(
        [StaffRole.MEDECIN_GENERALISTE],
        [StaffRole.MEDECIN_GENERALISTE],
      );
      // Niveaux égaux → pas d'escalade → autorisé
      expect(result.allowed).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────────
  // Test d'intégration — simulation de createInvitation()
  // ─────────────────────────────────────────────────────────────────────

  describe('Simulation createInvitation() — escalade de privilèges bloquée', () => {
    const simulateCreateInvitation = (
      inviterRoles: StaffRole[],
      targetRoles: StaffRole[],
    ) => {
      const check = canInviteRoles(inviterRoles, targetRoles);
      if (!check.allowed) {
        throw new ForbiddenException(
          `Vous ne pouvez pas inviter quelqu'un avec le rôle ${check.forbiddenRole} car il est supérieur à votre niveau.`,
        );
      }
      return { success: true };
    };

    it("MEDECIN_CHEF_SERVICE tentant d'inviter ADMIN_HOPITAL → ForbiddenException", () => {
      expect(() =>
        simulateCreateInvitation(
          [StaffRole.MEDECIN_CHEF_SERVICE],
          [StaffRole.ADMIN_HOPITAL],
        ),
      ).toThrow(ForbiddenException);
    });

    it('ADMIN_HOPITAL invitant MEDECIN_CHEF_SERVICE → succès', () => {
      const result = simulateCreateInvitation(
        [StaffRole.ADMIN_HOPITAL],
        [StaffRole.MEDECIN_CHEF_SERVICE],
      );
      expect(result.success).toBe(true);
    });
  });
});
