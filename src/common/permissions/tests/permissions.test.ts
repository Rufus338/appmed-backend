import { Test, TestingModule } from '@nestjs/testing';
import { PermissionsService, StaffContext } from '../permissions.service';
import { Permission, ResourceType } from '../permissions.constants';
import { StaffRole } from '../../../staff/staff.entity';

describe('PermissionsService', () => {
  let service: PermissionsService;

  // Contextes de test
  const medecinContext: StaffContext = {
    staffId: 1,
    staffRole: StaffRole.MEDECIN,
    structureId: 1,
    userId: 1,
    email: 'medecin@test.com',
  };

  const infirmierContext: StaffContext = {
    staffId: 2,
    staffRole: StaffRole.INFIRMIER,
    structureId: 1,
    userId: 2,
    email: 'infirmier@test.com',
  };

  const secretaireContext: StaffContext = {
    staffId: 3,
    staffRole: StaffRole.SECRETAIRE,
    structureId: 1,
    userId: 3,
    email: 'secretaire@test.com',
  };

  const adminHopitalContext: StaffContext = {
    staffId: 4,
    staffRole: StaffRole.ADMIN_HOPITAL,
    structureId: 1,
    userId: 4,
    email: 'admin@test.com',
  };

  const laboContext: StaffContext = {
    staffId: 5,
    staffRole: StaffRole.LABO,
    structureId: 1,
    userId: 5,
    email: 'labo@test.com',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PermissionsService],
    }).compile();

    service = module.get<PermissionsService>(PermissionsService);
  });

  describe('Permissions PATIENT', () => {
    it('MEDECIN peut CREATE patient', () => {
      const result = service.hasPermission(
        medecinContext,
        ResourceType.PATIENT,
        Permission.CREATE,
      );
      expect(result.allowed).toBe(true);
    });

    it('INFIRMIER ne peut pas CREATE patient', () => {
      const result = service.hasPermission(
        infirmierContext,
        ResourceType.PATIENT,
        Permission.CREATE,
      );
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('non autorisé');
    });

    it('SECRETAIRE peut CREATE patient', () => {
      const result = service.hasPermission(
        secretaireContext,
        ResourceType.PATIENT,
        Permission.CREATE,
      );
      expect(result.allowed).toBe(true);
    });

    it('Tous les rôles autorisés peuvent READ patient', () => {
      const roles = [
        medecinContext,
        infirmierContext,
        secretaireContext,
        adminLocalContext,
      ];

      roles.forEach((context) => {
        const result = service.hasPermission(
          context,
          ResourceType.PATIENT,
          Permission.READ,
        );
        expect(result.allowed).toBe(true);
      });
    });

    it('LABO ne peut pas accéder aux patients', () => {
      const result = service.hasPermission(
        laboContext,
        ResourceType.PATIENT,
        Permission.READ,
      );
      expect(result.allowed).toBe(false);
    });
  });

  describe('Permissions CONSULTATION', () => {
    it('Seul MEDECIN peut CREATE consultation', () => {
      const medecinResult = service.hasPermission(
        medecinContext,
        ResourceType.CONSULTATION,
        Permission.CREATE,
      );
      expect(medecinResult.allowed).toBe(true);

      const infirmierResult = service.hasPermission(
        infirmierContext,
        ResourceType.CONSULTATION,
        Permission.CREATE,
      );
      expect(infirmierResult.allowed).toBe(false);
    });

    it('MEDECIN, INFIRMIER, ADMIN_HOPITAL peuvent READ consultation', () => {
      const autorisedRoles = [
        medecinContext,
        infirmierContext,
        adminHopitalContext,
      ];

      autorisedRoles.forEach((context) => {
        const result = service.hasPermission(
          context,
          ResourceType.CONSULTATION,
          Permission.READ,
        );
        expect(result.allowed).toBe(true);
      });
    });

    it('SECRETAIRE ne peut pas READ consultation', () => {
      const result = service.hasPermission(
        secretaireContext,
        ResourceType.CONSULTATION,
        Permission.READ,
      );
      expect(result.allowed).toBe(false);
    });

    it('Seul MEDECIN peut VALIDATE consultation', () => {
      const medecinResult = service.hasPermission(
        medecinContext,
        ResourceType.CONSULTATION,
        Permission.VALIDATE,
      );
      expect(medecinResult.allowed).toBe(true);

      const infirmierResult = service.hasPermission(
        infirmierContext,
        ResourceType.CONSULTATION,
        Permission.VALIDATE,
      );
      expect(infirmierResult.allowed).toBe(false);
    });
  });

  describe('Permissions EXAMINATION', () => {
    it('MEDECIN et LABO peuvent CREATE examination', () => {
      const medecinResult = service.hasPermission(
        medecinContext,
        ResourceType.EXAMINATION,
        Permission.CREATE,
      );
      expect(medecinResult.allowed).toBe(true);

      const laboResult = service.hasPermission(
        laboContext,
        ResourceType.EXAMINATION,
        Permission.CREATE,
      );
      expect(laboResult.allowed).toBe(true);
    });

    it('INFIRMIER ne peut pas CREATE examination', () => {
      const result = service.hasPermission(
        infirmierContext,
        ResourceType.EXAMINATION,
        Permission.CREATE,
      );
      expect(result.allowed).toBe(false);
    });
  });

  describe('Permissions NURSE_OBSERVATION', () => {
    it('Seul INFIRMIER peut CREATE observation', () => {
      const infirmierResult = service.hasPermission(
        infirmierContext,
        ResourceType.NURSE_OBSERVATION,
        Permission.CREATE,
      );
      expect(infirmierResult.allowed).toBe(true);

      const medecinResult = service.hasPermission(
        medecinContext,
        ResourceType.NURSE_OBSERVATION,
        Permission.CREATE,
      );
      expect(medecinResult.allowed).toBe(false);
    });

    it('MEDECIN, INFIRMIER, ADMIN_HOPITAL peuvent READ observation', () => {
      const autorisedRoles = [
        medecinContext,
        infirmierContext,
        adminHopitalContext,
      ];

      autorisedRoles.forEach((context) => {
        const result = service.hasPermission(
          context,
          ResourceType.NURSE_OBSERVATION,
          Permission.READ,
        );
        expect(result.allowed).toBe(true);
      });
    });
  });

  describe('Permissions DASHBOARD', () => {
    it('Seul ADMIN_HOPITAL peut VIEW_STATISTICS', () => {
      const adminResult = service.hasPermission(
        adminHopitalContext,
        ResourceType.DASHBOARD,
        Permission.VIEW_STATISTICS,
      );
      expect(adminResult.allowed).toBe(true);

      const medecinResult = service.hasPermission(
        medecinContext,
        ResourceType.DASHBOARD,
        Permission.VIEW_STATISTICS,
      );
      expect(medecinResult.allowed).toBe(false);
    });
  });

  describe('Permissions multiples', () => {
    it('MEDECIN a toutes les permissions consultation (accès médical complet)', () => {
      const result = service.hasMultiplePermissions(
        medecinContext,
        ResourceType.CONSULTATION,
        [
          Permission.CREATE,
          Permission.READ,
          Permission.UPDATE,
          Permission.VALIDATE,
        ],
        true, // toutes requises
      );
      expect(result.allowed).toBe(true);
    });

    it("INFIRMIER n'a pas toutes les permissions consultation", () => {
      const result = service.hasMultiplePermissions(
        infirmierContext,
        ResourceType.CONSULTATION,
        [
          Permission.CREATE,
          Permission.READ,
          Permission.UPDATE,
          Permission.VALIDATE,
        ],
        true, // toutes requises
      );
      expect(result.allowed).toBe(false);
    });

    it('INFIRMIER a au moins une permission consultation (READ)', () => {
      const result = service.hasMultiplePermissions(
        infirmierContext,
        ResourceType.CONSULTATION,
        [
          Permission.CREATE,
          Permission.READ,
          Permission.UPDATE,
          Permission.VALIDATE,
        ],
        false, // au moins une requise
      );
      expect(result.allowed).toBe(true);
    });
  });

  describe('Permissions complexes', () => {
    it('MEDECIN a FULL_MEDICAL_ACCESS sur consultation', () => {
      const result = service.hasComplexPermission(
        medecinContext,
        ResourceType.CONSULTATION,
        'FULL_MEDICAL_ACCESS',
      );
      expect(result.allowed).toBe(true);
    });

    it("INFIRMIER n'a pas FULL_MEDICAL_ACCESS sur consultation", () => {
      const result = service.hasComplexPermission(
        infirmierContext,
        ResourceType.CONSULTATION,
        'FULL_MEDICAL_ACCESS',
      );
      expect(result.allowed).toBe(false);
    });
  });

  describe('Accès aux ressources avec propriété', () => {
    it('Staff peut accéder à ses propres ressources', () => {
      const result = service.canAccessResource(
        medecinContext,
        ResourceType.CONSULTATION,
        Permission.READ,
        medecinContext.userId, // même utilisateur
        medecinContext.structureId,
      );
      expect(result.allowed).toBe(true);
    });

    it("ADMIN_HOPITAL peut accéder aux ressources d'autres utilisateurs", () => {
      const result = service.canAccessResource(
        adminHopitalContext,
        ResourceType.CONSULTATION,
        Permission.READ,
        medecinContext.userId, // autre utilisateur
        adminLocalContext.structureId,
      );
      expect(result.allowed).toBe(true);
    });

    it("SECRETAIRE ne peut pas accéder aux ressources d'autres utilisateurs", () => {
      const result = service.canAccessResource(
        secretaireContext,
        ResourceType.PATIENT,
        Permission.READ,
        medecinContext.userId, // autre utilisateur
        secretaireContext.structureId,
      );
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('propres ressources');
    });

    it("Staff ne peut pas accéder aux ressources d'autres structures", () => {
      const result = service.canAccessResource(
        medecinContext,
        ResourceType.CONSULTATION,
        Permission.READ,
        medecinContext.userId,
        999, // autre structure
      );
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('structure');
    });
  });

  describe('Récupération des permissions', () => {
    it("Récupère toutes les permissions d'un médecin pour consultation", () => {
      const permissions = service.getStaffPermissions(
        medecinContext,
        ResourceType.CONSULTATION,
      );

      expect(permissions).toContain(Permission.CREATE);
      expect(permissions).toContain(Permission.READ);
      expect(permissions).toContain(Permission.UPDATE);
      expect(permissions).toContain(Permission.DELETE);
      expect(permissions).toContain(Permission.VALIDATE);
      expect(permissions).toContain(Permission.EXPORT);
      expect(permissions).toContain(Permission.ANALYZE);
    });

    it("Récupère les permissions limitées d'un infirmier pour consultation", () => {
      const permissions = service.getStaffPermissions(
        infirmierContext,
        ResourceType.CONSULTATION,
      );

      expect(permissions).toContain(Permission.READ);
      expect(permissions).toContain(Permission.EXPORT);
      expect(permissions).not.toContain(Permission.CREATE);
      expect(permissions).not.toContain(Permission.VALIDATE);
    });
  });

  describe('Génération de rapport', () => {
    it('Génère un rapport complet pour un médecin', () => {
      const report = service.generatePermissionReport(medecinContext) as any;

      expect(report).toHaveProperty('staff');
      expect(report).toHaveProperty('permissions');
      expect(report.staff.role).toBe(StaffRole.MEDECIN);
      expect(report.permissions).toHaveProperty(ResourceType.CONSULTATION);
      expect(report.permissions[ResourceType.CONSULTATION]).toContain(
        Permission.CREATE,
      );
    });
  });

  describe('Enforcement strict', () => {
    it("N'lance pas d'exception pour permission valide", () => {
      expect(() => {
        service.enforcePermission(
          medecinContext,
          ResourceType.CONSULTATION,
          Permission.CREATE,
        );
      }).not.toThrow();
    });

    it('Lance ForbiddenException pour permission invalide', () => {
      expect(() => {
        service.enforcePermission(
          infirmierContext,
          ResourceType.CONSULTATION,
          Permission.CREATE,
        );
      }).toThrow('non autorisé');
    });
  });

  describe("Gestion d'erreurs", () => {
    it('Gère les ressources inexistantes', () => {
      const result = service.hasPermission(
        medecinContext,
        'RESOURCE_INEXISTANTE' as any,
        Permission.READ,
      );
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('non définie');
    });

    it('Gère les actions inexistantes', () => {
      const result = service.hasPermission(
        medecinContext,
        ResourceType.CONSULTATION,
        'ACTION_INEXISTANTE' as any,
      );
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('non définie');
    });
  });
});
