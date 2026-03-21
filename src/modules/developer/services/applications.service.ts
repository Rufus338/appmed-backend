import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { DeveloperApplication } from '../entities/developer-application.entity';
import { DeveloperEnvironment } from '../entities/api-key.entity';
import { DeveloperAuditService } from './developer-audit.service';
import { DeveloperOAuthCode } from '../entities/developer-oauth-code.entity';
import { DeveloperAccessToken } from '../entities/developer-access-token.entity';
import { PrometheusMetricsService } from '../../../observability/prometheus-metrics.service';

@Injectable()
export class ApplicationsService {
  constructor(
    @InjectRepository(DeveloperApplication)
    private readonly appRepo: Repository<DeveloperApplication>,
    @InjectRepository(DeveloperOAuthCode)
    private readonly oauthCodeRepo: Repository<DeveloperOAuthCode>,
    @InjectRepository(DeveloperAccessToken)
    private readonly accessTokenRepo: Repository<DeveloperAccessToken>,
    private readonly configService: ConfigService,
    private readonly auditService: DeveloperAuditService,
    @Optional()
    private readonly prometheusMetrics?: PrometheusMetricsService,
  ) {}

  private getCurrentPepper(): string {
    return (
      this.configService.get<string>('OAUTH_APPS_PEPPER_CURRENT') ||
      this.configService.get<string>('OAUTH_APPS_PEPPER') ||
      'mediqora-oauth-default-pepper'
    );
  }

  private getAllPeppers(): string[] {
    const current = this.getCurrentPepper();
    const previous = this.configService.get<string>(
      'OAUTH_APPS_PEPPER_PREVIOUS',
    );
    return Array.from(
      new Set(
        [current, previous, 'mediqora-oauth-default-pepper'].filter(
          Boolean,
        ) as string[],
      ),
    );
  }

  private hashWithPepper(value: string, pepper: string): string {
    return createHash('sha256').update(`${value}:${pepper}`).digest('hex');
  }

  private hashSecret(value: string): string {
    return `v2:${this.hashWithPepper(value, this.getCurrentPepper())}`;
  }

  private matchesHash(rawValue: string, storedHash: string): boolean {
    const isVersioned = storedHash.startsWith('v2:');
    for (const pepper of this.getAllPeppers()) {
      const base = this.hashWithPepper(rawValue, pepper);
      const candidate = isVersioned ? `v2:${base}` : base;
      if (this.safeEquals(candidate, storedHash)) {
        return true;
      }
    }
    return false;
  }

  private buildCandidateHashes(rawValue: string): string[] {
    const hashes: string[] = [];
    for (const pepper of this.getAllPeppers()) {
      const base = this.hashWithPepper(rawValue, pepper);
      hashes.push(`v2:${base}`);
      hashes.push(base);
    }
    return Array.from(new Set(hashes));
  }

  private generateClientId(environment: DeveloperEnvironment): string {
    const prefix =
      environment === DeveloperEnvironment.PRODUCTION ? 'app_live' : 'app_test';
    return `${prefix}_${randomBytes(16).toString('hex')}`;
  }

  private generateClientSecret(): string {
    return `mediqora_secret_${randomBytes(32).toString('hex')}`;
  }

  private generateAuthorizationCode(): string {
    return `mediqora_auth_${randomBytes(24).toString('hex')}`;
  }

  private generateAccessToken(): string {
    return `mediqora_oauth_${randomBytes(32).toString('hex')}`;
  }

  private safeEquals(a: string, b: string): boolean {
    const aBuffer = Buffer.from(a, 'utf8');
    const bBuffer = Buffer.from(b, 'utf8');
    if (aBuffer.length !== bBuffer.length) return false;
    return timingSafeEqual(aBuffer, bBuffer);
  }

  private getConfiguredScopes(
    appScopes: string[],
    requestedScopes?: string[],
  ): string[] {
    if (!requestedScopes?.length) return appScopes;
    const requested = new Set(requestedScopes);
    const allowed = appScopes.filter((scope) => requested.has(scope));
    if (!allowed.length) {
      throw new BadRequestException(
        'No valid scope requested for this application',
      );
    }
    return allowed;
  }

