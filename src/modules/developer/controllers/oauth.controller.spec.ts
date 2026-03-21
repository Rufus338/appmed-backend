import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { OauthController } from './oauth.controller';
import { ApplicationsService } from '../services/applications.service';

describe('OauthController', () => {
  let controller: OauthController;
  let applicationsService: any;

  beforeEach(() => {
    applicationsService = {
      issueAuthorizationCode: jest.fn(),
      exchangeAuthorizationCode: jest.fn(),
      createClientCredentialsToken: jest.fn(),
      introspectToken: jest.fn(),
    };

    controller = new OauthController(
      applicationsService as ApplicationsService,
    );
  });

  it('authorizeCode doit déléguer à issueAuthorizationCode', async () => {
    applicationsService.issueAuthorizationCode.mockResolvedValue({
      code: 'appmed_auth_123',
      codeType: 'authorization_code',
      expiresIn: 600,
    });

    const result = await controller.authorizeCode({
      clientId: 'app_test_1',
      clientSecret: 'secret',
      redirectUri: 'https://example.com/callback',
      scopes: ['patients.read'],
      state: 'abc',
    });

    expect(applicationsService.issueAuthorizationCode).toHaveBeenCalledTimes(1);
    expect(result.codeType).toBe('authorization_code');
  });

  it('token doit router grantType authorization_code', async () => {
    applicationsService.exchangeAuthorizationCode.mockResolvedValue({
      accessToken: 'appmed_oauth_abc',
      tokenType: 'Bearer',
      expiresIn: 3600,
    });

    const result = await controller.token({
      grantType: 'authorization_code',
      clientId: 'app_test_1',
      clientSecret: 'secret',
      code: 'appmed_auth_123',
      redirectUri: 'https://example.com/callback',
    });

    expect(applicationsService.exchangeAuthorizationCode).toHaveBeenCalledWith({
      clientId: 'app_test_1',
      clientSecret: 'secret',
      code: 'appmed_auth_123',
      redirectUri: 'https://example.com/callback',
    });
    expect(result.tokenType).toBe('Bearer');
  });

  it('token doit router grantType client_credentials', async () => {
    applicationsService.createClientCredentialsToken.mockResolvedValue({
      accessToken: 'appmed_oauth_xyz',
      tokenType: 'Bearer',
      expiresIn: 3600,
    });

    const result = await controller.token({
      grantType: 'client_credentials',
      clientId: 'app_test_1',
      clientSecret: 'secret',
      scopes: ['patients.read'],
    });

    expect(
      applicationsService.createClientCredentialsToken,
    ).toHaveBeenCalledWith({
      clientId: 'app_test_1',
      clientSecret: 'secret',
      scopes: ['patients.read'],
    });
    expect(result.tokenType).toBe('Bearer');
  });

  it('introspect doit déléguer au service', async () => {
    applicationsService.introspectToken.mockResolvedValue({ active: true });

    const result = await controller.introspect({ token: 'appmed_oauth_token' });

    expect(applicationsService.introspectToken).toHaveBeenCalledWith(
      'appmed_oauth_token',
    );
    expect(result).toEqual({ active: true });
  });
});
