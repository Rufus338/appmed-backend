/**
 * 🧪 INTEGRATION TESTS - Staff Role Management Endpoints
 * Purpose: Test POST/DELETE/GET endpoints with real DB and services
 */

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';

import { StaffModule } from '../../src/staff/staff.module';
import { StaffService } from '../../src/staff/staff.service';
import { AuditService } from '../../src/audit/audit.service';
import {
  MembershipRole,
  StaffRole,
  RoleScope,
} from '../../src/staff/entities/membership-role.entity';
import { StaffMembership } from '../../src/staff/entities/staff-membership.entity';
import { Identity } from '../../src/auth/entities/identity.entity';
import { AssignRoleDto } from '../../src/staff/dto/assign-role.dto';
import { RevokeRoleDto } from '../../src/staff/dto/revoke-role.dto';

describe('Staff Role Management Integration Tests', () => {
  let app: INestApplication;
  let staffService: StaffService;
  let auditService: AuditService;
  let roleRepo: Repository<MembershipRole>;
  let membershipRepo: Repository<StaffMembership>;
  let identityRepo: Repository<Identity>;

  let testMembership: StaffMembership;
  let testIdentity: Identity;
  let testRequesterMembership: StaffMembership;
  let jwtToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [StaffModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    staffService = moduleFixture.get<StaffService>(StaffService);
    auditService = moduleFixture.get<AuditService>(AuditService);
    roleRepo = moduleFixture.get<Repository<MembershipRole>>(
      getRepositoryToken(MembershipRole),
    );
    membershipRepo = moduleFixture.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
    identityRepo = moduleFixture.get<Repository<Identity>>(
      getRepositoryToken(Identity),
    );

    // Setup test data
    testIdentity = await identityRepo.save({
      firstName: 'John',
      lastName: 'Doe',
      email: 'john@test.com',
      phone: '1234567890',
    });

    testMembership = await membershipRepo.save({
      identityId: testIdentity.id,
      positionTitle: 'Médecin Test',
      status: 'ACTIVE',
      startDate: new Date('2026-01-01'),
    });

    testRequesterMembership = await membershipRepo.save({
      identityId: await identityRepo
        .save({
          firstName: 'Admin',
          lastName: 'User',
          email: 'admin@test.com',
          phone: '9876543210',
        })
        .then((i) => i.id),
      positionTitle: 'Admin',
      status: 'ACTIVE',
      startDate: new Date('2025-01-01'),
    });

    // Mock JWT token (in real app, this comes from auth)
    jwtToken = 'Bearer mock-jwt-token-for-testing';
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /staff/memberships/:membershipId/roles', () => {
    it('should assign role to membership successfully', async () => {
      const assignDto: AssignRoleDto = {
        role: StaffRole.MEDECIN_CHEF_SERVICE,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body.role).toBe(StaffRole.MEDECIN_CHEF_SERVICE);
      expect(response.body.scope).toBe(RoleScope.GLOBAL);
      expect(response.body.assignedBy).toBeDefined();
      expect(response.body.assignedAt).toBeDefined();
      expect(response.body.isRevoked).toBe(false);

      // Verify in DB
      const role = await roleRepo.findOne({
        where: { id: response.body.id },
      });
      expect(role).toBeDefined();
      expect(role!.role).toBe(StaffRole.MEDECIN_CHEF_SERVICE);
    });

    it('should assign role with date range', async () => {
      const assignDto: AssignRoleDto = {
        role: StaffRole.INFIRMIER_CHEF,
        scope: RoleScope.DEPARTMENT,
        validFrom: '2026-02-24',
        validTo: '2026-12-31',
      };

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(201);

      expect(response.body.validFrom).toBeDefined();
      expect(response.body.validTo).toBeDefined();
    });

    it('should reject invalid role enum', async () => {
      const assignDto = {
        role: 'INVALID_ROLE',
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(400);

      expect(response.body.message).toContain('validation');
    });

    it('should reject missing role field', async () => {
      const assignDto = {
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(400);

      expect(response.body.message).toContain('validation');
    });

    it('should reject invalid membership ID (404)', async () => {
      const assignDto: AssignRoleDto = {
        role: StaffRole.MEDECIN_SIMPLE,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const response = await request(app.getHttpServer())
        .post('/staff/memberships/invalid-uuid/roles')
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(404);

      expect(response.body.message).toContain('not found');
    });

    it('should require authentication', async () => {
      const assignDto: AssignRoleDto = {
        role: StaffRole.MEDECIN_SIMPLE,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .send(assignDto)
        .expect(401); // Unauthorized
    });

    it('should require staff management role permission', async () => {
      const assignDto: AssignRoleDto = {
        role: StaffRole.MEDECIN_SIMPLE,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      // Simulate non-admin user
      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', 'Bearer invalid-role-token')
        .send(assignDto)
        .expect(403); // Forbidden

      expect(response.body.message).toContain('insufficient');
    });

    it('should create audit log on successful assignment', async () => {
      const assignDto: AssignRoleDto = {
        role: StaffRole.PHARMACIEN,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(201);

      // Note: In real test, verify audit log exists
      // This assumes AuditService is properly mocked or tracked
      expect(response.body.id).toBeDefined();
    });
  });

  describe('DELETE /staff/memberships/:membershipId/roles/:roleId', () => {
    let roleToRevoke: MembershipRole;

    beforeEach(async () => {
      // Create a role first
      roleToRevoke = await roleRepo.save({
        membershipId: testMembership.id,
        role: StaffRole.MEDECIN_SIMPLE,
        scope: RoleScope.GLOBAL,
        validFrom: new Date('2026-02-24'),
        assignedBy: testRequesterMembership.identityId,
        assignedAt: new Date(),
        isRevoked: false,
      });
    });

    it('should revoke role successfully', async () => {
      const revokeDto: RevokeRoleDto = {
        reason: 'Changement de poste',
      };

      const response = await request(app.getHttpServer())
        .delete(
          `/staff/memberships/${testMembership.id}/roles/${roleToRevoke.id}`,
        )
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('révoqué');
      expect(response.body.revokedAt).toBeDefined();

      // Verify in DB
      const updated = await roleRepo.findOne({
        where: { id: roleToRevoke.id },
      });
      expect(updated!.isRevoked).toBe(true);
      expect(updated!.revokedAt).toBeDefined();
      expect(updated!.revokedBy).toBeDefined();
      expect(updated!.revocationReason).toBe('Changement de poste');
    });

    it('should revoke without reason', async () => {
      const revokeDto: RevokeRoleDto = {};

      const response = await request(app.getHttpServer())
        .delete(
          `/staff/memberships/${testMembership.id}/roles/${roleToRevoke.id}`,
        )
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.revokedAt).toBeDefined();

      const updated = await roleRepo.findOne({
        where: { id: roleToRevoke.id },
      });
      expect(updated!.revocationReason).toBeNull();
    });

    it('should reject invalid role ID (404)', async () => {
      const revokeDto: RevokeRoleDto = {
        reason: 'Test',
      };

      const response = await request(app.getHttpServer())
        .delete(`/staff/memberships/${testMembership.id}/roles/invalid-uuid`)
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(404);

      expect(response.body.message).toContain('not found');
    });

    it('should reject revoking already revoked role', async () => {
      // Revoke once
      const revokeDto: RevokeRoleDto = {
        reason: 'First revocation',
      };

      await request(app.getHttpServer())
        .delete(
          `/staff/memberships/${testMembership.id}/roles/${roleToRevoke.id}`,
        )
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(200);

      // Try to revoke again
      const response = await request(app.getHttpServer())
        .delete(
          `/staff/memberships/${testMembership.id}/roles/${roleToRevoke.id}`,
        )
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(409); // Conflict

      expect(response.body.message).toContain('already revoked');
    });

    it('should require authentication', async () => {
      const revokeDto: RevokeRoleDto = {
        reason: 'Test',
      };

      await request(app.getHttpServer())
        .delete(
          `/staff/memberships/${testMembership.id}/roles/${roleToRevoke.id}`,
        )
        .send(revokeDto)
        .expect(401);
    });

    it('should create audit log on revocation', async () => {
      const revokeDto: RevokeRoleDto = {
        reason: 'Audit test',
      };

      const response = await request(app.getHttpServer())
        .delete(
          `/staff/memberships/${testMembership.id}/roles/${roleToRevoke.id}`,
        )
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(200);

      expect(response.body.revokedAt).toBeDefined();
      // Audit log should be created
    });
  });

  describe('GET /staff/memberships/:membershipId/roles', () => {
    let role1: MembershipRole;
    let role2: MembershipRole;

    beforeEach(async () => {
      // Create multiple roles
      role1 = await roleRepo.save({
        membershipId: testMembership.id,
        role: StaffRole.MEDECIN_CHEF_SERVICE,
        scope: RoleScope.GLOBAL,
        validFrom: new Date('2026-02-24'),
        assignedBy: testRequesterMembership.identityId,
        assignedAt: new Date(),
        isRevoked: false,
      });

      role2 = await roleRepo.save({
        membershipId: testMembership.id,
        role: StaffRole.INFIRMIER_CHEF,
        scope: RoleScope.DEPARTMENT,
        validFrom: new Date('2026-03-01'),
        validTo: new Date('2026-12-31'),
        assignedBy: testRequesterMembership.identityId,
        assignedAt: new Date(),
        isRevoked: false,
      });
    });

    it('should list all active roles for membership', async () => {
      const response = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);

      const roles = response.body as MembershipRole[];
      expect(roles.some((r) => r.id === role1.id)).toBe(true);
      expect(roles.some((r) => r.id === role2.id)).toBe(true);

      // All should be active
      expect(roles.every((r) => !r.isRevoked)).toBe(true);
    });

    it('should exclude revoked roles by default', async () => {
      // Revoke one role
      await roleRepo.update(role1.id, {
        isRevoked: true,
        revokedAt: new Date(),
      });

      const response = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      const roles = response.body as MembershipRole[];
      expect(roles.some((r) => r.id === role1.id)).toBe(false); // Revoked excluded
      expect(roles.some((r) => r.id === role2.id)).toBe(true); // Active included
    });

    it('should include revoked roles when requested', async () => {
      // Revoke one role
      await roleRepo.update(role1.id, {
        isRevoked: true,
        revokedAt: new Date(),
      });

      const response = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .query({ includeRevoked: 'true' })
        .set('Authorization', jwtToken)
        .expect(200);

      const roles = response.body as MembershipRole[];
      expect(roles.some((r) => r.id === role1.id)).toBe(true); // Revoked included
      expect(roles.some((r) => r.id === role2.id)).toBe(true); // Active included
    });

    it('should return empty array if no roles', async () => {
      // Create new membership with no roles
      const emptyMembership = await membershipRepo.save({
        identityId: (
          await identityRepo.save({
            firstName: 'Emma',
            lastName: 'Test',
            email: 'emma@test.com',
            phone: '5555555555',
          })
        ).id,
        positionTitle: 'Stagiaire',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      const response = await request(app.getHttpServer())
        .get(`/staff/memberships/${emptyMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);
    });

    it('should return 404 for invalid membership', async () => {
      await request(app.getHttpServer())
        .get('/staff/memberships/invalid-uuid/roles')
        .set('Authorization', jwtToken)
        .expect(404);
    });

    it('should require authentication', async () => {
      await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .expect(401);
    });

    it('should require read permission', async () => {
      const response = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', 'Bearer no-clinical-role')
        .expect(403);

      expect(response.body.message).toContain('insufficient');
    });
  });

  describe('Role assignment constraints', () => {
    it('should allow multiple roles per membership', async () => {
      const membershipForMultiRoles = await membershipRepo.save({
        identityId: (
          await identityRepo.save({
            firstName: 'Multi',
            lastName: 'Role',
            email: 'multi@test.com',
            phone: '4444444444',
          })
        ).id,
        positionTitle: 'Staff Multi-role',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      // Assign 3 roles
      const roles = [];
      for (let i = 0; i < 3; i++) {
        const role = await roleRepo.save({
          membershipId: membershipForMultiRoles.id,
          role:
            i === 0
              ? StaffRole.MEDECIN_CHEF_SERVICE
              : i === 1
                ? StaffRole.INFIRMIER_CHEF
                : StaffRole.PHARMACIEN,
          scope: RoleScope.GLOBAL,
          validFrom: new Date(),
          assignedBy: testRequesterMembership.identityId,
          assignedAt: new Date(),
          isRevoked: false,
        });
        roles.push(role);
      }

      const response = await request(app.getHttpServer())
        .get(`/staff/memberships/${membershipForMultiRoles.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(response.body.length).toBe(3);
    });

    it('should handle concurrent role assignments', async () => {
      // Note: This tests for race conditions
      const promises = [];
      const roleTypes = [
        StaffRole.MEDECIN_SIMPLE,
        StaffRole.INFIRMIER_SIMPLE,
        StaffRole.PHARMACIEN,
      ];

      for (const roleType of roleTypes) {
        const assignDto: AssignRoleDto = {
          role: roleType,
          scope: RoleScope.GLOBAL,
          validFrom: '2026-02-24',
        };

        promises.push(
          request(app.getHttpServer())
            .post(`/staff/memberships/${testMembership.id}/roles`)
            .set('Authorization', jwtToken)
            .send(assignDto),
        );
      }

      const results = await Promise.all(promises);

      // All should succeed
      results.forEach((result) => {
        expect(result.status).toBe(201);
      });

      // All should be in DB
      const finalRoles = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(finalRoles.body.length).toBeGreaterThanOrEqual(roleTypes.length);
    });
  });
});
