import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import {
  Identity,
  StaffProfession,
} from '../../auth/entities/identity.entity';
import { PhoneNormalizationService } from './phone-normalization.service';

export type IdentityMatch = 'PHONE' | 'EMAIL' | null;

export interface ResolveIdentityInput {
  email?: string;
  phone?: string;
  phoneE164?: string;
  /** Pays par défaut pour normaliser un téléphone local (ex: User.country) */
  defaultCountry?: string;
}

export interface ResolveIdentityResult {
  identity: Identity | null;
  matchedBy: IdentityMatch;
  phoneE164?: string;
  email?: string;
}

export interface CreateMinimalIdentityInput {
  email?: string;
  phoneE164?: string;
  prenom?: string;
  nom?: string;
  postnom?: string;
  profession?: StaffProfession;
  phoneVerified?: boolean;
  createdBy?: string;
}

/**
 * 🆔 IdentityResolverService
 *
 * Garantit l'unicité du PROFIL global (`Identity`) à partir des identifiants
 * (email et/ou téléphone E.164), indépendamment de la structure (`User`).
 *
 * C'est la clé du multi-rattachement : un profil créé par l'hôpital A est
 * retrouvé par l'hôpital B via téléphone/email, et n'est JAMAIS dupliqué.
 */
@Injectable()
export class IdentityResolverService {
  private readonly logger = new Logger(IdentityResolverService.name);

  constructor(
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(AuthAccount)
    private readonly authAccountRepo: Repository<AuthAccount>,
    private readonly phoneNormalization: PhoneNormalizationService,
  ) {}

  normalizeEmail(email?: string): string | undefined {
    if (!email) return undefined;
    const normalized = email.toLowerCase().trim();
    return normalized.length > 0 ? normalized : undefined;
  }

  normalizePhone(
    input: ResolveIdentityInput,
  ): string | undefined {
    if (input.phoneE164) {
      return this.phoneNormalization.normalize(
        input.phoneE164,
        input.defaultCountry,
      );
    }
    if (input.phone) {
      return this.phoneNormalization.normalize(input.phone, input.defaultCountry);
    }
    return undefined;
  }

  /**
   * Recherche un profil existant par téléphone (prioritaire) puis email.
   * Ne crée rien.
   */
  async findExisting(
    input: ResolveIdentityInput,
  ): Promise<ResolveIdentityResult> {
    const phoneE164 = this.normalizePhone(input);
    const email = this.normalizeEmail(input.email);

    if (phoneE164) {
      const byPhone = await this.identityRepo.findOne({
        where: { phoneE164, deletedAt: IsNull() },
        relations: ['authAccount'],
      });
      if (byPhone) {
        return { identity: byPhone, matchedBy: 'PHONE', phoneE164, email };
      }
    }

    if (email) {
      const byEmail = await this.identityRepo.findOne({
        where: { email, deletedAt: IsNull() },
        relations: ['authAccount'],
      });
      if (byEmail) {
        return { identity: byEmail, matchedBy: 'EMAIL', phoneE164, email };
      }
    }

    return { identity: null, matchedBy: null, phoneE164, email };
  }

  /**
   * Recherche via AuthAccount (identifiant d'authentification), qui peut
   * exister sans que l'Identity ait les mêmes champs (cas legacy).
   */
  async findAuthAccountByIdentifier(input: {
    email?: string;
    phoneE164?: string;
    defaultCountry?: string;
  }): Promise<AuthAccount | null> {
    const phoneE164 = this.normalizePhone(input);
    const email = this.normalizeEmail(input.email);

    if (phoneE164) {
      const byPhone = await this.authAccountRepo.findOne({
        where: { phoneE164 },
        relations: ['identity'],
      });
      if (byPhone) return byPhone;
    }

    if (email) {
      const byEmail = await this.authAccountRepo.findOne({
        where: { email },
        relations: ['identity'],
      });
      if (byEmail) return byEmail;
    }

    return null;
  }

  /**
   * Détecte un conflit: le téléphone et l'email résolvent vers DEUX profils
   * différents. Nécessite une fusion manuelle (IdentityMergeService).
   */
  async assertNoCrossConflict(
    input: ResolveIdentityInput,
  ): Promise<void> {
    const phoneE164 = this.normalizePhone(input);
    const email = this.normalizeEmail(input.email);
    if (!phoneE164 || !email) return;

    const [byPhone, byEmail] = await Promise.all([
      this.identityRepo.findOne({
        where: { phoneE164, deletedAt: IsNull() },
        select: ['id'],
      }),
      this.identityRepo.findOne({
        where: { email, deletedAt: IsNull() },
        select: ['id'],
      }),
    ]);

    if (byPhone && byEmail && byPhone.id !== byEmail.id) {
      throw new ConflictException(
        `Conflit d'identité: le téléphone ${phoneE164} et l'email ${email} ` +
          `appartiennent à deux profils distincts. Une fusion manuelle ` +
          `administrateur est requise avant de continuer.`,
      );
    }
  }

  /**
   * Crée un profil minimal (sans doublon). À utiliser dans une transaction.
   */
  async createMinimalIdentity(
    input: CreateMinimalIdentityInput,
  ): Promise<Identity> {
    const identity = this.identityRepo.create({
      email: this.normalizeEmail(input.email),
      phoneE164: input.phoneE164,
      phone: input.phoneE164,
      phoneVerified: input.phoneVerified ?? false,
      prenom: input.prenom,
      nom: input.nom,
      postnom: input.postnom,
      profession: input.profession,
      createdBy: input.createdBy,
      dataProcessingConsent: true,
      consentGivenAt: new Date(),
    });

    const saved = await this.identityRepo.save(identity);
    this.logger.log(
      `✅ Identity minimale créée: ${saved.id} (phone=${input.phoneE164 ?? '-'}, email=${input.email ?? '-'})`,
    );
    return saved;
  }

  /**
   * Retrouve un profil ou en crée un (idempotent).
   */
  async findOrCreateMinimal(
    input: ResolveIdentityInput & CreateMinimalIdentityInput,
  ): Promise<{ identity: Identity; created: boolean }> {
    await this.assertNoCrossConflict(input);

    const existing = await this.findExisting(input);
    if (existing.identity) {
      return { identity: existing.identity, created: false };
    }

    const phoneE164 = existing.phoneE164 ?? input.phoneE164;
    const created = await this.createMinimalIdentity({
      ...input,
      email: existing.email ?? input.email,
      phoneE164,
    });
    return { identity: created, created: true };
  }
}
