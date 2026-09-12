import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import { Identity } from '../../auth/entities/identity.entity';
import { ProfessionalCredential } from '../../auth/entities/professional-credential.entity';
import {
  IdentityMergeAuthStrategy,
  IdentityMergeLog,
  IdentifierMergeEntry,
} from '../../auth/entities/identity-merge-log.entity';
import {
  MembershipStatus,
  StaffMembership,
} from '../entities/staff-membership.entity';

export interface MergeIdentitiesInput {
  sourceIdentityId: string;
  targetIdentityId: string;
  mergedBy?: string;
  reason?: string;
  authStrategy?: IdentityMergeAuthStrategy;
}

export interface MergeIdentitiesResult {
  logId: string;
  membershipsMoved: number;
  membershipsTerminated: number;
  credentialsMoved: number;
  credentialsSkipped: number;
  authStrategy: IdentityMergeAuthStrategy;
  identifiersTransferred: IdentifierMergeEntry[];
  identifiersDropped: IdentifierMergeEntry[];
}

/**
 * 🔀 IdentityMergeService (point 3 — procédure de fusion)
 *
 * Fusion EXPLICITE, réservée SUPER_ADMIN, jamais automatique.
 *
 * Règle de fusion tranchée:
 * - `targetIdentityId` = profil canonique conservé (gagne).
 * - `sourceIdentityId` = profil absorbé puis soft-deleted.
 * - Tous les `StaffMembership` sources migrent vers la cible, SAUF conflit
 *   d'appartenance active à la même structure : dans ce cas le membership
 *   source est TERMINATED (reason=IDENTITY_MERGED) pour préserver
 *   `UQ_MEMBERSHIP_ACTIVE`.
 * - Tous les `ProfessionalCredential` sources migrent vers la cible, SAUF
 *   conflit avec un credential ACTIVE identique (type+pays) : préservés mais
 *   non déplacés (le profil source étant soft-deleted, à revoir manuellement).
 * - `AuthAccount`: KEEP_TARGET par défaut; l'AuthAccount source est supprimé
 *   si la cible en a un, sinon il est réaffecté.
 * - L'`public_id` source n'est PAS réutilisé (soft-delete conserve l'unicité).
 * - Tout est journalisé dans `identity_merge_log` + audit applicatif.
 */
@Injectable()
export class IdentityMergeService {
  private readonly logger = new Logger(IdentityMergeService.name);

  constructor(
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(AuthAccount)
    private readonly authAccountRepo: Repository<AuthAccount>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(ProfessionalCredential)
    private readonly credentialRepo: Repository<ProfessionalCredential>,
    @InjectRepository(IdentityMergeLog)
    private readonly mergeLogRepo: Repository<IdentityMergeLog>,
    private readonly dataSource: DataSource,
  ) {}