  private async validateClient(
    clientId: string,
    clientSecret: string,
  ): Promise<DeveloperApplication> {
    const app = await this.appRepo.findOne({
      where: { clientId, isActive: true },
    });
    if (!app) {
      throw new UnauthorizedException('Invalid OAuth client');
    }

    if (!this.matchesHash(clientSecret, app.clientSecretHash)) {
      throw new UnauthorizedException('Invalid OAuth client credentials');
    }

    const currentHash = this.hashSecret(clientSecret);
    if (!this.safeEquals(app.clientSecretHash, currentHash)) {
      app.clientSecretHash = currentHash;
      await this.appRepo.save(app);
    }

    return app;
  }

  async createApplication(input: {
    name: string;
    description?: string;
    redirectUris: string[];
    scopes: string[];
    grantTypes: Array<'authorization_code' | 'client_credentials'>;
    environment: DeveloperEnvironment;
    createdBy?: string;
  }) {
    const clientId = this.generateClientId(input.environment);
    const clientSecret = this.generateClientSecret();

    const row = this.appRepo.create({
      name: input.name,
      description: input.description,
      clientId,
      clientSecretHash: this.hashSecret(clientSecret),
      redirectUris: input.redirectUris,
      scopes: input.scopes,
      grantTypes: input.grantTypes,
      environment: input.environment,
      createdBy: input.createdBy,
      isActive: true,
    });

    const saved = await this.appRepo.save(row);

    await this.auditService.log({
      actorId: input.createdBy,
      action: 'developer.application.created',
      targetType: 'DeveloperApplication',
      targetId: saved.id,
      metadata: { clientId: saved.clientId, scopes: saved.scopes },
    });

    return {
      ...saved,
      clientSecret,
    };
  }

  async listApplications(): Promise<DeveloperApplication[]> {
    return this.appRepo.find({ order: { createdAt: 'DESC' } });
  }

  async deactivateApplication(id: string): Promise<DeveloperApplication> {
    const app = await this.appRepo.findOne({ where: { id } });
    if (!app) throw new NotFoundException('Application not found');
    app.isActive = false;
    return this.appRepo.save(app);
  }

  async rotateClientSecret(id: string) {
    const app = await this.appRepo.findOne({ where: { id } });
    if (!app) throw new NotFoundException('Application not found');

    const clientSecret = this.generateClientSecret();
    app.clientSecretHash = this.hashSecret(clientSecret);
    await this.appRepo.save(app);

    return {
      id: app.id,
      clientId: app.clientId,
      clientSecret,
      rotatedAt: new Date().toISOString(),
    };
  }

