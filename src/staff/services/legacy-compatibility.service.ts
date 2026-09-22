/**
 * 📋 src/staff/services/legacy-compatibility.service.ts
 *
 * Service centralisé pour la conversion Membership → Legacy.
 *
 * ✅ OBJECTIF :
 * - Éliminer la duplication du code de conversion dans les controllers
 * - Fournir une source unique de vérité pour les mappings
 * - Faciliter la migration future vers un système 100% Membership-based
 *
 * 📝 HISTORIQUE :
 * - Le système a migré de Staff → Membership + Identity
 * - Plusieurs controllers continuent à utiliser legacyStaffId et userId
 * - Ce service encapsule les conversions de compatibilité
 *
 * 🏗️ STRUCTURE :
 * - getUserIdFromStructureId : UUID structureId → number userId
 * - getLegacyStaffIdFromMembership : UUID membershipId → number legacyStaffId
 * - convertMembershipToLegacyStaff : StaffMembership → objet Staff compatible
 * - resolveUserStructure : résoudre user/structure d'une membership
 *
 * ⚠️ DÉPRÉCATION :
 * À mesure que les services sont refactorisés pour utiliser membershipId directement,
 * ce service sera progressivement désactivé.
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../user/user.entity';
import { Staff } from '../staff.entity';
import { StaffMembership, MembershipStatus } from '../entities/staff-membership.entity';
import { StaffIdentityMapping } from '../entities/staff-identity-mapping.entity';
import { StaffRole } from '../entities/membership-role.entity';

@Injectable()
export class LegacyCompatibilityService {
  private readonly logger = new Logger(LegacyCompatibilityService.name);

  /**
   * ✅ Mémoïsation du mapping `publicId (UUID) → userId (number)`, immuable pour
   * un User donné. Évite un SELECT `User.findOne({ publicId })` à CHAQUE requête
   * authentifiée (appelé en tête de nombreux controllers).
   * TTL court + cap de taille : jamais de résultat négatif mis en cache.
   */
  private readonly structureIdCache = new Map<
    string,
    { id: number; expiresAt: number }
  >();
  private static readonly STRUCTURE_ID_TTL_MS = 5 * 60 * 1000;
  private static readonly STRUCTURE_ID_CACHE_MAX = 2000;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Staff)
    private readonly staffRepository: Repository<Staff>,

    @InjectRepository(StaffIdentityMapping)
    private readonly mappingRepository: Repository<StaffIdentityMapping>,

    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
  ) {}

  /**
   * 🔄 Convertir UUID structureId (publicId de User) → number userId (id).
   *
   * @param structureId - UUID public de la structure (User.publicId)
   * @returns number - ID numérique interne du User
   *
   * @throws NotFoundException si la structure n'existe pas
   *
   * 💡 USAGE :
   * const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
   */
  async getUserIdFromStructureId(structureId: string): Promise<number> {
    if (!structureId) {
      throw new BadRequestException('structureId is required');
    }

    const cached = this.structureIdCache.get(structureId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.id;
    }

    try {
      const user = await this.userRepository.findOne({
        where: { publicId: structureId },
        select: ['id'],
      });

      if (!user) {
        this.logger.warn(
          `[getLegacyCompatibility] User not found for structureId: ${structureId}`,
        );
        throw new NotFoundException(
          `Structure not found: ${structureId}`,
        );
      }

      if (this.structureIdCache.size >= LegacyCompatibilityService.STRUCTURE_ID_CACHE_MAX) {
        this.structureIdCache.clear();
      }
      this.structureIdCache.set(structureId, {
        id: user.id,
        expiresAt: Date.now() + LegacyCompatibilityService.STRUCTURE_ID_TTL_MS,
      });

      return user.id;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }

      this.logger.error(
        `[getUserIdFromStructureId] Error resolving structureId ${structureId}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Failed to resolve structure ID',
      );
    }
  }

  /**
   * 🔄 Convertir UUID membershipId → number legacyStaffId.
   *
   * Utilise la table StaffIdentityMapping pour récupérer le mapping.
   *
   * @param membershipId - UUID du membership (StaffMembership.id)
   * @returns number - ID numérique legacy du Staff
   *
  * ⚠️ Migration-safe: si le mapping n'existe pas, retourne un ID synthétique stable
  * au lieu de lever NotFoundException.
   *
   * 💡 USAGE :
   * const legacyStaffId = await this.legacyService.getLegacyStaffIdFromMembership(membership.id);
   */
  async getLegacyStaffIdFromMembership(membershipId: string): Promise<number> {
    if (!membershipId) {
      throw new BadRequestException('membershipId is required');
    }

    try {
      const mapping = await this.mappingRepository.findOne({
        where: {
          membershipId,
          fullyMigrated: true, // Seulement les mappings complètement migrés
        },
      });

      if (!mapping) {
        this.logger.warn(
          `[getLegacyStaffIdFromMembership] Mapping not found for membershipId: ${membershipId}`,
        );

        const syntheticId = this.createSyntheticLegacyStaffId(membershipId);
        this.logger.warn(
          `[getLegacyStaffIdFromMembership] Using synthetic legacyStaffId=${syntheticId} for membership=${membershipId}`,
        );
        return syntheticId;
      }

      return mapping.legacyStaffId;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }

      this.logger.error(
        `[getLegacyStaffIdFromMembership] Error resolving membershipId ${membershipId}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Failed to resolve legacy staff ID',
      );
    }
  }

  /**
   * 🔄 Convertir StaffMembership → objet Staff compatible (pour services legacy).
   *
   * Crée un objet "Staff-like" contenant les données essentielles d'un membership
   * pour la compatibilité avec les services qui attendent encore un Staff.
   *
   * @param membership - StaffMembership à convertir
   * @returns Objet Staff-compatible pour passage aux services legacy
   *
   * ⚠️ IMPORTANT : Cet objet n'est pas persévéré en base de données.
   * C'est un adaptateurpour la compatibilité temporaire.
   *
   * 💡 USAGE :
   * const staff = await this.legacyService.convertMembershipToLegacyStaff(membership);
   * return await this.patientService.create(dto, staff);
   */
  async convertMembershipToLegacyStaff(membership: StaffMembership): Promise<any> {
    if (!membership) {
      throw new BadRequestException('membership is required');
    }

    try {
      // Récupérer l'ID utilisateur
      const userId = await this.getUserIdFromStructureId(membership.structureId);

      // ✅ BYPASS propriétaire (compte user/structure) : pas de membershipId réel
      if (!membership.id) {
        this.logger.log(
          `[convertMembershipToLegacyStaff] OWNER BYPASS - structureId: ${membership.structureId}`,
        );
        const user = await this.userRepository.findOne({ where: { id: userId } });
        return this.createOwnerStaffAdapter(userId, user);
      }

      // ✅ Migration-safe: résolution tolérante centralisée
      const legacyStaffId = await this.getLegacyStaffIdFromMembership(
        membership.id,
      );

      // Récupérer la structure User
      const user = await this.userRepository.findOne({
        where: { id: userId },
      });

      if (!user) {
        throw new NotFoundException(`User not found for userId: ${userId}`);
      }

      // Récupérer le Staff legacy (pour compatibilité)
      const staff = await this.staffRepository.findOne({
        where: { id: legacyStaffId },
        relations: ['user', 'department'],
      });

      if (!staff) {
        this.logger.warn(
          `[convertMembershipToLegacyStaff] Legacy Staff not found for id: ${legacyStaffId}`,
        );

        // Retourner un objet Staff-like minimal si pas trouvé
        return this.createMinimalStaffAdapter(
          legacyStaffId,
          userId,
          membership,
        );
      }

      // Retourner le Staff enrichi
      return {
        ...staff,
        user,
        publicId: staff.publicId,
        getDisplayName: () => staff.getDisplayName(),
        canManageStaff: () => staff.canManageStaff(),
        canAccessPatientData: () => staff.canAccessPatientData(),
        canPrescribe: () => staff.canPrescribe(),
        canDispense: () => staff.canDispense(),
        canManageStock: () => staff.canManageStock(),
      };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      this.logger.error(
        `[convertMembershipToLegacyStaff] Error converting membership ${membership.id}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Failed to convert membership to legacy staff',
      );
    }
  }

  /**
   * Version tolérante de la résolution membership -> legacyStaffId.
   * Retourne null si mapping absent/incomplet au lieu de lever NotFound.
   */
  private async getLegacyStaffIdFromMembershipOptional(
    membershipId: string,
  ): Promise<number | null> {
    const mapping = await this.mappingRepository.findOne({
      where: {
        membershipId,
        fullyMigrated: true,
      },
    });

    return mapping?.legacyStaffId ?? null;
  }

  /**
   * Génère un ID legacy synthétique, stable et borné pour les parcours
   * où la migration n'a pas encore de mapping fullyMigrated.
   */
  private createSyntheticLegacyStaffId(membershipId: string): number {
    const normalized = membershipId.replace(/-/g, '');
    const seedHex = normalized.slice(0, 8);
    const seed = parseInt(seedHex, 16);

    // Zone haute pour minimiser les collisions avec les IDs legacy auto-incrémentés
    return 1_500_000_000 + (Number.isNaN(seed) ? 0 : seed % 500_000_000);
  }

  /**
   * 🔄 Créer un objet Staff minimal pour adapter Membership aux services legacy.
   *
   * @private
   * @param legacyStaffId - ID du staff legacy
   * @param userId - ID du user
   * @param membership - Membership source
   * @returns Objet Staff-like minimal
   */
  private createMinimalStaffAdapter(
    legacyStaffId: number,
    userId: number,
    membership: StaffMembership,
  ): any {
    return {
      id: legacyStaffId,
      publicId: `legacy-${legacyStaffId}`,
      user: { id: userId },
      role: membership.getActiveRoles()[0]?.role || StaffRole.MEDECIN_SIMPLE,
      nom: 'Legacy Staff',
      prenom: 'Staff',
      email: `legacy-staff-${legacyStaffId}@system.local`,
      password: '**LEGACY**',
      telephone: 'N/A',
      positionTitle: 'Legacy Position',
      matricule: `LEGACY-${legacyStaffId}`,
      isActive: membership.status === MembershipStatus.ACTIVE,
      isDeleted: membership.status === MembershipStatus.TERMINATED,
      createdAt: membership.createdAt,
      updatedAt: membership.updatedAt,

      // Méthodes de compatibilité
      getDisplayName: () => `Staff ${legacyStaffId}`,
      canManageStaff: () => membership.hasAdminRoles(),
      canAccessPatientData: () =>
        membership.hasMedicalRoles() || membership.hasNursingRoles(),
      canPrescribe: () => membership.hasMedicalRoles(),
      canDispense: () =>
        membership.hasNursingRoles() || membership.hasRole('PHARMACIEN'),
      canManageStock: () =>
        membership.hasRole('PHARMACIEN') || membership.hasAdminRoles(),
    };
  }

  /**
   * 🏥 Crée un adaptateur Staff "super admin" pour les propriétaires de structure.
   * Toutes les permissions sont accordées (isOwner bypass).
   */
  private createOwnerStaffAdapter(userId: number, user: User | null): any {
    return {
      id: 0,
      publicId: `owner-${userId}`,
      user: user ?? { id: userId },
      role: StaffRole.ADMIN_HOPITAL,
      nom: user?.legalName ?? 'Structure',
      prenom: 'Propriétaire',
      email: user?.email ?? `owner-${userId}@system.local`,
      password: '**OWNER**',
      telephone: 'N/A',
      positionTitle: 'Propriétaire Hôpital',
      matricule: `OWNER-${userId}`,
      isActive: true,
      isDeleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      // Flag explicite : ce staff est le propriétaire de la structure
      // Utilisé par les services pour bypasser quota/restrictions
      isOwner: true,
      // Toutes les permissions accordées pour le propriétaire
      getDisplayName: () => user?.legalName ?? `Propriétaire ${userId}`,
      canManageStaff: () => true,
      canAccessPatientData: () => true,
      canPrescribe: () => true,
      canDispense: () => true,
      canManageStock: () => true,
    };
  }

  /**
   * 🔄 Résoudre User et Structure depuis une Membership.
   *
   * @param membership - StaffMembership
   * @returns { user: User; userId: number }
   *
   * 💡 USAGE :
   * const { user, userId } = await this.legacyService.resolveUserStructure(membership);
   */
  async resolveUserStructure(
    membership: StaffMembership,
  ): Promise<{ user: User; userId: number }> {
    if (!membership) {
      throw new BadRequestException('membership is required');
    }

    try {
      const userId = await this.getUserIdFromStructureId(membership.structureId);

      const user = await this.userRepository.findOne({
        where: { id: userId },
      });

      if (!user) {
        throw new NotFoundException(`User not found for userId: ${userId}`);
      }

      return { user, userId };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }

      this.logger.error(
        `[resolveUserStructure] Error resolving user for membership ${membership.id}`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Failed to resolve user structure',
      );
    }
  }

  /**
   * 🔄 Batch : Résoudre plusieurs membershipIds à leurs legacyStaffIds.
   *
   * @param membershipIds - Array d'UUID membershipId
   * @returns Map<membershipId, legacyStaffId>
   *
   * 💡 USAGE :
   * const mapping = await this.legacyService.resolveBatchMemberships(membershipIds);
   * for (const [membershipId, legacyStaffId] of mapping) { ... }
   */
  async resolveBatchMemberships(membershipIds: string[]): Promise<Map<string, number>> {
    if (!membershipIds || membershipIds.length === 0) {
      throw new BadRequestException('membershipIds is required');
    }

    try {
      const mappings = await this.mappingRepository.find({
        where: membershipIds.map(id => ({
          membershipId: id,
          fullyMigrated: true,
        })),
      });

      const result = new Map<string, number>();
      for (const mapping of mappings) {
        result.set(mapping.membershipId, mapping.legacyStaffId);
      }

      return result;
    } catch (error) {
      this.logger.error(
        `[resolveBatchMemberships] Error resolving batch memberships`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Failed to resolve batch memberships',
      );
    }
  }

  /**
   * 🔄 Vérifier si une membership est complètement migrée.
   *
   * @param membershipId - UUID du membership
   * @returns boolean - true si mapping existe et fullyMigrated=true
   */
  async isMigrated(membershipId: string): Promise<boolean> {
    if (!membershipId) {
      return false;
    }

    try {
      const mapping = await this.mappingRepository.findOne({
        where: {
          membershipId,
          fullyMigrated: true,
        },
      });

      return !!mapping;
    } catch (error) {
      this.logger.warn(
        `[isMigrated] Error checking migration status for membershipId ${membershipId}`,
      );
      return false;
    }
  }

  /**
   * 🔄 Obtenir les stats de migration.
   *
   * @returns { total: number; migrated: number; pending: number; percentage: number }
   */
  async getMigrationStats(): Promise<{
    total: number;
    migrated: number;
    pending: number;
    percentage: number;
  }> {
    try {
      const memberships = await this.membershipRepository.count();
      const migrated = await this.mappingRepository.count({
        where: { fullyMigrated: true },
      });

      const pending = memberships - migrated;
      const percentage = memberships > 0 ? (migrated / memberships) * 100 : 0;

      return {
        total: memberships,
        migrated,
        pending,
        percentage: Math.round(percentage),
      };
    } catch (error) {
      this.logger.error(
        `[getMigrationStats] Error retrieving migration stats`,
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException(
        'Failed to retrieve migration stats',
      );
    }
  }
}
