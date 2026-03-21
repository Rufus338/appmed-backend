import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Staff, StaffRole as LegacyStaffRole } from '../staff.entity';
import { User } from '../../user/user.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import {
  ProfessionalCredential,
  CredentialType,
  CredentialStatus,
} from '../../auth/entities/professional-credential.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../entities/staff-membership.entity';
import {
  MembershipRole,
  StaffRole,
  RoleScope,
} from '../entities/membership-role.entity';
import { StaffIdentityMapping } from '../entities/staff-identity-mapping.entity';

/**
 * 🧬 StaffMigrationService
 *
 * Service de migration idempotent du modèle legacy Staff/User
 * vers le nouveau modèle Identity + StaffMembership + MembershipRole + AuthAccount.
 *
 * ⚠️ IMPORTANT:
 * - AUCUNE donnée n'est supprimée dans Staff
 * - Peut être relancé sans créer de doublons
 * - Utilise StaffIdentityMapping pour tracer les migrations
 * - Crée AuthAccount avec le password hash depuis Staff.password
 */
@Injectable()
export class StaffMigrationService {
  private readonly logger = new Logger(StaffMigrationService.name);

  constructor(
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(AuthAccount)
    private readonly authAccountRepo: Repository<AuthAccount>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepo: Repository<MembershipRole>,
    @InjectRepository(StaffIdentityMapping)
    private readonly mappingRepo: Repository<StaffIdentityMapping>,
    @InjectRepository(ProfessionalCredential)
    private readonly credentialRepo: Repository<ProfessionalCredential>,
  ) {}

  /**
   * Migration par batch, idempotente.
   */
  async migrateBatch(limit = 100): Promise<{ migrated: number }> {
    this.logger.log(
      `🚀 Démarrage migration batch Staff -> Identity (limit=${limit})`,
    );

    // Récupérer les staffs non encore mappés
    const qb = this.staffRepo
      .createQueryBuilder('staff')
      .leftJoin(StaffIdentityMapping, 'm', 'm.legacy_staff_id = staff.id')
      .where('m.id IS NULL')
      .orderBy('staff.id', 'ASC')
      .take(limit);

    const staffs = await qb.getMany();
    let migratedCount = 0;

    for (const staff of staffs) {
      try {
        await this.migrateOneStaff(staff);
        migratedCount++;
      } catch (error) {
        this.logger.error(
          `❌ Erreur migration staff id=${staff.id}, email=${staff.email}: ${
            (error as Error).message
          }`,
        );
      }
    }

    this.logger.log(
      `✅ Migration batch terminée - ${migratedCount} staff migrés`,
    );
    return { migrated: migratedCount };
  }

