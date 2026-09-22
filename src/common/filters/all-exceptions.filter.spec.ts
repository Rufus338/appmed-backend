import { BadRequestException, ArgumentsHost } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter (sécurité)', () => {
  const buildHost = () => {
    const response: any = {
      headersSent: false,
      status: jest.fn(),
      json: jest.fn(),
    };
    response.status.mockReturnValue(response);

    const request: any = {
      url: '/api/auth/login',
      method: 'POST',
      ip: '1.2.3.4',
      headers: {},
    };

    const host: ArgumentsHost = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as unknown as ArgumentsHost;

    return { host, response };
  };

  const buildFilter = (nodeEnv: 'production' | 'development') =>
    new AllExceptionsFilter({
      get: (key: string) => (key === 'NODE_ENV' ? nodeEnv : undefined),
    } as unknown as ConfigService);

  it('ne reflète jamais le DTO (target/value) d’une erreur de validation en production', () => {
    const { host, response } = buildHost();
    const filter = buildFilter('production');

    const validationErrors = [
      {
        property: 'password',
        constraints: { isStrongPassword: 'Le mot de passe est trop faible' },
        target: { email: 'user@example.com', password: 'SuperSecret123!' },
        value: 'SuperSecret123!',
      },
    ];

    filter.catch(new BadRequestException(validationErrors as any), host);

    expect(response.status).toHaveBeenCalledWith(400);
    const payload = response.json.mock.calls[0][0];

    expect(typeof payload.message).toBe('string');
    expect(payload.message).toContain('password');
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('SuperSecret123!');
    expect(serialized).not.toContain('"target"');
    expect(serialized).not.toContain('"value"');
  });

  it('masque les messages internes d’une erreur 500 en production', () => {
    const { host, response } = buildHost();
    const filter = buildFilter('production');

    filter.catch(
      new Error('connection to postgres://user:pwd@db:5432 failed'),
      host,
    );

    const payload = response.json.mock.calls[0][0];
    expect(payload.statusCode).toBe(500);
    expect(payload.message).toBe('Une erreur est survenue');
    expect(JSON.stringify(payload)).not.toContain('postgres://');
  });

  it('conserve un message explicite pour les erreurs 4xx légitimes', () => {
    const { host, response } = buildHost();
    const filter = buildFilter('production');

    filter.catch(new BadRequestException('Email déjà utilisé'), host);

    const payload = response.json.mock.calls[0][0];
    expect(payload.statusCode).toBe(400);
    expect(payload.message).toBe('Email déjà utilisé');
  });
});
