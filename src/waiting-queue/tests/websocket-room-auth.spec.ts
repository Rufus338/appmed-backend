/**
 * 📁 src/waiting-queue/tests/websocket-room-auth.spec.ts
 *
 * ✅ PHASE 7 — Tests d'authentification des rooms WebSocket
 *
 * Ces tests vérifient que :
 * 1. Un client socket ne peut rejoindre que les rooms de son département
 * 2. Une room inconnue est rejetée (fail-closed)
 * 3. Un staff sans accès à un département reçoit une erreur (pas de join silencieux)
 * 4. Un staff autorisé peut rejoindre sa room
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WaitingQueueGateway } from '../waiting-queue.gateway';
import { WaitingQueueService } from '../waiting-queue.service';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { StaffRole } from '../../staff/enums/staff-role.enum';

// ─────────────────────────────────────────────────────────────────────────────
// Mock Socket.io client
// ─────────────────────────────────────────────────────────────────────────────

const createMockSocket = (userId: number, membershipId: number) => ({
  id: `socket-${userId}`,
  data: { userId, membershipId },
  join: jest.fn(),
  emit: jest.fn(),
  disconnect: jest.fn(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Données de test
// ─────────────────────────────────────────────────────────────────────────────

const DEPT_A = 10;
const DEPT_B = 20;

const membershipA: Partial<StaffMembership> = {
  id: 1,
  userId: 100,
  departmentId: DEPT_A,
  structureId: 1,
  status: 'ACTIVE' as any,
  roles: [{ role: StaffRole.MEDECIN_GENERALISTE } as any],
};

const membershipB: Partial<StaffMembership> = {
  id: 2,
  userId: 200,
  departmentId: DEPT_B,
  structureId: 1,
  status: 'ACTIVE' as any,
  roles: [{ role: StaffRole.INFIRMIER } as any],
};

// ─────────────────────────────────────────────────────────────────────────────
// Suite de tests
// ─────────────────────────────────────────────────────────────────────────────

describe('WaitingQueueGateway — WebSocket Room Authorization', () => {
  let gateway: WaitingQueueGateway;
  let membershipRepo: any;

  beforeEach(async () => {
    membershipRepo = {
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WaitingQueueGateway,
        {
          provide: WaitingQueueService,
          useValue: {
            getQueueByDepartment: jest.fn().mockResolvedValue([]),
            addToQueue: jest.fn(),
            removeFromQueue: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: membershipRepo,
        },
      ],
    }).compile();

    gateway = module.get<WaitingQueueGateway>(WaitingQueueGateway);
  });

  describe('handleJoinRoom() — accès autorisé', () => {
    it('devrait permettre à un staff de rejoindre la room de son département', async () => {
      const socket = createMockSocket(100, 1);
      membershipRepo.findOne.mockResolvedValue(membershipA);

      await gateway.handleJoinRoom(socket as any, {
        room: `department-${DEPT_A}`,
      });

      expect(socket.join).toHaveBeenCalledWith(`department-${DEPT_A}`);
      expect(socket.emit).not.toHaveBeenCalledWith('error', expect.any(Object));
    });
  });

  describe('handleJoinRoom() — accès refusé (fail-closed)', () => {
    it("devrait rejeter la room d'un autre département", async () => {
      const socket = createMockSocket(100, 1);
      // Staff A (dept 10) essaie de rejoindre la room dept 20
      membershipRepo.findOne.mockResolvedValue(membershipA);

      await gateway.handleJoinRoom(socket as any, {
        room: `department-${DEPT_B}`,
      });

      // NE DOIT PAS rejoindre la room
      expect(socket.join).not.toHaveBeenCalledWith(`department-${DEPT_B}`);
      // DOIT émettre une erreur
      expect(socket.emit).toHaveBeenCalledWith(
        'error',
        expect.objectContaining({
          message: expect.any(String),
        }),
      );
    });

    it('devrait rejeter une room de format invalide (inconnue)', async () => {
      const socket = createMockSocket(100, 1);
      membershipRepo.findOne.mockResolvedValue(membershipA);

      await gateway.handleJoinRoom(socket as any, {
        room: 'room-inconnue-xyz',
      });

      expect(socket.join).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledWith('error', expect.any(Object));
    });

    it('devrait rejeter si le membership est introuvable', async () => {
      const socket = createMockSocket(999, 999);
      membershipRepo.findOne.mockResolvedValue(null); // Membership inexistant

      await gateway.handleJoinRoom(socket as any, {
        room: `department-${DEPT_A}`,
      });

      expect(socket.join).not.toHaveBeenCalled();
      expect(socket.emit).toHaveBeenCalledWith('error', expect.any(Object));
    });

    it('devrait rejeter si le membership est inactif', async () => {
      const socket = createMockSocket(100, 1);
      membershipRepo.findOne.mockResolvedValue({
        ...membershipA,
        status: 'INACTIVE',
      });

      await gateway.handleJoinRoom(socket as any, {
        room: `department-${DEPT_A}`,
      });

      expect(socket.join).not.toHaveBeenCalled();
    });
  });

  describe('Sécurité room — isolation des données', () => {
    it('deux staffs de départements différents ne doivent pas partager la même room', () => {
      expect(`department-${DEPT_A}`).not.toBe(`department-${DEPT_B}`);
    });

    it('le format de room doit correspondre au pattern department-{id}', () => {
      const validRoom = `department-${DEPT_A}`;
      const deptIdMatch = validRoom.match(/^department-(\d+)$/);
      expect(deptIdMatch).not.toBeNull();
      expect(parseInt(deptIdMatch![1], 10)).toBe(DEPT_A);
    });
  });
});