  async issueAuthorizationCode(input: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    scopes?: string[];
    subjectId?: string;
    state?: string;
  }) {
    const app = await this.validateClient(input.clientId, input.clientSecret);

    if (!app.grantTypes.includes('authorization_code')) {
      throw new BadRequestException(
        'authorization_code grant is not allowed for this app',
      );
    }

    if (!app.redirectUris.includes(input.redirectUri)) {
      throw new BadRequestException(
        'redirect_uri is not whitelisted for this app',
      );
    }

    const code = this.generateAuthorizationCode();
    const codeHash = this.hashSecret(code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const scopes = this.getConfiguredScopes(app.scopes, input.scopes);

    const row = this.oauthCodeRepo.create({
      applicationId: app.id,
      codeHash,
      redirectUri: input.redirectUri,
      scopes,
      subjectId: input.subjectId,
      expiresAt,
    });

    await this.oauthCodeRepo.save(row);

    await this.auditService.log({
      action: 'developer.oauth.authorization_code.issued',
      targetType: 'DeveloperApplication',
      targetId: app.id,
      metadata: { clientId: app.clientId, scopes, state: input.state },
    });

    this.prometheusMetrics?.recordDeveloperOauthIssued({
      grantType: 'authorization_code',
      environment: app.environment,
      authSystem: 'oauth_client',
    });

    return {
      code,
      codeType: 'authorization_code',
      expiresIn: 600,
      redirectUri: input.redirectUri,
      state: input.state,
    };
  }

  async exchangeAuthorizationCode(input: {
    clientId: string;
    clientSecret: string;
    code: string;
    redirectUri: string;
  }) {
    const app = await this.validateClient(input.clientId, input.clientSecret);

    const codeHashes = this.buildCandidateHashes(input.code);
    const codeRow = await this.oauthCodeRepo
      .createQueryBuilder('code')
      .where('code.applicationId = :applicationId', { applicationId: app.id })
      .andWhere('code.codeHash IN (:...hashes)', { hashes: codeHashes })
      .getOne();

    if (!codeRow) {
      throw new UnauthorizedException('Invalid authorization code');
    }

    if (codeRow.usedAt) {
      throw new UnauthorizedException('Authorization code already consumed');
    }

    if (codeRow.redirectUri !== input.redirectUri) {
      throw new BadRequestException('redirect_uri mismatch');
    }

    if (codeRow.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Authorization code expired');
    }

    codeRow.usedAt = new Date();
    await this.oauthCodeRepo.save(codeRow);

    const token = this.generateAccessToken();
    const tokenHash = this.hashSecret(token);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    const tokenRow = this.accessTokenRepo.create({
      applicationId: app.id,
      tokenHash,
      grantType: 'authorization_code',
      scopes: codeRow.scopes,
      subjectId: codeRow.subjectId,
      environment: app.environment,
      expiresAt,
    });

    await this.accessTokenRepo.save(tokenRow);

    app.lastUsedAt = new Date();
    await this.appRepo.save(app);

    this.prometheusMetrics?.recordDeveloperOauthIssued({
      grantType: 'authorization_code_exchange',
      environment: app.environment,
      authSystem: 'oauth_client',
    });

    return {
      accessToken: token,
      tokenType: 'Bearer',
      expiresIn: 3600,
      scope: codeRow.scopes.join(' '),
    };
  }

  async createClientCredentialsToken(input: {
    clientId: string;
    clientSecret: string;
    scopes?: string[];
  }) {
    const app = await this.validateClient(input.clientId, input.clientSecret);

    if (!app.grantTypes.includes('client_credentials')) {
      throw new BadRequestException(
        'client_credentials grant is not allowed for this app',
      );
    }

    const scopes = this.getConfiguredScopes(app.scopes, input.scopes);
    const token = this.generateAccessToken();
    const tokenHash = this.hashSecret(token);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    const row = this.accessTokenRepo.create({
      applicationId: app.id,
      tokenHash,
      grantType: 'client_credentials',
      scopes,
      environment: app.environment,
      expiresAt,
    });

    await this.accessTokenRepo.save(row);

    app.lastUsedAt = new Date();
    await this.appRepo.save(app);

    this.prometheusMetrics?.recordDeveloperOauthIssued({
      grantType: 'client_credentials',
      environment: app.environment,
      authSystem: 'oauth_client',
    });

    return {
      accessToken: token,
      tokenType: 'Bearer',
      expiresIn: 3600,
      scope: scopes.join(' '),
    };
  }

  async introspectToken(token: string) {
    const tokenHashes = this.buildCandidateHashes(token);
    const row = await this.accessTokenRepo
      .createQueryBuilder('token')
      .where('token.tokenHash IN (:...hashes)', { hashes: tokenHashes })
      .getOne();

    if (!row) {
      return { active: false };
    }

    const app = await this.appRepo.findOne({
      where: { id: row.applicationId },
    });
    const expired = row.expiresAt.getTime() < Date.now();
    const active = !row.isRevoked && !expired && !!app?.isActive;

    return {
      active,
      clientId: app?.clientId,
      grantType: row.grantType,
      scope: row.scopes.join(' '),
      environment: row.environment,
      exp: Math.floor(row.expiresAt.getTime() / 1000),
      subjectId: row.subjectId,
    };
  }
}