  async mergeIdentities(
    input: MergeIdentitiesInput,
  ): Promise<MergeIdentitiesResult> {
    const {
      sourceIdentityId,
      targetIdentityId,
      mergedBy,
      reason,
      authStrategy = IdentityMergeAuthStrategy.KEEP_TARGET,
    } = input;

    if (sourceIdentityId === targetIdentityId) {
      throw new BadRequestException(
        'Les identités source et cible doivent être différentes',
      );
    }

    const [source, target] = await Promise.all([
      this.identityRepo.findOne({
        where: { id: sourceIdentityId, deletedAt: IsNull() },
      }),
      this.identityRepo.findOne({
        where: { id: targetIdentityId, deletedAt: IsNull() },
      }),
    ]);

    if (!source) {
      throw new NotFoundException(`Identity source ${sourceIdentityId} introuvable`);
    }
    if (!target) {
      throw new NotFoundException(`Identity cible ${targetIdentityId} introuvable`);
    }

    return this.dataSource.transaction(async (manager) => {
      const membershipRepo = manager.getRepository(StaffMembership);
      const credentialRepo = manager.getRepository(ProfessionalCredential);
      const authRepo = manager.getRepository(AuthAccount);
      const identityRepo = manager.getRepository(Identity);
      const logRepo = manager.getRepository(IdentityMergeLog);

      // 1. Memberships
      const sourceMemberships = await membershipRepo.find({
        where: { identityId: sourceIdentityId },
      });

      let membershipsMoved = 0;
      let membershipsTerminated = 0;

      for (const membership of sourceMemberships) {
        const conflict = await membershipRepo.findOne({
          where: {
            identityId: targetIdentityId,
            structureId: membership.structureId,
            deletedAt: IsNull(),
          },
        });

        if (
          conflict &&
          conflict.status === MembershipStatus.ACTIVE &&
          membership.status === MembershipStatus.ACTIVE
        ) {
          membership.status = MembershipStatus.TERMINATED;
          membership.endDate = new Date();
          membership.terminationReason = 'IDENTITY_MERGED';
          membership.updatedBy = mergedBy;
          await membershipRepo.save(membership);
          membershipsTerminated++;
          continue;
        }

        if (conflict) {
          // Un membership non-actif existe déjà côté cible: terminer le source
          membership.status = MembershipStatus.TERMINATED;
          membership.terminationReason = 'IDENTITY_MERGED_DUPLICATE';
          membership.updatedBy = mergedBy;
          await membershipRepo.save(membership);
          membershipsTerminated++;
          continue;
        }

        membership.identityId = targetIdentityId;
        membership.updatedBy = mergedBy;
        await membershipRepo.save(membership);
        membershipsMoved++;
      }

      // 2. Credentials
      const sourceCredentials = await credentialRepo.find({
        where: { identityId: sourceIdentityId },
      });

      let credentialsMoved = 0;
      let credentialsSkipped = 0;

      for (const credential of sourceCredentials) {
        const conflict = await credentialRepo.findOne({
          where: {
            identityId: targetIdentityId,
            type: credential.type,
            country: credential.country,
            status: credential.status,
          },
        });

        if (conflict) {
          credentialsSkipped++;
          continue;
        }

        credential.identityId = targetIdentityId;
        credential.updatedBy = mergedBy;
        await credentialRepo.save(credential);
        credentialsMoved++;
      }

      // 3. Transfert des identifiants de l'Identity source vers la cible.
      //    Le schéma est mono-identifiant par type: on transfère ce que la
      //    cible ne possède pas, et on trace explicitement le reste comme
      //    "dropped" (jamais de perte silencieuse). Point 2.
      const transferred: IdentifierMergeEntry[] = [];
      const dropped: IdentifierMergeEntry[] = [];

      if (!target.email && source.email) {
        const value = source.email;
        source.email = undefined;
        await identityRepo.save(source); // libère la contrainte unique avant transfert
        target.email = value;
        transferred.push({ type: 'EMAIL', value, from: 'IDENTITY_SOURCE' });
      } else if (
        source.email &&
        target.email &&
        source.email.toLowerCase() !== target.email.toLowerCase()
      ) {
        dropped.push({
          type: 'EMAIL',
          value: source.email,
          from: 'IDENTITY_SOURCE',
        });
      }

      if (!target.phoneE164 && source.phoneE164) {
        const value = source.phoneE164;
        source.phoneE164 = undefined;
        if (source.phone === value) source.phone = undefined;
        await identityRepo.save(source);
        target.phoneE164 = value;
        target.phone = value;
        target.phoneVerified =
          target.phoneVerified || source.phoneVerified;
        transferred.push({ type: 'PHONE', value, from: 'IDENTITY_SOURCE' });
      } else if (
        source.phoneE164 &&
        target.phoneE164 &&
        source.phoneE164 !== target.phoneE164
      ) {
        dropped.push({
          type: 'PHONE',
          value: source.phoneE164,
          from: 'IDENTITY_SOURCE',
        });
      }

      await identityRepo.save(target);

      // 4. AuthAccount
      const sourceAuth = await authRepo.findOne({
        where: { identityId: sourceIdentityId },
      });
      const targetAuth = await authRepo.findOne({
        where: { identityId: targetIdentityId },
      });

      if (
        sourceAuth &&
        targetAuth &&
        authStrategy === IdentityMergeAuthStrategy.KEEP_TARGET
      ) {
        // Capturer puis supprimer la source AVANT d'écrire sur la cible :
        // évite toute collision d'index unique et toute violation du CHECK
        // (email OU téléphone requis).
        const srcEmail = sourceAuth.email;
        const srcPhone = sourceAuth.phoneE164;
        const srcPhoneVerified = sourceAuth.phoneVerified;
        await authRepo.remove(sourceAuth);

        if (!targetAuth.email && srcEmail) {
          targetAuth.email = srcEmail;
          transferred.push({ type: 'EMAIL', value: srcEmail, from: 'AUTH_SOURCE' });
        } else if (
          targetAuth.email &&
          srcEmail &&
          targetAuth.email.toLowerCase() !== srcEmail.toLowerCase()
        ) {
          dropped.push({ type: 'EMAIL', value: srcEmail, from: 'AUTH_SOURCE' });
        }

        if (!targetAuth.phoneE164 && srcPhone) {
          targetAuth.phoneE164 = srcPhone;
          targetAuth.phoneVerified = srcPhoneVerified || targetAuth.phoneVerified;
          transferred.push({ type: 'PHONE', value: srcPhone, from: 'AUTH_SOURCE' });
        } else if (
          targetAuth.phoneE164 &&
          srcPhone &&
          targetAuth.phoneE164 !== srcPhone
        ) {
          dropped.push({ type: 'PHONE', value: srcPhone, from: 'AUTH_SOURCE' });
        }

        await authRepo.save(targetAuth);
      } else if (sourceAuth && !targetAuth) {
        sourceAuth.identityId = targetIdentityId;
        await authRepo.save(sourceAuth);
      }

      // 5. Soft-delete de la source (public_id conservé pour ne pas être réutilisé)
      source.deletedAt = new Date();
      source.updatedBy = mergedBy;
      await identityRepo.save(source);

      // 6. Journal de fusion
      const log = logRepo.create({
        sourceIdentityId,
        targetIdentityId,
        mergedBy,
        reason,
        membershipsMoved,
        credentialsMoved,
        authStrategy,
        identifiersTransferred: transferred.length ? transferred : undefined,
        identifiersDropped: dropped.length ? dropped : undefined,
      });
      const savedLog = await logRepo.save(log);

      this.logger.log(
        `✅ Fusion identités: ${sourceIdentityId} → ${targetIdentityId} ` +
          `(memberships=${membershipsMoved}, terminations=${membershipsTerminated}, ` +
          `credentials=${credentialsMoved}, skipped=${credentialsSkipped})`,
      );

      return {
        logId: savedLog.id,
        membershipsMoved,
        membershipsTerminated,
        credentialsMoved,
        credentialsSkipped,
        authStrategy,
        identifiersTransferred: transferred,
        identifiersDropped: dropped,
      };
    });
  }
}
