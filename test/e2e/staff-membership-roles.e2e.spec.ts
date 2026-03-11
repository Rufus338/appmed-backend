/**
 * 🧪 E2E TESTS - Staff Membership with Role Management
 * Purpose: Test complete flow: Edit membership → Add role → Verify audit
 */

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';

import { StaffModule } from '../../src/staff/staff.module';
import { AuditModule } from '../../src/audit/audit.module';
import { StaffMembership } from '../../src/staff/entities/staff-membership.entity';
import { Identity } from '../../src/auth/entities/identity.entity';
import { MembershipRole, StaffRole, RoleScope } from '../../src/staff/entities/membership-role.entity';
import { Audit, AuditAction, AuditResourceType } from '../../src/audit/audit.entity';
import { UpdateMembershipDto } from '../../src/staff/dto/update-membership.dto';
import { AssignRoleDto } from '../../src/staff/dto/assign-role.dto';

describe('Staff Module E2E: Edit Membership + Role Management', () => {
  let app: INestApplication;
  let membershipRepo: Repository<StaffMembership>;
  let identityRepo: Repository<Identity>;
  let roleRepo: Repository<MembershipRole>;
  let auditRepo: Repository<Audit>;

  let testIdentity: Identity;
  let testMembership: StaffMembership;
  let jwtToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [StaffModule, AuditModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    membershipRepo = moduleFixture.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
    identityRepo = moduleFixture.get<Repository<Identity>>(
      getRepositoryToken(Identity),
    );
    roleRepo = moduleFixture.get<Repository<MembershipRole>>(
      getRepositoryToken(MembershipRole),
    );
    auditRepo = moduleFixture.get<Repository<Audit>>(
      getRepositoryToken(Audit),
    );

    // Setup test users
    testIdentity = await identityRepo.save({
      firstName: 'Jean',
      lastName: 'Martin',
      email: 'jean.martin@hospital.fr',
      phone: '0123456789',
    });

    testMembership = await membershipRepo.save({
      identityId: testIdentity.id,
      positionTitle: 'Médecin généraliste',
      matricule: 'MAT-001',
      status: 'ACTIVE',
      startDate: new Date('2026-01-01'),
    });

    // Mock JWT token
    jwtToken = 'Bearer mock-e2e-jwt-token';
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(async () => {
    // Clean up audit logs after each test
    // await auditRepo.delete({});
  });

  describe('Scenario 1: Edit Membership Metadata + Add Role (Happy Path)', () => {
    it('should update membership and add role in sequence', async () => {
      // STEP 1: Update membership metadata
      const updateDto: UpdateMembershipDto = {
        positionTitle: 'Chef de Service Cardiologie',
        status: 'ACTIVE',
        departmentId: 'dept-uuid-123', // Assume this exists
      };

      const updateResponse = await request(app.getHttpServer())
        .patch(`/staff/memberships/${testMembership.id}`)
        .set('Authorization', jwtToken)
        .send(updateDto)
        .expect(200);

      expect(updateResponse.body.positionTitle).toBe(
        'Chef de Service Cardiologie',
      );

      // STEP 2: Get current membership state
      const getResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(getResponse.body.positionTitle).toBe('Chef de Service Cardiologie');

      // STEP 3: Assign new role
      const assignDto: AssignRoleDto = {
        role: StaffRole.MEDECIN_CHEF_SERVICE,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const roleResponse = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(201);

      expect(roleResponse.body.role).toBe(StaffRole.MEDECIN_CHEF_SERVICE);

      // STEP 4: Verify role appears in list
      const rolesResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      const assignedRole = rolesResponse.body.find(
        (r: MembershipRole) => r.id === roleResponse.body.id,
      );
      expect(assignedRole).toBeDefined();
      expect(assignedRole.role).toBe(StaffRole.MEDECIN_CHEF_SERVICE);

      // STEP 5: Verify audit logs created
      const auditLogs = await auditRepo.find({
        where: {
          resourceId: testMembership.id,
        },
        order: { createdAt: 'DESC' },
        take: 5,
      });

      // Should have at least UPDATE (metadata) + CREATE (role)
      expect(auditLogs.length).toBeGreaterThanOrEqual(2);

      const updateLog = auditLogs.find(l => l.action === AuditAction.UPDATE);
      expect(updateLog).toBeDefined();
      expect(updateLog?.newValues.positionTitle).toContain('Chef de Service');

      const createLog = auditLogs.find(l => l.action === AuditAction.CREATE);
      expect(createLog).toBeDefined();
      expect(createLog?.newValues.role).toBe(StaffRole.MEDECIN_CHEF_SERVICE);
    });
  });

  describe('Scenario 2: Multiple Roles + Revocation', () => {
    it('should handle complex workflow: add 2 roles, revoke 1", async () => {
      const membershipForScenario = await membershipRepo.save({
        identityId: (await identityRepo.save({
          firstName: 'Claude',
          lastName: 'Dupont',
          email: 'claude@hospital.fr',
          phone: '0987654321',
        })).id,
        positionTitle: 'Médecin',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      // STEP 1: Add first role
      const role1Dto: AssignRoleDto = {
        role: StaffRole.MEDECIN_CHEF_SERVICE,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const role1Response = await request(app.getHttpServer())
        .post(`/staff/memberships/${membershipForScenario.id}/roles`)
        .set('Authorization', jwtToken)
        .send(role1Dto)
        .expect(201);

      // STEP 2: Add second role
      const role2Dto: AssignRoleDto = {
        role: StaffRole.INFIRMIER_SUPERVISEUR,
        scope: RoleScope.DEPARTMENT,
        validFrom: '2026-03-01',
        validTo: '2026-12-31',
      };

      const role2Response = await request(app.getHttpServer())
        .post(`/staff/memberships/${membershipForScenario.id}/roles`)
        .set('Authorization', jwtToken)
        .send(role2Dto)
        .expect(201);

      // STEP 3: Verify both roles present
      const listResponse1 = await request(app.getHttpServer())
        .get(`/staff/memberships/${membershipForScenario.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(listResponse1.body.length).toBe(2);

      // STEP 4: Revoke first role with reason
      const revokeDto = {
        reason: 'Changement de poste - Nouveau directeur nommé',
      };

      const revokeResponse = await request(app.getHttpServer())
        .delete(`/staff/memberships/${membershipForScenario.id}/roles/${role1Response.body.id}`)
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(200);

      expect(revokeResponse.body.success).toBe(true);
      expect(revokeResponse.body.revokedAt).toBeDefined();

      // STEP 5: Verify only active role remains (without includeRevoked)
      const listResponse2 = await request(app.getHttpServer())
        .get(`/staff/memberships/${membershipForScenario.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(listResponse2.body.length).toBe(1);
      expect(listResponse2.body[0].id).toBe(role2Response.body.id);

      // STEP 6: Verify revoked role appears when includeRevoked=true
      const listResponse3 = await request(app.getHttpServer())
        .get(`/staff/memberships/${membershipForScenario.id}/roles`)
        .query({ includeRevoked: 'true' })
        .set('Authorization', jwtToken)
        .expect(200);

      expect(listResponse3.body.length).toBe(2);
      const revokedInList = listResponse3.body.find(
        (r: MembershipRole) => r.id === role1Response.body.id,
      );
      expect(revokedInList.isRevoked).toBe(true);

      // STEP 7: Verify complete audit trail
      const auditLogs = await auditRepo.find({
        where: {
          resourceId: membershipForScenario.id,
        },
        order: { createdAt: 'DESC' },
      });

      // Should have: CREATE (role1), CREATE (role2), UPDATE (revoke role1)
      const createLogs = auditLogs.filter(l => l.action === AuditAction.CREATE);
      const updateLogs = auditLogs.filter(l => l.action === AuditAction.UPDATE);

      expect(createLogs.length).toBeGreaterThanOrEqual(2);
      expect(updateLogs.length).toBeGreaterThanOrEqual(1);

      // Verify revoke audit contains reason
      const revokeAudit = updateLogs.find(
        l => l.newValues.isRevoked === true,
      );
      expect(revokeAudit).toBeDefined();
      expect(revokeAudit?.newValues.revocationReason).toContain(
        'Changement de poste',
      );
    });
  });

  describe('Scenario 3: Permission & Audit Trail Verification', () => {
    it('should track who performed actions and when', async () => {
      const membershipForAudit = await membershipRepo.save({
        identityId: (await identityRepo.save({
          firstName: 'Audit',
          lastName: 'Test',
          email: 'audit@test.fr',
          phone: '1111111111',
        })).id,
        positionTitle: 'Test',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      const assignDto: AssignRoleDto = {
        role: StaffRole.PHARMACIEN,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const beforeAssign = new Date();

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${membershipForAudit.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(201);

      const afterAssign = new Date();

      // Get audit log
      const auditLog = await auditRepo.findOne({
        where: {
          resourceId: membershipForAudit.id,
          action: AuditAction.CREATE,
        },
      });

      expect(auditLog).toBeDefined();

      // Verify audit details
      expect(auditLog!.resourceType).toBe(AuditResourceType.STAFF);
      expect(auditLog!.action).toBe(AuditAction.CREATE);
      expect(auditLog!.createdAt).toBeGreaterThanOrEqual(beforeAssign);
      expect(auditLog!.createdAt).toBeLessThanOrEqual(afterAssign);
      expect(auditLog!.newValues.role).toBe(StaffRole.PHARMACIEN);
      expect(auditLog!.newValues.assignedBy).toBeDefined();
    });
  });

  describe('Scenario 4: Error Handling & Edge Cases', () => {
    it('should handle invalid data gracefully', async () => {
      // Try to add role with invalid date format
      const invalidDto = {
        role: StaffRole.MEDECIN_SIMPLE,
        validFrom: 'not-a-date',
      };

      const response = await request(app.getHttpServer())
        .post(`/staff/memberships/${testMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(invalidDto)
        .expect(400);

      expect(response.body.message).toContain('validation');
      expect(response.body.message).toContain('date');
    });

    it('should prevent unauthorized modifications', async () => {
      const updateDto: UpdateMembershipDto = {
        positionTitle: 'Unauthorized Change',
      };

      // Without auth token
      const response = await request(app.getHttpServer())
        .patch(`/staff/memberships/${testMembership.id}`)
        .send(updateDto)
        .expect(401);

      expect(response.body.message).toContain('Unauthorized');

      // Verify no change was made
      const getResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${testMembership.id}`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(getResponse.body.positionTitle).not.toBe('Unauthorized Change');
    });

    it('should handle revoke on non-existent role gracefully', async () => {
      const revokeDto = {
        reason: 'Attempt to revoke non-existent',
      };

      const response = await request(app.getHttpServer())
        .delete(`/staff/memberships/${testMembership.id}/roles/non-existent-uuid`)
        .set('Authorization', jwtToken)
        .send(revokeDto)
        .expect(404);

      expect(response.body.message).toContain('not found');
    });
  });

  describe('Scenario 5: Data Consistency', () => {
    it('should maintain referential integrity across operations', async () => {
      const consistencyMembership = await membershipRepo.save({
        identityId: (await identityRepo.save({
          firstName: 'Consistency',
          lastName: 'Check',
          email: 'consistency@test.fr',
          phone: '2222222222',
        })).id,
        positionTitle: 'Test',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      // Add role
      const assignDto: AssignRoleDto = {
        role: StaffRole.LABORANTIN,
        scope: RoleScope.GLOBAL,
        validFrom: '2026-02-24',
      };

      const roleResponse = await request(app.getHttpServer())
        .post(`/staff/memberships/${consistencyMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .send(assignDto)
        .expect(201);

      // Verify role in DB
      const roleInDb = await roleRepo.findOne({
        where: { id: roleResponse.body.id },
      });

      expect(roleInDb?.membershipId).toBe(consistencyMembership.id);
      expect(roleInDb?.assignedBy).toBeDefined();
      expect(roleInDb?.assignedAt).toBeDefined();

      // Verify role in GET list
      const listResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${consistencyMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      const roleInList = listResponse.body.find(
        (r: MembershipRole) => r.id === roleResponse.body.id,
      );
      expect(roleInList).toBeDefined();
      expect(roleInList.membershipId).toBe(consistencyMembership.id);
    });
  });

  describe('Scenario 6: Performance & Scaling', () => {
    it('should handle multiple concurrent role operations', async () => {
      const perfMembership = await membershipRepo.save({
        identityId: (await identityRepo.save({
          firstName: 'Performance',
          lastName: 'Test',
          email: 'perf@test.fr',
          phone: '3333333333',
        })).id,
        positionTitle: 'Perf Test',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      const roles = [
        StaffRole.MEDECIN_SIMPLE,
        StaffRole.INFIRMIER_SIMPLE,
        StaffRole.PHARMACIEN,
        StaffRole.LABORANTIN,
        StaffRole.SECRETAIRE,
      ];

      // Add 5 roles concurrently
      const requests = roles.map(role =>
        request(app.getHttpServer())
          .post(`/staff/memberships/${perfMembership.id}/roles`)
          .set('Authorization', jwtToken)
          .send({
            role,
            scope: RoleScope.GLOBAL,
            validFrom: '2026-02-24',
          }),
      );

      const responses = await Promise.all(requests);

      // All should succeed
      responses.forEach(response => {
        expect(response.status).toBe(201);
        expect(response.body.id).toBeDefined();
      });

      // Verify all in list
      const listResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${perfMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);

      expect(listResponse.body.length).toBe(5);
    });

    it('should efficiently list roles with many records', async () => {
      const largeMembership = await membershipRepo.save({
        identityId: (await identityRepo.save({
          firstName: 'Large',
          lastName: 'List',
          email: 'large@test.fr',
          phone: '4444444444',
        })).id,
        positionTitle: 'Large Role Test',
        status: 'ACTIVE',
        startDate: new Date(),
      });

      // Create 50 roles (10-40 active, rest revoked)
      const roleIds: string[] = [];
      for (let i = 0; i < 50; i++) {
        const role = await roleRepo.save({
          membershipId: largeMembership.id,
          role: i % 5 === 0
            ? StaffRole.MEDECIN_SIMPLE
            : i % 5 === 1
            ? StaffRole.INFIRMIER_SIMPLE
            : i % 5 === 2
            ? StaffRole.PHARMACIEN
            : i % 5 === 3
            ? StaffRole.LABORANTIN
            : StaffRole.SECRETAIRE,
          scope: RoleScope.GLOBAL,
          validFrom: new Date(2026 - Math.floor(i / 10), i % 12, 1),
          assignedBy: (await identityRepo.findOne({ where: { id: testIdentity.id } }))!.id,
          assignedAt: new Date(),
          isRevoked: i > 40, // Revoke the last 10
          revokedAt: i > 40 ? new Date() : undefined,
        });
        roleIds.push(role.id);
      }

      // Get active roles
      const startTime = Date.now();
      const activeResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${largeMembership.id}/roles`)
        .set('Authorization', jwtToken)
        .expect(200);
      const activeDuration = Date.now() - startTime;

      expect(activeResponse.body.length).toBe(40); // 50 - 10 revoked
      expect(activeDuration).toBeLessThan(500); // Should be fast

      // Get all roles
      const allStartTime = Date.now();
      const allResponse = await request(app.getHttpServer())
        .get(`/staff/memberships/${largeMembership.id}/roles`)
        .query({ includeRevoked: 'true' })
        .set('Authorization', jwtToken)
        .expect(200);
      const allDuration = Date.now() - allStartTime;

      expect(allResponse.body.length).toBe(50);
      expect(allDuration).toBeLessThan(500);
    });
  });
});
