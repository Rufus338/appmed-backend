import { AnalyticsCacheService } from './analytics-cache.service';

describe('AnalyticsCacheService — isolation tenant', () => {
  let cache: AnalyticsCacheService;

  beforeEach(() => {
    cache = new AnalyticsCacheService();
  });

  it('inclut toujours le tenant dans la clé', () => {
    const keyA = cache.buildKey(7, { metric: 'PATIENTS' });
    const keyB = cache.buildKey(8, { metric: 'PATIENTS' });

    expect(keyA).toContain('tenant:7');
    expect(keyB).toContain('tenant:8');
    expect(keyA).not.toBe(keyB);
  });

  it('ne peut pas retourner le résultat d’un autre hôpital', () => {
    const keyA = cache.buildKey(7, { metric: 'PATIENTS' });
    const keyB = cache.buildKey(8, { metric: 'PATIENTS' });

    cache.set(keyA, { value: 'A' });

    expect(cache.get(keyB)).toBeNull();
    expect(cache.get(keyA)).toEqual({ value: 'A' });
  });

  it('invalide uniquement les clés du tenant ciblé', () => {
    cache.set(cache.buildKey(7, { x: 1 }), 1);
    cache.set(cache.buildKey(7, { x: 2 }), 2);
    cache.set(cache.buildKey(8, { x: 1 }), 3);

    const removed = cache.invalidateTenant(7);

    expect(removed).toBe(2);
    expect(cache.keys().every((key) => key.includes('tenant:8'))).toBe(true);
  });

  it('expire les entrées (TTL)', () => {
    jest.useFakeTimers();
    const key = cache.buildKey(7, { x: 1 });
    cache.set(key, 'value', true);

    jest.advanceTimersByTime(61_000);

    expect(cache.get(key)).toBeNull();
    jest.useRealTimers();
  });
});
