/**
 * 🧪 Smoke test réel — Onboarding Staff (création directe + activation + rattachement)
 *
 * Exécute un parcours COMPLET contre la base configurée (colonnes, index uniques
 * partiels, transactions réelles), puis NETTOIE les données créées.
 *
 * ⚠️ Écrit en base. Protégé par RUN_STAFF_SMOKE=1.
 * Usage: RUN_STAFF_SMOKE=1 node .../ts-node ... src/scripts/smoke-test-staff-onboarding.ts
 */
import * as argon2 from 'argon2';
import { randomUUID, randomInt } from 'crypto';
import AppDataSource from '../data-source';
import { AuthAccount, AccountStatus } from '../auth/entities/auth-account.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership, OnboardingSource } from '../staff/entities/staff-membership.entity';
import { MembershipRole, StaffRole } from '../staff/entities/membership-role.entity';
import { User } from '../user/user.entity';
import { PhoneNormalizationService } from '../staff/services/phone-normalization.service';
import { IdentityResolverService } from '../staff/services/identity-resolver.service';
import { StaffOtpService } from '../staff/services/staff-otp.service';
import { StaffOnboardingService } from '../staff/services/staff-onboarding.service';
import { OnboardingChannel } from '../staff/dto/direct-create-staff.dto';

class InMemoryCache {
  private store = new Map<string, { value: unknown; expiresAt: number }>();
  async get<T>(key: string): Promise<T | undefined> {
    const e = this.store.get(key);
    if (!e) return undefined;
    if (Date.now() > e.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return e.value as T;
  }
  async set(key: string, value: unknown, ttl?: number) {
    this.store.set(key, { value, expiresAt: Date.now() + (ttl ?? 0) });
    return value;
  }
  async del(key: string) {
    this.store.delete(key);
  }
}

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(`❌ ${message}`);
  console.log(`✅ ${message}`);
}

