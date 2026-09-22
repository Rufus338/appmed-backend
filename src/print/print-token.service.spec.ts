import { UnauthorizedException } from '@nestjs/common';
import { PrintTokenService } from './print-token.service';

describe('PrintTokenService (sécurité)', () => {
  let service: PrintTokenService;

  beforeEach(() => {
    service = new PrintTokenService(undefined);
    delete process.env.PRINT_TOKEN_SINGLE_USE;
    delete process.env.PRINT_TOKEN_TTL_SECONDS;
  });

  afterEach(() => {
    delete process.env.PRINT_TOKEN_SINGLE_USE;
    delete process.env.PRINT_TOKEN_TTL_SECONDS;
  });

  it('crée un jeton imprévisible et le résout', async () => {
    const token = service.createToken('structure-1', 42);
    expect(token).toMatch(/^[0-9a-f]{48}$/);

    const resolved = await service.resolveToken(token);
    expect(resolved).toEqual({ structureId: 'structure-1', userId: 42 });
  });

  it('refuse un jeton inconnu ou absent', async () => {
    expect(await service.resolveToken('inconnu')).toBeNull();
    expect(await service.resolveToken(undefined)).toBeNull();
    await expect(service.requireToken('inconnu')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('ne consomme pas le jeton par défaut (comportement actuel préservé)', async () => {
    const token = service.createToken('structure-1', 1);
    await service.requireToken(token, false);
    const again = await service.resolveToken(token);
    expect(again).not.toBeNull();
  });

  it('consomme le jeton quand singleUse=true', async () => {
    const token = service.createToken('structure-1', 1);
    const first = await service.requireToken(token, true);
    expect(first).toEqual({ structureId: 'structure-1', userId: 1 });
    expect(await service.resolveToken(token)).toBeNull();
  });

  it('active l’usage unique via PRINT_TOKEN_SINGLE_USE (opt-in)', async () => {
    process.env.PRINT_TOKEN_SINGLE_USE = 'true';
    const token = service.createToken('structure-1', 1);

    await expect(service.requireToken(token)).resolves.toEqual({
      structureId: 'structure-1',
      userId: 1,
    });
    // Second usage refusé car le jeton a été consommé.
    await expect(service.requireToken(token)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
