import { ConflictException } from '@nestjs/common';
import { IdentityResolverService } from './identity-resolver.service';

describe('IdentityResolverService (unicité du profil global)', () => {
  function makeService() {
    const identityRepo = {
      findOne: jest.fn(async ({ where }: any) =>
        where.phoneE164 ? { id: 'identity-phone' } : { id: 'identity-email' },
      ),
    };
    const authAccountRepo = { findOne: jest.fn().mockResolvedValue(null) };
    const phoneNormalization = {
      normalize: jest.fn((value: string) => value),
    };

    const service = new IdentityResolverService(
      identityRepo as any,
      authAccountRepo as any,
      phoneNormalization as any,
    );
    return { service };
  }

  it('rejette (CONFLICT) quand téléphone et email pointent vers deux profils différents', async () => {
    const { service } = makeService();

    await expect(
      service.assertNoCrossConflict({
        phoneE164: '+243976543210',
        email: 'staff@hopital.com',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('ne lève pas quand téléphone et email résolvent le même profil', async () => {
    const { service } = makeService();
    (service as any).identityRepo.findOne = jest
      .fn()
      .mockResolvedValue({ id: 'same-identity' });

    await expect(
      service.assertNoCrossConflict({
        phoneE164: '+243976543210',
        email: 'staff@hopital.com',
      }),
    ).resolves.toBeUndefined();
  });

  it('ne fait rien si un seul identifiant est fourni', async () => {
    const { service } = makeService();
    await expect(
      service.assertNoCrossConflict({ phoneE164: '+243976543210' }),
    ).resolves.toBeUndefined();
  });
});