  /**
   * Migration par email (utilisée pendant le login sécurisé).
   * - Récupère tous les Staff legacy avec cet email
   * - Lance la migration pour chacun
   */
  async migrateByEmail(email: string): Promise<void> {
    const normalized = email.toLowerCase().trim();
    this.logger.error(
      `[MIGRATION] 🔍🔍🔍 DÉBUT migration pour email=${normalized} (original: ${email})`,
    );

    try {
      this.logger.error(
        `[MIGRATION] 🔍 Recherche Staff avec email normalisé: ${normalized}`,
      );
      const staffs = await this.staffRepo.find({
        where: { email: normalized },
        relations: ['user'],
      });

      this.logger.error(
        `[MIGRATION] 📊 Résultat recherche exacte: ${staffs.length} staff(s) trouvé(s)`,
      );

      if (!staffs.length) {
        this.logger.error(
          `[MIGRATION] ⚠️ Aucun staff trouvé avec email normalisé=${normalized}`,
        );

        // Essayer aussi avec l'email tel quel (sans normalisation)
        this.logger.error(
          `[MIGRATION] 🔍 Recherche Staff avec email original: ${email}`,
        );
        const staffsAlt = await this.staffRepo.find({
          where: { email: email },
          relations: ['user'],
        });

        if (!staffsAlt.length) {
          this.logger.error(
            `[MIGRATION] ⚠️ Aucun staff trouvé avec email original=${email}`,
          );

          // Essayer une recherche case-insensitive avec ILike (PostgreSQL)
          this.logger.error(
            `[MIGRATION] 🔍 Recherche case-insensitive pour: ${email}`,
          );
          const staffsCaseInsensitive = await this.staffRepo
            .createQueryBuilder('staff')
            .where('LOWER(staff.email) = LOWER(:email)', { email })
            .leftJoinAndSelect('staff.user', 'user')
            .getMany();

          if (!staffsCaseInsensitive.length) {
            this.logger.error(
              `[MIGRATION] ❌❌❌ Aucun staff legacy trouvé pour email=${normalized} (recherches: exact normalisé, exact original, case-insensitive)`,
            );
            // Afficher quelques exemples d'emails dans la base pour debug
            const sampleStaffs = await this.staffRepo
              .createQueryBuilder('staff')
              .select('staff.email')
              .limit(10)
              .getRawMany();
            const emails = sampleStaffs
              .map((s) => s.staff_email)
              .filter(Boolean);
            this.logger.error(
              `[MIGRATION] 📋 Exemples d'emails dans la table staff (${emails.length} trouvés): ${JSON.stringify(emails)}`,
            );
            this.logger.error(
              `[MIGRATION] 🏁 FIN migration (aucun staff trouvé) pour email=${normalized}`,
            );
            return;
          } else {
            this.logger.error(
              `[MIGRATION] ✅✅✅ Staff trouvé avec recherche case-insensitive: ${staffsCaseInsensitive.length}`,
            );
            for (const s of staffsCaseInsensitive) {
              this.logger.error(
                `[MIGRATION] 🔄 Migration du staff id=${s.id}, email=${s.email}`,
              );
              await this.migrateOneStaff(s);
              this.logger.error(
                `[MIGRATION] ✅ Migration terminée pour staff id=${s.id}`,
              );
            }
            this.logger.error(
              `[MIGRATION] 🏁 FIN migration (succès) pour email=${normalized}`,
            );
            return;
          }
        } else {
          this.logger.error(
            `[MIGRATION] ✅✅✅ Staff trouvé avec email original: ${staffsAlt.length}`,
          );
          for (const s of staffsAlt) {
            this.logger.error(
              `[MIGRATION] 🔄 Migration du staff id=${s.id}, email=${s.email}`,
            );
            await this.migrateOneStaff(s);
            this.logger.error(
              `[MIGRATION] ✅ Migration terminée pour staff id=${s.id}`,
            );
          }
          this.logger.error(
            `[MIGRATION] 🏁 FIN migration (succès) pour email=${normalized}`,
          );
          return;
        }
      }

      this.logger.error(
        `[MIGRATION] ✅✅✅ Staff trouvé pour email=${normalized}, staffs trouvés=${staffs.length}`,
      );

      for (const s of staffs) {
        this.logger.error(
          `[MIGRATION] 🔄 Migration du staff id=${s.id}, email=${s.email}`,
        );
        await this.migrateOneStaff(s);
        this.logger.error(
          `[MIGRATION] ✅ Migration terminée pour staff id=${s.id}`,
        );
      }

      this.logger.error(
        `[MIGRATION] 🏁 FIN migration (succès) pour email=${normalized}`,
      );
    } catch (error) {
      this.logger.error(
        `[MIGRATION] ❌❌❌ ERREUR dans migrateByEmail pour ${email}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      this.logger.error(
        `[MIGRATION] Stack: ${error instanceof Error ? error.stack : 'N/A'}`,
      );
      throw error;
    }
  }

  /**
   * Migration idempotente d'un Staff donné.
   */
  async migrateOneStaff(staff: Staff | number): Promise<void> {
    const legacyStaff =
      typeof staff === 'number'
        ? await this.staffRepo.findOne({
            where: { id: staff },
            relations: ['user'],
          })
        : staff;

    if (!legacyStaff) {
      this.logger.warn(`Staff id=${staff} introuvable, skip`);
      return;
    }

    const legacyUser = await this.userRepo.findOne({
      where: { id: (legacyStaff as Staff).user.id },
    });
    if (!legacyUser) {
      this.logger.warn(
        `User (structure) id=${(legacyStaff as Staff).user.id} introuvable pour staff id=${legacyStaff.id}`,
      );
      return;
    }

    // Vérifier si mapping existe déjà (idempotence)
    const existingMapping = await this.mappingRepo.findOne({
      where: { legacyStaffId: legacyStaff.id },
    });
    if (existingMapping) {
      this.logger.error(
        `[MIGRATION] ⚠️ Staff id=${legacyStaff.id} déjà mappé vers identity=${existingMapping.identityId}, membership=${existingMapping.membershipId}`,
      );

      // ⚠️ IMPORTANT: Même si le mapping existe, vérifier que l'AuthAccount existe
      // Car l'AuthAccount peut avoir été supprimé ou non créé lors d'une migration précédente
      const authEmail = legacyStaff.email.toLowerCase().trim();
      const existingAuthAccount = await this.authAccountRepo.findOne({
        where: { email: authEmail },
      });

      if (!existingAuthAccount) {
        this.logger.error(
          `[MIGRATION] ⚠️⚠️⚠️ Mapping existe mais AuthAccount manquant pour email=${authEmail}, création...`,
        );
        // Continuer la migration pour créer l'AuthAccount
      } else {
        this.logger.error(
          `[MIGRATION] ✅ Mapping et AuthAccount existent déjà pour email=${authEmail}, skip migration complète`,
        );
        return;
      }
    }

    // 1️⃣ Créer / réutiliser Identity basé sur l'email (1 email = 1 Identity)
    const authEmail = legacyStaff.email.toLowerCase().trim();

    let identity = await this.identityRepo.findOne({
      where: { email: authEmail },
      relations: ['memberships', 'authAccount'],
    });

    if (!identity) {
      // ✅ Migrer speciality vers specialities[] (array)
      const legacySpeciality = (legacyStaff as any).speciality;
      const specialities = legacySpeciality ? [legacySpeciality] : undefined;

      identity = this.identityRepo.create({
        email: authEmail,
        fullName:
          `${(legacyStaff as any).prenom || ''} ${(legacyStaff as any).nom || ''}`.trim() ||
          (legacyStaff as any).nom,
        phone: legacyStaff.telephone,
        photoUrl: (legacyStaff as any).photoUrl,
        specialities, // ✅ Array au lieu de speciality
        verified: true,
        dataProcessingConsent: true,
      });

      try {
        identity = await this.identityRepo.save(identity);
        this.logger.log(
          `🆕 Identity créée pour staff id=${legacyStaff.id}, email=${authEmail}`,
        );
      } catch (error) {
        // Gérer les conflits d'email (unicité globale)
        const err = error as any;
        const isUniqueEmailViolation =
          err &&
          err.code === '23505' &&
          typeof err.detail === 'string' &&
          err.detail.includes('IDX_IDENTITY_EMAIL_UNIQUE');

        if (isUniqueEmailViolation) {
          // Réutiliser l'Identity existante basée sur email
          const existingByEmail = await this.identityRepo.findOne({
            where: { email: authEmail },
            relations: ['memberships'],
          });

          if (existingByEmail) {
            identity = existingByEmail;
            this.logger.warn(
              `♻️ Identity réutilisée par email pour staff id=${legacyStaff.id}, email=${authEmail}`,
            );
          } else {
            throw error;
          }
        } else {
          throw error;
        }
      }

      // ✅ Créer ProfessionalCredential avec numeroOrdre si présent
      const numeroOrdre = (legacyStaff as any).numeroOrdre;
      if (
        numeroOrdre &&
        typeof numeroOrdre === 'string' &&
        numeroOrdre.trim() !== ''
      ) {
        try {
          // Déterminer le type de credential selon le rôle du staff
          let credentialType: CredentialType = CredentialType.MEDICAL;
          if ((legacyStaff as any).role?.includes('INFIRMIER')) {
            credentialType = CredentialType.NURSING;
          } else if ((legacyStaff as any).role?.includes('PHARMACIEN')) {
            credentialType = CredentialType.PHARMACY;
          }

          // Vérifier si un credential avec ce numeroOrdre existe déjà
          const existingCredential = await this.credentialRepo.findOne({
            where: {
              identityId: identity.id,
              licenseNumber: numeroOrdre,
            },
          });

          if (!existingCredential) {
            const credential = this.credentialRepo.create({
              identity: identity, // ✅ Utiliser la relation au lieu de identityId
              type: credentialType,
              licenseNumber: numeroOrdre,
              numeroOrdre: numeroOrdre, // ✅ Stocké dans ProfessionalCredential
              country: 'FR', // Par défaut, peut être ajusté
              issuingAuthority: 'Ordre Professionnel',
              validFrom: new Date(),
              status: CredentialStatus.ACTIVE, // ✅ Utiliser l'enum
              verified: true,
            });
            await this.credentialRepo.save(credential);
            this.logger.log(
              `✅ ProfessionalCredential créé avec numeroOrdre=${numeroOrdre} pour identity=${identity.id}`,
            );
          }
        } catch (credError) {
          this.logger.warn(
            `⚠️ Erreur lors de la création du ProfessionalCredential pour numeroOrdre=${numeroOrdre}: ${credError instanceof Error ? credError.message : 'Unknown'}`,
          );
          // Ne pas bloquer la migration si la création du credential échoue
        }
      }
    } else {
      // Mettre à jour les champs globaux si absents
      let updated = false;
      const legacySpeciality = (legacyStaff as any).speciality;
      if (legacySpeciality) {
        const currentSpecialities = identity.specialities || [];
        if (currentSpecialities.length === 0) {
          identity.specialities = [legacySpeciality]; // ✅ Array au lieu de speciality
          updated = true;
        } else if (!currentSpecialities.includes(legacySpeciality)) {
          identity.specialities = [...currentSpecialities, legacySpeciality];
          updated = true;
        }
      }

      // ✅ Gérer numeroOrdre via ProfessionalCredential
      const numeroOrdre = (legacyStaff as any).numeroOrdre;
      if (
        numeroOrdre &&
        typeof numeroOrdre === 'string' &&
        numeroOrdre.trim() !== ''
      ) {
        // Vérifier si un credential avec ce numeroOrdre existe déjà pour cette identity
        const existingCredential = await this.credentialRepo.findOne({
          where: {
            identityId: identity.id,
            numeroOrdre: numeroOrdre,
          },
        });

        if (!existingCredential) {
          // Déterminer le type de credential
          let credentialType: CredentialType = CredentialType.MEDICAL;
          if ((legacyStaff as any).role?.includes('INFIRMIER')) {
            credentialType = CredentialType.NURSING;
          } else if ((legacyStaff as any).role?.includes('PHARMACIEN')) {
            credentialType = CredentialType.PHARMACY;
          }

          try {
            const credential = this.credentialRepo.create({
              identity: identity, // ✅ Utiliser la relation au lieu de identityId
              type: credentialType,
              licenseNumber: numeroOrdre,
              numeroOrdre: numeroOrdre,
              country: 'FR',
              issuingAuthority: 'Ordre Professionnel',
              validFrom: new Date(),
              status: CredentialStatus.ACTIVE, // ✅ Utiliser l'enum
              verified: true,
            });
            await this.credentialRepo.save(credential);
            this.logger.log(
              `✅ ProfessionalCredential créé avec numeroOrdre=${numeroOrdre} pour identity=${identity.id}`,
            );
          } catch (credError) {
            this.logger.warn(
              `⚠️ Erreur lors de la création du ProfessionalCredential pour numeroOrdre=${numeroOrdre}: ${credError instanceof Error ? credError.message : 'Unknown'}`,
            );
          }
        }
      }

      if (!identity.photoUrl && (legacyStaff as any).photoUrl) {
        identity.photoUrl = (legacyStaff as any).photoUrl;
        updated = true;
      }
      if (updated) {
        await this.identityRepo.save(identity);
      }
      this.logger.log(`♻️ Identity réutilisée pour email=${authEmail}`);
    }

    // 1.5️⃣ Créer / réutiliser AuthAccount avec le password migré depuis Staff
    this.logger.error(
      `[MIGRATION] 🔍 Recherche AuthAccount pour email=${authEmail}...`,
    );
    let authAccount = await this.authAccountRepo.findOne({
      where: { email: authEmail },
      relations: ['identity'],
    });

    if (!authAccount) {
      this.logger.error(
        `[MIGRATION] ⚠️ AuthAccount non trouvé, création pour email=${authEmail}, identity=${identity.id}`,
      );

      // Le password dans Staff est déjà hashé (probablement bcrypt ou argon2)
      // On le migre tel quel vers AuthAccount.passwordHash
      if (!legacyStaff.password || legacyStaff.password.trim() === '') {
        this.logger.error(
          `[MIGRATION] ❌ Password vide pour staff id=${legacyStaff.id}, email=${authEmail}`,
        );
        throw new Error(`Password vide pour staff id=${legacyStaff.id}`);
      }

      this.logger.error(
        `[MIGRATION] 📝 Création AuthAccount avec passwordHash length=${legacyStaff.password.length}`,
      );
      authAccount = this.authAccountRepo.create({
        email: authEmail,
        passwordHash: legacyStaff.password, // ✅ Migrer le password hash tel quel
        identityId: identity.id,
        isActive: legacyStaff.isActive,
        emailVerified: true, // Les staffs migrés sont considérés comme vérifiés
        emailVerifiedAt: new Date(),
      });

      try {
        this.logger.error(
          `[MIGRATION] 💾 Sauvegarde AuthAccount pour email=${authEmail}...`,
        );
        authAccount = await this.authAccountRepo.save(authAccount);
        this.logger.error(
          `[MIGRATION] ✅✅✅ AuthAccount créé avec succès: id=${authAccount.id}, email=${authEmail}, identity=${identity.id}`,
        );

        // Vérifier que l'AuthAccount est bien sauvegardé
        const verifyAuthAccount = await this.authAccountRepo.findOne({
          where: { email: authEmail },
        });
        if (verifyAuthAccount) {
          this.logger.error(
            `[MIGRATION] ✅✅✅ Vérification: AuthAccount trouvé après création pour email=${authEmail}, id=${verifyAuthAccount.id}`,
          );
        } else {
          this.logger.error(
            `[MIGRATION] ❌❌❌ Vérification échouée: AuthAccount introuvable après création pour email=${authEmail}`,
          );
        }
      } catch (error) {
        const err = error as any;
        this.logger.error(
          `[MIGRATION] ❌❌❌ Erreur lors de la sauvegarde AuthAccount: ${err?.message || 'Unknown'}, code=${err?.code || 'N/A'}`,
        );
        this.logger.error(`[MIGRATION] Stack: ${err?.stack || 'N/A'}`);

        // Si l'AuthAccount existe déjà (par email unique), le récupérer
        if (
          err &&
          err.code === '23505' &&
          err.detail?.includes('IDX_AUTH_EMAIL_UNIQUE')
        ) {
          this.logger.error(
            `[MIGRATION] ⚠️ AuthAccount existe déjà (conflit unique), récupération...`,
          );
          authAccount = await this.authAccountRepo.findOne({
            where: { email: authEmail },
            relations: ['identity'],
          });
          if (authAccount) {
            // Mettre à jour le password si nécessaire (si différent)
            if (authAccount.passwordHash !== legacyStaff.password) {
              authAccount.passwordHash = legacyStaff.password;
              await this.authAccountRepo.save(authAccount);
              this.logger.error(
                `[MIGRATION] 🔄 AuthAccount password mis à jour pour email=${authEmail}`,
              );
            }
            this.logger.error(
              `[MIGRATION] ♻️ AuthAccount réutilisé pour email=${authEmail}`,
            );
          }
        } else {
          throw error;
        }
      }
    } else {
      this.logger.error(
        `[MIGRATION] ♻️ AuthAccount existe déjà pour email=${authEmail}`,
      );
      // AuthAccount existe déjà, vérifier si le password doit être mis à jour
      if (authAccount.passwordHash !== legacyStaff.password) {
        authAccount.passwordHash = legacyStaff.password;
        await this.authAccountRepo.save(authAccount);
        this.logger.error(
          `[MIGRATION] 🔄 AuthAccount password mis à jour pour email=${authEmail}`,
        );
      }
      // S'assurer que l'AuthAccount est lié à l'Identity
      if (authAccount.identityId !== identity.id) {
        authAccount.identityId = identity.id;
        await this.authAccountRepo.save(authAccount);
        this.logger.error(
          `[MIGRATION] 🔄 AuthAccount lié à identity=${identity.id} pour email=${authEmail}`,
        );
      }
      this.logger.error(
        `[MIGRATION] ✅ AuthAccount réutilisé pour email=${authEmail}`,
      );
    }

    // 2️⃣ Créer StaffMembership pour cette structure si non existant
    const structureId = legacyUser.publicId; // UUID de la structure

    let membership = await this.membershipRepo.findOne({
      where: {
        identityId: identity.id,
        structureId,
      },
      relations: ['roles'],
    });

    if (!membership) {
      // Cycle de vie
      let status: MembershipStatus;
      // ✅ Utiliser la date d'aujourd'hui comme startDate (pas une date dans le futur)
      const startDate = new Date();
      startDate.setHours(0, 0, 0, 0); // Normaliser à minuit
      let endDate: Date | undefined = undefined;
      if ((legacyStaff as any).isDeleted) {
        status = MembershipStatus.TERMINATED;
        endDate = (legacyStaff as any).updatedAt || new Date();
      } else if (legacyStaff.isActive) {
        status = MembershipStatus.ACTIVE;
      } else {
        status = MembershipStatus.SUSPENDED;
      }

      // ✅ S'assurer que startDate n'est pas dans le futur
      let membershipStartDate = (legacyStaff as any).createdAt || new Date();
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Si la date de création est dans le futur, utiliser aujourd'hui
      if (membershipStartDate > today) {
        this.logger.warn(
          `⚠️ startDate dans le futur pour staff ${legacyStaff.id}, utilisation de la date d'aujourd'hui`,
        );
        membershipStartDate = today;
      }

      // Normaliser startDate à minuit pour éviter les problèmes de comparaison
      membershipStartDate = new Date(membershipStartDate);
      membershipStartDate.setHours(0, 0, 0, 0);

      membership = this.membershipRepo.create({
        identityId: identity.id,
        structureId,
        departmentId: legacyStaff.departmentId
          ? parseInt(String(legacyStaff.departmentId), 10)
          : undefined,
        status,
        startDate: membershipStartDate,
        endDate,
        matricule: legacyStaff.matricule,
        positionTitle: legacyStaff.positionTitle,
        lastLoginAt: legacyStaff.lastLoginAt,
      });

      membership = await this.membershipRepo.save(membership);
      this.logger.log(
        `🆕 StaffMembership créé pour identity=${identity.id}, structure=${structureId}`,
      );
    } else {
      // ✅ Vérifier et corriger startDate si nécessaire
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const membershipStartDate = new Date(membership.startDate);
      membershipStartDate.setHours(0, 0, 0, 0);

      if (membershipStartDate > today) {
        this.logger.warn(
          `⚠️ Membership ${membership.id} a une startDate dans le futur (${membership.startDate}), correction...`,
        );
        membership.startDate = today;
        await this.membershipRepo.save(membership);
        this.logger.log(
          `✅ startDate corrigée pour membership ${membership.id}`,
        );
      }

      this.logger.log(
        `♻️ StaffMembership réutilisé pour identity=${identity.id}, structure=${structureId}`,
      );
    }

    // 3️⃣ Créer MembershipRole à partir du rôle legacy (si pas déjà présent)
    const mappedRole = this.mapLegacyRoleToNewRole(legacyStaff.role);
    const scope =
      legacyStaff.departmentId && legacyStaff.departmentId !== null
        ? RoleScope.DEPARTMENT
        : RoleScope.GLOBAL;

    const existingRole = membership.roles?.find(
      (r) => r.role === mappedRole && r.scope === scope && !r.isRevoked,
    );

    if (!existingRole) {
      const role = this.roleRepo.create({
        membershipId: membership.id,
        role: mappedRole,
        scope,
        departmentId:
          scope === RoleScope.DEPARTMENT && legacyStaff.departmentId
            ? legacyStaff.departmentId
            : undefined,
        validFrom: (legacyStaff as any).createdAt || new Date(),
        // Utiliser un UUID technique pour représenter le système comme assignateur
        assignedBy: '00000000-0000-0000-0000-000000000000',
        assignmentReason: 'Migration automatique depuis legacy Staff',
      });

      await this.roleRepo.save(role);
      this.logger.log(
        `🆕 MembershipRole créé pour membership=${membership.id}, role=${mappedRole}, scope=${scope}`,
      );
    } else {
      this.logger.log(
        `♻️ MembershipRole déjà présent pour membership=${membership.id}, role=${mappedRole}, scope=${scope}`,
      );
    }

    // 4️⃣ Créer le mapping technique (seulement si n'existe pas déjà)
    const existingMappingFinal = await this.mappingRepo.findOne({
      where: { legacyStaffId: legacyStaff.id },
    });

    if (!existingMappingFinal) {
      const mapping = this.mappingRepo.create({
        legacyStaffId: legacyStaff.id,
        legacyUserId: legacyUser.id,
        identityId: identity.id,
        membershipId: membership.id,
        fullyMigrated: true,
      });

      try {
        await this.mappingRepo.save(mapping);
        this.logger.log(
          `✅ Mapping créé: staff=${legacyStaff.id} → identity=${identity.id}, membership=${membership.id}`,
        );
      } catch (error) {
        const err = error as any;
        // Si le mapping existe déjà (conflit unique), ignorer l'erreur
        if (
          err &&
          err.code === '23505' &&
          err.detail?.includes('IDX_MAPPING_LEGACY_STAFF')
        ) {
          this.logger.warn(
            `⚠️ Mapping existe déjà pour staff=${legacyStaff.id}, ignoré`,
          );
        } else {
          throw error;
        }
      }
    } else {
      this.logger.log(
        `♻️ Mapping existe déjà pour staff=${legacyStaff.id}, skip création`,
      );
    }

    this.logger.log(
      `✅ Migration complète staff=${legacyStaff.id} → identity=${identity.id}, membership=${membership.id}`,
    );
  }

  /**
   * Mapping strict des rôles legacy vers les nouveaux rôles.
   */
  private mapLegacyRoleToNewRole(legacyRole: LegacyStaffRole): StaffRole {
    switch (legacyRole) {
      case LegacyStaffRole.ADMIN_GLOBAL:
      case LegacyStaffRole.ADMIN_LOCAL:
        return StaffRole.MEDECIN_DIRECTEUR;
      case LegacyStaffRole.MEDECIN:
        return StaffRole.MEDECIN_SIMPLE;
      case LegacyStaffRole.INFIRMIER:
        return StaffRole.INFIRMIER_SIMPLE;
      case LegacyStaffRole.PHARMACIEN:
        return StaffRole.PHARMACIEN;
      case LegacyStaffRole.LABO:
        return StaffRole.LABORANTIN;
      case LegacyStaffRole.SECRETAIRE:
        return StaffRole.SECRETAIRE;
      default:
        this.logger.warn(
          `Rôle legacy inconnu "${legacyRole}", fallback MEDECIN_SIMPLE`,
        );
        return StaffRole.MEDECIN_SIMPLE;
    }
  }
}
