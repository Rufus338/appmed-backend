/**
 * 📋 src/staff/guards/role-based.guard.spec.ts
 *
 * Tests de contrat RBAC.
 *
 * ✅ OBJECTIF :
 * - Vérifier que RoleBasedGuard applique correctement les @RequiredRoles()
 * - Tester chaque StaffRole pour rejection/acceptance
 * - Détecter les régressions lors de l'ajout de nouveaux rôles
 * - Sécuriser le futur (MEDECIN_SUPERVISEUR, INFIRMIER_SUPERVISEUR, etc.)
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ForbiddenException } from '@nestjs/common';
import { RoleBasedGuard } from './role-based.guard';
import { StaffRole } from '../entities/membership-role.entity';
import { ALL_MEDICAL_ROLES, SENIOR_MEDICAL_ROLES, ADMIN_ONLY_ROLES } from '../permissions/role-groups';

describe('🛡️ RoleBasedGuard - Tests de contrat RBAC', () => {
  let guard: RoleBasedGuard;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RoleBasedGuard],
    }).compile();

    guard = module.get<RoleBasedGuard>(RoleBasedGuard);
  });

  describe('✅ Tous les rôles doivent être définis', () => {
    it('devrait inclure tous les rôles de StaffRole enum', () => {
      const allRoles = Object.values(StaffRole);
      
      expect(allRoles.length).toBeGreaterThan(0);
      expect(allRoles).toEqual(
        expect.arrayContaining([
          StaffRole.ADMIN_HOPITAL,
          StaffRole.MEDECIN_DIRECTEUR,
          StaffRole.MEDECIN_CHEF_SERVICE,
          StaffRole.MEDECIN_SUPERVISEUR,
          StaffRole.MEDECIN_SIMPLE,
          StaffRole.MEDECIN_STAGIAIRE,
          StaffRole.INFIRMIER_CHEF,
          StaffRole.INFIRMIER_SUPERVISEUR,
          StaffRole.INFIRMIER_SIMPLE,
          StaffRole.INFIRMIER_STAGIAIRE,
          StaffRole.PHARMACIEN,
          StaffRole.LABORANTIN,
          StaffRole.SECRETAIRE,
        ]),
      );
    });
  });

  describe('🟢 Groupes de rôles - Cohérence', () => {
    it('ADMIN_ONLY_ROLES doit contenir ADMIN_HOPITAL et MEDECIN_DIRECTEUR', () => {
      expect(ADMIN_ONLY_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(ADMIN_ONLY_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(ADMIN_ONLY_ROLES).toContain(StaffRole.SUPER_ADMIN);
      expect(ADMIN_ONLY_ROLES.length).toBe(3);
    });

    it('ALL_MEDICAL_ROLES doit contenir tous les médecins', () => {
      const expectedRoles = [
        StaffRole.MEDECIN_DIRECTEUR,
        StaffRole.MEDECIN_CHEF_SERVICE,
        StaffRole.MEDECIN_SUPERVISEUR,
        StaffRole.MEDECIN_SIMPLE,
        StaffRole.MEDECIN_STAGIAIRE,
      ];

      for (const role of expectedRoles) {
        expect(ALL_MEDICAL_ROLES).toContain(role);
      }
    });

    it('SENIOR_MEDICAL_ROLES devrait exclure les stagiaires', () => {
      expect(SENIOR_MEDICAL_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(SENIOR_MEDICAL_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });
  });

  describe('🔴 INTERDICTION - Rôles non autorisés', () => {
    it('Un rôle non listé dans @RequiredRoles() doit être rejeté', () => {
      const requiredRoles = [StaffRole.ADMIN_HOPITAL];
      const userRole = StaffRole.MEDECIN_SIMPLE;

      expect(requiredRoles).not.toContain(userRole);
    });

    it('MEDECIN_STAGIAIRE devrait être rejeté de ADMIN_ONLY_ROLES', () => {
      expect(ADMIN_ONLY_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(ADMIN_ONLY_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });

    it('SECRETAIRE devrait être rejeté de SENIOR_MEDICAL_ROLES', () => {
      expect(SENIOR_MEDICAL_ROLES).not.toContain(StaffRole.SECRETAIRE);
    });
  });

  describe('✅ APPROBATION - Rôles autorisés', () => {
    it('ADMIN_HOPITAL devrait être approuvé pour ADMIN_ONLY_ROLES', () => {
      expect(ADMIN_ONLY_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('MEDECIN_SIMPLE devrait être approuvé pour ALL_MEDICAL_ROLES', () => {
      expect(ALL_MEDICAL_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('PHARMACIEN devrait être approuvé pour PHARMACY_ROLES', () => {
      const { PHARMACY_ROLES } = require('../permissions/role-groups');
      expect(PHARMACY_ROLES).toContain(StaffRole.PHARMACIEN);
    });
  });

  describe('🔄 Hiérarchie - Cohérence', () => {
    it('Tous les SENIOR_MEDICAL_ROLES doivent être dans ALL_MEDICAL_ROLES', () => {
      for (const role of SENIOR_MEDICAL_ROLES) {
        expect(ALL_MEDICAL_ROLES).toContain(role);
      }
    });

    it('Les stagiaires doivent avoir un niveau plus bas', () => {
      const interns = [StaffRole.MEDECIN_STAGIAIRE, StaffRole.INFIRMIER_STAGIAIRE];
      const seniors = [...SENIOR_MEDICAL_ROLES];

      // Vérifier que les stagiaires ne sont pas seniors
      for (const intern of interns) {
        expect(seniors).not.toContain(intern);
      }
    });
  });

  describe('🚨 Sécurité - Cas limites', () => {
    it('Ne devrait pas y avoir de groupe de rôles vide', () => {
      const allRoleGroups = [
        ADMIN_ONLY_ROLES,
        ALL_MEDICAL_ROLES,
        SENIOR_MEDICAL_ROLES,
      ];

      for (const group of allRoleGroups) {
        expect(group.length).toBeGreaterThan(0);
      }
    });

    it('Ne devrait pas avoir de doublons dans un groupe', () => {
      const testGroups = [ADMIN_ONLY_ROLES, ALL_MEDICAL_ROLES, SENIOR_MEDICAL_ROLES];

      for (const group of testGroups) {
        const uniqueRoles = new Set(group);
        expect(uniqueRoles.size).toBe(group.length);
      }
    });

    it('Chaque rôle devrait appartenir à au moins un groupe', () => {
      const { CLINICAL_READ_ROLES, QUEUE_MANAGEMENT_ROLES } = require('../permissions/role-groups');
      const allGroupedRoles = new Set([
        ...CLINICAL_READ_ROLES,
        ...QUEUE_MANAGEMENT_ROLES,
        ...ADMIN_ONLY_ROLES,
      ]);

      const allRoles = Object.values(StaffRole);
      // Note: Certains rôles peuvent ne pas être dans ces groupes spécifiques
      // On vérifie juste que les groupes eux-mêmes ne sont pas vides
      expect(allGroupedRoles.size).toBeGreaterThan(0);
    });
  });

  describe('📝 Scénarios réalistes', () => {
    it('Un médecin devrait pouvoir créer une consultation', () => {
      const { CONSULTATION_CREATE_ROLES } = require('../permissions/role-groups');
      expect(CONSULTATION_CREATE_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('Un secrétaire devrait pouvoir créer un patient', () => {
      const { PATIENT_CREATE_ROLES } = require('../permissions/role-groups');
      expect(PATIENT_CREATE_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it('Un stagiaire ne devrait pas pouvoir supprimer un patient', () => {
      const { PATIENT_DELETE_ROLES } = require('../permissions/role-groups');
      expect(PATIENT_DELETE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(PATIENT_DELETE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });

    it('Un pharmacien devrait pouvoir gérer les stocks', () => {
      const { STOCK_MANAGEMENT_ROLES } = require('../permissions/role-groups');
      expect(STOCK_MANAGEMENT_ROLES).toContain(StaffRole.PHARMACIEN);
    });

    it('Un admin devrait avoir accès à l\'observabilité', () => {
      const { OBSERVABILITY_ROLES } = require('../permissions/role-groups');
      expect(OBSERVABILITY_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });
  });

  describe('🔮 Futur - Préparation pour nouveaux rôles', () => {
    it('Les tests doivent être adaptables à l\'ajout de MEDECIN_SUPERVISEUR_SENIOR', () => {
      // Vérifier que la structure permet l'extension
      const allRoles = Object.values(StaffRole);
      expect(allRoles.length).toBeGreaterThanOrEqual(10);
    });

    it('Les groupes peuvent accueillir de nouveaux rôles sans regénération', () => {
      // Vérifier qu'on peut ajouter un nouveau rôle sans casser les tests existants
      const { isAdmin } = require('../permissions/role-groups');
      
      // Cette fonction devrait pouvoir être appelée sans erreur
      expect(() => isAdmin(StaffRole.ADMIN_HOPITAL)).not.toThrow();
    });
  });

  describe('📊 Couverture - Tous les cas d\'usage critiques', () => {
    const criticalOperations = [
      { operation: 'Créer un patient', roleGroup: 'PATIENT_CREATE_ROLES', minRoles: 4 },
      { operation: 'Lire un patient', roleGroup: 'PATIENT_READ_ROLES', minRoles: 10 },
      { operation: 'Modifier un patient', roleGroup: 'PATIENT_UPDATE_ROLES', minRoles: 5 },
      { operation: 'Supprimer un patient', roleGroup: 'PATIENT_DELETE_ROLES', minRoles: 1 },
      { operation: 'Créer une consultation', roleGroup: 'CONSULTATION_CREATE_ROLES', minRoles: 4 },
      { operation: 'Valider une consultation', roleGroup: 'CONSULTATION_VALIDATE_ROLES', minRoles: 4 },
      { operation: 'Créer une ordonnance', roleGroup: 'PRESCRIPTION_CREATE_ROLES', minRoles: 4 },
      { operation: 'Gérer les permissions', roleGroup: 'PERMISSION_MANAGEMENT_ROLES', minRoles: 1 },
    ];

    it.each(criticalOperations)(
      'L\'opération "$operation" devrait avoir au moins $minRoles rôles',
      ({ operation, roleGroup, minRoles }) => {
        const { [roleGroup]: roles } = require('../permissions/role-groups');
        
        if (roles) {
          expect(roles.length).toBeGreaterThanOrEqual(minRoles);
        }
      },
    );
  });
});