async function main(): Promise<void> {
  if (process.env.RUN_STAFF_SMOKE !== '1') {
    console.error('Refusé: définir RUN_STAFF_SMOKE=1 pour exécuter ce smoke test.');
    process.exit(2);
  }

  await AppDataSource.initialize();
  const createdIdentityIds: string[] = [];
  const structureIds: string[] = [];

  try {
    const identityRepo = AppDataSource.getRepository(Identity);
    const authRepo = AppDataSource.getRepository(AuthAccount);
    const membershipRepo = AppDataSource.getRepository(StaffMembership);
    const roleRepo = AppDataSource.getRepository(MembershipRole);
    const userRepo = AppDataSource.getRepository(User);

    const phoneNormalization = new PhoneNormalizationService();
    const resolver = new IdentityResolverService(
      identityRepo,
      authRepo,
      phoneNormalization,
    );
    const cache = new InMemoryCache();
    const rateLimiter = { checkAndIncrement: async () => true } as any;
    const otpService = new StaffOtpService(cache as any, rateLimiter);
    const smsService = { send: async () => ({ delivered: true }) } as any;
    const redisStore = { create: async () => 'inv-smoke' } as any;

    const service = new StaffOnboardingService(
      identityRepo,
      authRepo,
      membershipRepo,
      roleRepo,
      userRepo,
      resolver,
      phoneNormalization,
      smsService,
      otpService,
      rateLimiter,
      redisStore,
      AppDataSource,
    );

    // 1. Structures de test (existantes en base)
    const structures: User[] = await userRepo
      .createQueryBuilder('u')
      .where('u.public_id IS NOT NULL')
      .select(['u.id', 'u.publicId'])
      .limit(2)
      .getMany();
    if (structures.length === 0) throw new Error('Aucune structure (User) en base');
    const primary = structures[0];
    if (!primary) throw new Error('Structure primaire introuvable');
    structureIds.push(primary.publicId);
    const secondary = structures[1];
    if (secondary) structureIds.push(secondary.publicId);

    const actor = {
      identityId: randomUUID(),
      membership: { id: 'smoke-admin', structureId: structureIds[0] } as any,
      roles: [StaffRole.ADMIN_HOPITAL],
    };

    // 2. Identifiants uniques de test
    const phoneE164 = `+2439${randomInt(1000000, 9999999)}`;
    const email = `smoke.${Date.now()}@example.test`;

    console.log(`\n▶️  Création directe (canal CODE) — phone=${phoneE164}`);

    const created = await service.createDirectStaff(
      {
        prenom: 'Test',
        nom: 'Smoke',
        phone: phoneE164,
        email,
        role: StaffRole.INFIRMIER_SIMPLE,
        onboardingChannel: OnboardingChannel.CODE,
      } as any,
      actor,
    );
    createdIdentityIds.push(created.identityId);
    assert(
      created.accountStatus === AccountStatus.PENDING_ACTIVATION,
      `Compte PENDING_ACTIVATION (statut=${created.accountStatus})`,
    );
    assert(Boolean(created.activation?.code), 'Code d’activation retourné (canal CODE)');

    // 3. Unicité: index partiels réellement appliqués ?
    const dupPhone = await authRepo.findOne({ where: { phoneE164 } });
    assert(Boolean(dupPhone), 'AuthAccount créé avec phone_e164');

    // 4. Activation réelle (OTP + mot de passe)
    const password = 'SmokePass123';
    const activated = await service.activateAccount({
      identifier: phoneE164,
      code: created.activation!.code!,
      password,
    });
    assert(activated.status === AccountStatus.ACTIVE, 'Compte activé (ACTIVE)');

    const account = await authRepo.findOne({ where: { phoneE164 } });
    assert(account?.status === AccountStatus.ACTIVE, 'AuthAccount.status = ACTIVE en base');
    assert(
      account ? await argon2.verify(account.passwordHash, password) : false,
      'Mot de passe (Argon2) vérifié',
    );

    const membership = await membershipRepo.findOne({
      where: { identityId: created.identityId },
    });
    assert(
      membership?.status === 'ACTIVE' &&
        membership?.onboardingSource === OnboardingSource.DIRECT_CREATED,
      'Membership ACTIVE + onboardingSource DIRECT_CREATED',
    );

    // 5. Login par identifiant téléphone
    const resolved = await resolver.findAuthAccountByIdentifier({ phoneE164 });
    assert(resolved?.identityId === created.identityId, 'Login: résolution par téléphone');

    // 6. Annuaire masqué
    const directory = await service.searchDirectory({ phone: phoneE164 }, actor);
    assert(directory.found === true, 'Annuaire: profil trouvé');
    assert(
      directory.profile?.maskedName === 'T*** S****',
      `Annuaire: nom masqué (${directory.profile?.maskedName})`,
    );
    assert(
      !JSON.stringify(directory).includes(email),
      'Annuaire: email non exposé',
    );

    // 7. Rattachement à une 2e structure (consentement OTP)
    if (structureIds[1]) {
      console.log('\n▶️  Rattachement à une 2e structure (consentement OTP)');
      const actor2 = { ...actor, membership: { id: 'smoke-admin-2', structureId: structureIds[1] } as any };
      const attach = await service.attachExistingStaff(
        {
          phone: phoneE164,
          role: StaffRole.INFIRMIER_SIMPLE,
          onboardingChannel: OnboardingChannel.CODE,
        } as any,
        actor2,
      );
      assert(
        attach.status === 'PENDING_ACTIVATION',
        'Rattachement créé PENDING_ACTIVATION',
      );
      const verify = await service.verifyAttachment({
        identifier: phoneE164,
        code: attach.activation.code!,
        structureId: structureIds[1],
      });
      assert(verify.status === 'ACTIVE', 'Rattachement validé → ACTIVE');
    } else {
      console.log('\n⚠️  Pas de 2e structure — test de rattachement ignoré');
    }

    console.log('\n🎉 Smoke test réussi.');
  } finally {
    // 8. Nettoyage complet
    console.log('\n🧹 Nettoyage des données de test…');
    for (const identityId of createdIdentityIds) {
      const memberships: Array<{ id: string }> = await AppDataSource.query(
        'SELECT id FROM staff_membership WHERE identity_id = $1',
        [identityId],
      );
      for (const m of memberships) {
        await AppDataSource.query('DELETE FROM membership_role WHERE membership_id = $1', [m.id]);
      }
      await AppDataSource.query('DELETE FROM staff_membership WHERE identity_id = $1', [identityId]);
      await AppDataSource.query('DELETE FROM auth_account WHERE identity_id = $1', [identityId]);
      await AppDataSource.query('DELETE FROM identity WHERE id = $1', [identityId]);
      const remaining = await AppDataSource.query(
        'SELECT COUNT(*)::int AS c FROM identity WHERE id = $1',
        [identityId],
      );
      assert(remaining[0].c === 0, `Identity ${identityId} supprimée`);
    }
    await AppDataSource.destroy();
  }
}

main().catch((error) => {
  console.error('❌ Smoke test échoué:', error);
  process.exit(1);
});
