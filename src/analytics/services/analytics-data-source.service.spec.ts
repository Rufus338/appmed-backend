import { AnalyticsDataSourceService } from './analytics-data-source.service';

describe('AnalyticsDataSourceService — palier 4', () => {
  let primary: any;
  let featureFlags: any;

  const build = (
    config: Record<string, string | undefined>,
    enabled = false,
  ) => {
    featureFlags = { isEnabled: jest.fn().mockReturnValue(enabled) };
    const configService = {
      get: jest.fn((key: string) => config[key]),
    } as any;
    return new AnalyticsDataSourceService(primary, configService, featureFlags);
  };

  beforeEach(() => {
    primary = { query: jest.fn().mockResolvedValue([{ value: 1 }]) };
  });

  it('reste sur l’OLTP quand le flag est désactivé', async () => {
    const service = build({ ANALYTICS_DB_URL: 'postgresql://x/y' }, false);

    await service.runQuery(7, 'SELECT 1', []);

    expect(primary.query).toHaveBeenCalledWith('SELECT 1', []);
    expect(service.isAvailable()).toBe(false);
  });

  it('replie sur l’OLTP si la configuration est absente', async () => {
    const service = build({}, true);

    const result = await service.runQuery(7, 'SELECT 1', []);

    expect(result).toEqual([{ value: 1 }]);
    expect(service.isAvailable()).toBe(false);
  });

  it('replie sur l’OLTP si le tenant est invalide (jamais de RLS sans contexte)', async () => {
    const service = build({ ANALYTICS_DB_URL: 'postgresql://x/y' }, true);

    await service.runQuery(0, 'SELECT 1', []);

    expect(primary.query).toHaveBeenCalledWith('SELECT 1', []);
  });

  it('lit la configuration discrète quand ANALYTICS_DB_URL est absent', () => {
    const service = build({
      ANALYTICS_DB_HOST: 'replica.interne',
      ANALYTICS_DB_PORT: '6432',
      ANALYTICS_DB_USER: 'mediqora_app',
      ANALYTICS_DB_NAME: 'mediqora',
      ANALYTICS_DB_SSL: 'require',
    });

    const config = service.readConfig();

    expect(config).toMatchObject({
      host: 'replica.interne',
      port: 6432,
      username: 'mediqora_app',
      database: 'mediqora',
      ssl: true,
    });
  });

  it('ne construit pas de réplica quand aucune configuration n’existe', () => {
    const service = build({});
    expect(service.readConfig()).toBeNull();
  });

  it('isAvailable exige à la fois le flag et une connexion établie', () => {
    const service = build({ ANALYTICS_DB_URL: 'postgresql://x/y' }, true);
    expect(service.isAvailable()).toBe(false);
  });
});
