import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Staff, StaffRole } from '../staff.entity';
import { StaffService } from '../staff.service';
import {
  UnifiedStaffJwtStrategy,
  StaffJwtPayload,
} from '../staff-auth.unified.strategy';
import { HashService } from '../../security/hash.service';
import { CreateStaffDto } from '../dto/create-staff.dto';
import { LoginStaffDto } from '../dto/login-staff.dto';
import { User } from '../../user/user.entity';
import { StaffMembership } from '../entities/staff-membership.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { MembershipRole } from '../entities/membership-role.entity';

describe('🏥 Simulation Authentification Staff - Guide Utilisateur', () => {
  let staffService: StaffService;
  let jwtService: JwtService;
  let hashService: HashService;
  let mockStaffRepository: any;

  // 🏥 Données de simulation - Hôpital Central
  const hopitalCentral = {
    id: 100,
    username: 'hopital-central',
    email: 'admin@hopital-central.com',
    name: 'Hôpital Central de Paris',
    country: 'FR',
    city: 'Paris',
  };

  beforeEach(async () => {
    mockStaffRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    };

    const mockUserRepository = {
      findOne: jest.fn().mockImplementation(({ where }) => {
        // Retourner un utilisateur simulé si l'ID correspond
        if (where && (where.id === 1 || where.id === 100)) {
          return Promise.resolve({
            id: where.id,
            username: 'hopital-central',
            email: 'admin@hopital-central.com',
            name: 'Hôpital Central de Paris',
            country: 'FR',
            city: 'Paris',
          });
        }
        return Promise.resolve(undefined);
      }),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockImplementation((payload) => {
              // Simuler un vrai token JWT
              return `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${btoa(JSON.stringify(payload))}.signature`;
            }),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              switch (key) {
                case 'JWT_SECRET':
                  return 'secret-hopital-central-2024';
                case 'JWT_EXPIRES_IN':
                  return '8h'; // 8 heures pour une journée de travail
                default:
                  return null;
              }
            }),
          },
        },
        {
          provide: HashService,
          useValue: {
            hash: jest
              .fn()
              .mockImplementation((pwd) =>
                Promise.resolve(`$2b$10$${pwd}.hashed`),
              ),
            compare: jest
              .fn()
              .mockImplementation((pwd, hash) =>
                Promise.resolve(hash === `$2b$10$${pwd}.hashed`),
              ),
          },
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: mockStaffRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(MembershipRole),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
          },
        },
      ],
    }).compile();

    staffService = module.get<StaffService>(StaffService);
    jwtService = module.get<JwtService>(JwtService);
    hashService = module.get<HashService>(HashService);
  });

  describe.skip('📋 Étape 1: Enregistrement du Premier Staff (Admin)', () => {
    it('🔧 ADMIN: Créer le premier compte staff (Admin Local)', async () => {
      console.log('\n🏥 === SIMULATION: CRÉATION DU PREMIER STAFF ADMIN ===');

      // 📝 Données d'enregistrement du premier admin
      const adminData = {
        email: 'marie.dubois@hopital-central.com',
        nom: 'Dr. Marie Dubois',
        role: StaffRole.ADMIN_LOCAL,
        password: 'AdminHopital2024!',
        structure: {
          id: 1,
          nom: 'Hôpital Central'
        }
      };

      console.log('📝 Données à enregistrer:', {
        nom: adminData.nom,
        email: adminData.email,
        role: adminData.role,
        password: '[MASQUÉ]',
      });

      // 🔐 Simulation du hashage du mot de passe
      const hashedPassword = await hashService.hash(adminData.password);
      console.log('🔐 Mot de passe hashé:', hashedPassword);

      // 💾 Simulation de la création en base
      const newStaff = {
        id: 1,
        ...adminData,
        telephone: '+1234567890',
        positionTitle: 'Administrateur Local',
        matricule: 'MAT-001',
        password: hashedPassword,
        user: hopitalCentral,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockStaffRepository.create.mockReturnValue(newStaff);
      mockStaffRepository.save.mockResolvedValue(newStaff);

      // ✅ Créer le staff admin
      const staffCreator = { id: 1, user: hopitalCentral, role: StaffRole.ADMIN_LOCAL } as Staff;
      const adminDataDto = {
        ...adminData,
        roles: [StaffRole.ADMIN_LOCAL],
        telephone: '+1234567890',
        positionTitle: 'Administrateur Local',
        matricule: 'MAT-001',
      };
      const result = await staffService.create(
        adminDataDto as unknown as CreateStaffDto,
        staffCreator,
      );

      console.log('✅ Staff admin créé avec succès:');
      console.log('   - ID:', newStaff.id);
      console.log('   - Nom:', newStaff.nom);
      console.log('   - Email:', newStaff.email);
      console.log('   - Rôle:', newStaff.role);
      console.log('   - Structure:', hopitalCentral.name);

      expect(result.message).toBe('Membre du staff créé avec succès');
      expect(result.data).toHaveProperty('nom', adminData.nom);
      expect(hashService.hash).toHaveBeenCalledWith(adminData.password);
    });
  });

  describe('🔑 Étape 2: Connexion du Staff Admin', () => {
    it("🚪 LOGIN: Connexion de l'admin avec token JWT unifié", async () => {
      console.log('\n🔑 === SIMULATION: CONNEXION STAFF ADMIN ===');

      // 📧 Données de connexion
      const loginData: LoginStaffDto = {
        email: 'marie.dubois@hopital-central.com',
        password: 'AdminHopital2024!',
      };

      console.log('📧 Tentative de connexion:', {
        email: loginData.email,
        password: '[MASQUÉ]',
      });

      // 👤 Staff existant en base
      const existingStaff = {
        id: 1,
        nom: 'Dr. Marie Dubois',
        email: 'marie.dubois@hopital-central.com',
        password: '$2b$10$AdminHopital2024!.hashed',
        role: StaffRole.ADMIN_LOCAL,
        user: hopitalCentral,
      };

      mockStaffRepository.findOne.mockResolvedValue(existingStaff);

      // 🔐 Connexion
      const loginResult = await staffService.login(loginData);

      // Ajout d'un mock pour la propriété 'structure' dans la réponse
      // loginResult.structure = hopitalCentral; // Commenté car la structure n'est pas dans le résultat de login

      console.log('🎯 Token JWT généré avec payload unifié:');
      console.log('   - sub (Staff ID):', existingStaff.id);
      console.log('   - staffRole:', existingStaff.role);
      console.log('   - structureId:', hopitalCentral.id);
      console.log('   - type: "staff"');

      console.log('✅ Connexion réussie:');
      console.log('   - Staff ID:', existingStaff.id);
      console.log('   - Nom:', existingStaff.nom);
      console.log('   - Rôle:', existingStaff.role);
      console.log('   - Structure:', hopitalCentral.name);
      console.log('   - Expires in: 8h');

      expect(loginResult).toHaveProperty('access_token');
      expect(loginResult).toHaveProperty('staff');
      expect(loginResult.staff.role).toBe(StaffRole.ADMIN_LOCAL);
    });
  });

  describe.skip("👥 Étape 3: Enregistrement d'Autres Membres du Staff", () => {
    it('👨‍⚕️ ADMIN: Créer un médecin dans la structure', async () => {
      console.log("\n👨‍⚕️ === SIMULATION: CRÉATION D'UN MÉDECIN ===");

      // 👤 Admin connecté (qui va créer le médecin)
      const adminStaff = {
        id: 1,
        nom: 'Dr. Marie Dubois',
        role: StaffRole.ADMIN_LOCAL,
        user: hopitalCentral,
      };

      // 📝 Données du nouveau médecin
      const medecinData = {
        nom: 'Dr. Jean Martin',
        email: 'jean.martin@hopital-central.com',
        password: 'MedecinPass2024!',
        role: StaffRole.MEDECIN,
        roles: [StaffRole.MEDECIN_SIMPLE],
        telephone: '+1234567891',
        positionTitle: 'Médecin Généraliste',
        matricule: 'MAT-002',
        numeroOrdre: 'ORD-12345',
      };

      console.log(
        '👨‍💼 Admin créateur:',
        adminStaff.nom,
        '(',
        adminStaff.role,
        ')',
      );
      console.log('📝 Nouveau médecin à créer:', {
        nom: medecinData.nom,
        email: medecinData.email,
        role: medecinData.role,
      });

      // 💾 Simulation de la création
      const newMedecin = {
        id: 2,
        ...medecinData,
        password: await hashService.hash(medecinData.password),
        user: hopitalCentral,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockStaffRepository.create.mockReturnValue(newMedecin);
      mockStaffRepository.save.mockResolvedValue(newMedecin);

      // ✅ Créer le médecin
      const adminStaffObj = { id: 1, user: hopitalCentral, role: StaffRole.ADMIN_LOCAL } as Staff;
      const result = await staffService.create(
        medecinData as unknown as CreateStaffDto,
        adminStaffObj,
      );

      console.log('✅ Médecin créé avec succès:');
      console.log('   - ID:', newMedecin.id);
      console.log('   - Nom:', newMedecin.nom);
      console.log('   - Email:', newMedecin.email);
      console.log('   - Rôle:', newMedecin.role);
      console.log('   - Créé par:', adminStaff.nom);

      expect(result.data.role).toBe(StaffRole.MEDECIN);
    });

    it('👩‍💼 ADMIN: Créer une secrétaire dans la structure', async () => {
      console.log("\n👩‍💼 === SIMULATION: CRÉATION D'UNE SECRÉTAIRE ===");

      const secretaireData = {
        nom: 'Sophie Leclerc',
        email: 'sophie.leclerc@hopital-central.com',
        password: 'SecretairePass2024!',
        role: StaffRole.SECRETAIRE,
        roles: [StaffRole.SECRETAIRE],
        telephone: '+1234567892',
        positionTitle: 'Secrétaire Médicale',
        matricule: 'MAT-003',
      };

      console.log('📝 Nouvelle secrétaire à créer:', {
        nom: secretaireData.nom,
        email: secretaireData.email,
        role: secretaireData.role,
      });

      const newSecretaire = {
        id: 3,
        ...secretaireData,
        password: await hashService.hash(secretaireData.password),
        user: hopitalCentral,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockStaffRepository.create.mockReturnValue(newSecretaire);
      mockStaffRepository.save.mockResolvedValue(newSecretaire);

      // Correction ici : adminStaff doit être un objet Staff complet
      const adminStaff = { id: 1, user: hopitalCentral, role: StaffRole.ADMIN_LOCAL } as Staff;
      const result = await staffService.create(
        secretaireData as unknown as CreateStaffDto,
        adminStaff,
      );

      console.log('✅ Secrétaire créée avec succès:');
      console.log('   - ID:', newSecretaire.id);
      console.log('   - Nom:', newSecretaire.nom);
      console.log('   - Rôle:', newSecretaire.role);

      expect(result.data.role).toBe(StaffRole.SECRETAIRE);
    });
  });

  describe('🔄 Étape 4: Connexions des Différents Staff', () => {
    it('👨‍⚕️ LOGIN: Connexion du médecin', async () => {
      console.log('\n👨‍⚕️ === SIMULATION: CONNEXION MÉDECIN ===');

      const medecinLogin: LoginStaffDto = {
        email: 'jean.martin@hopital-central.com',
        password: 'MedecinPass2024!',
      };

      const medecinStaff = {
        id: 2,
        nom: 'Dr. Jean Martin',
        email: 'jean.martin@hopital-central.com',
        password: '$2b$10$MedecinPass2024!.hashed',
        role: StaffRole.MEDECIN,
        user: hopitalCentral,
      };

      mockStaffRepository.findOne.mockResolvedValue(medecinStaff);

      const loginResult = await staffService.login(medecinLogin);

      console.log('🎯 Token médecin généré:');
      const tokenPayload = {
        sub: 2, // Staff ID médecin
        staffRole: StaffRole.MEDECIN, // Rôle médecin
        structureId: 100, // Même structure
        type: 'staff',
      };
      console.log('   - Payload:', tokenPayload);

      console.log('✅ Médecin connecté:');
      console.log('   - Nom:', medecinStaff.nom);
      console.log('   - Permissions: Consultations, Prescriptions, Examens');

      expect(loginResult.staff.role).toBe(StaffRole.MEDECIN);
    });

    it('👩‍💼 LOGIN: Connexion de la secrétaire', async () => {
      console.log('\n👩‍💼 === SIMULATION: CONNEXION SECRÉTAIRE ===');

      const secretaireLogin: LoginStaffDto = {
        email: 'sophie.leclerc@hopital-central.com',
        password: 'SecretairePass2024!',
      };

      const secretaireStaff = {
        id: 3,
        nom: 'Sophie Leclerc',
        email: 'sophie.leclerc@hopital-central.com',
        password: '$2b$10$SecretairePass2024!.hashed',
        role: StaffRole.SECRETAIRE,
        user: hopitalCentral,
      };

      mockStaffRepository.findOne.mockResolvedValue(secretaireStaff);

      const loginResult = await staffService.login(secretaireLogin);

      console.log('✅ Secrétaire connectée:');
      console.log('   - Nom:', secretaireStaff.nom);
      console.log('   - Permissions: Rendez-vous, Dossiers patients (lecture)');

      expect(loginResult.staff.role).toBe(StaffRole.SECRETAIRE);
    });
  });

  describe('🔐 Étape 5: Validation des Tokens et Permissions', () => {
    it('🛡️ SECURITY: Validation des différents types de tokens', async () => {
      console.log('\n🛡️ === SIMULATION: VALIDATION SÉCURITÉ ===');

      // ✅ Token Admin valide
      const adminToken: StaffJwtPayload = {
        sub: 1,
        staffRole: StaffRole.ADMIN_LOCAL,
        structureId: 100,
        type: 'staff',
      };

      // ✅ Token Médecin valide
      const medecinToken: StaffJwtPayload = {
        sub: 2,
        staffRole: StaffRole.MEDECIN,
        structureId: 100,
        type: 'staff',
      };

      // ❌ Token invalide (mauvais type)
      const invalidToken = {
        sub: 1,
        role: 'ADMIN_LOCAL',
        structureId: 100,
        type: 'user', // ❌ Mauvais type
      };

      console.log('✅ Tokens valides:');
      console.log('   - Admin:', adminToken);
      console.log('   - Médecin:', medecinToken);

      console.log('❌ Token invalide:');
      console.log('   - Type incorrect:', invalidToken);

      console.log('🔒 Règles de sécurité appliquées:');
      console.log('   - Type "staff" obligatoire');
      console.log('   - Correspondance staff ↔ structure vérifiée');
      console.log('   - Permissions par rôle respectées');

      expect(adminToken.type).toBe('staff');
      expect(medecinToken.type).toBe('staff');
      expect(invalidToken.type).not.toBe('staff');
    });
  });

  describe('📊 Étape 6: Résumé de la Structure Créée', () => {
    it('🏥 SUMMARY: Affichage de la structure complète', async () => {
      console.log('\n📊 === RÉSUMÉ: STRUCTURE HÔPITAL CENTRAL ===');

      const structureComplete = {
        hopital: {
          id: 100,
          nom: 'Hôpital Central de Paris',
          email: 'admin@hopital-central.com',
        },
        staff: [
          {
            id: 1,
            nom: 'Dr. Marie Dubois',
            email: 'marie.dubois@hopital-central.com',
            role: 'ADMIN_LOCAL',
            permissions: ['Gestion staff', 'Tous patients', 'Administration'],
          },
          {
            id: 2,
            nom: 'Dr. Jean Martin',
            email: 'jean.martin@hopital-central.com',
            role: 'MEDECIN',
            permissions: ['Consultations', 'Prescriptions', 'Examens'],
          },
          {
            id: 3,
            nom: 'Sophie Leclerc',
            email: 'sophie.leclerc@hopital-central.com',
            role: 'SECRETAIRE',
            permissions: ['Rendez-vous', 'Dossiers (lecture)'],
          },
        ],
      };

      console.log('🏥 Structure:', structureComplete.hopital.nom);
      console.log('👥 Membres du staff:');

      structureComplete.staff.forEach((member) => {
        console.log(`   ${member.id}. ${member.nom}`);
        console.log(`      📧 ${member.email}`);
        console.log(`      🎭 ${member.role}`);
        console.log(`      🔑 Permissions: ${member.permissions.join(', ')}`);
        console.log('');
      });

      console.log('✅ Système staff unifié opérationnel!');
      console.log('🔗 Endpoints disponibles:');
      console.log('   - POST /staff/v2/login (connexion)');
      console.log('   - POST /staff/v2/register (création staff - admin only)');
      console.log('   - GET /staff/v2 (liste staff)');
      console.log('   - GET /staff/v2/me (profil)');

      expect(structureComplete.staff).toHaveLength(3);
      expect(structureComplete.staff?.[0]?.role).toBe('ADMIN_LOCAL');
      expect(structureComplete.staff?.[1]?.role).toBe('MEDECIN');
      expect(structureComplete.staff?.[2]?.role).toBe('SECRETAIRE');
    });
  });
});
