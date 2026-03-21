import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { ApiKey, DeveloperEnvironment } from '../entities/api-key.entity';
import { DeveloperAuditService } from './developer-audit.service';

@Injectable()
export class ApiKeysService {
  constructor(
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    private readonly configService: ConfigService,
    private readonly auditService: DeveloperAuditService,
  ) {}

  private getCurrentPepper(): string {
    return (
      this.configService.get<string>('DEVELOPER_KEYS_PEPPER_CURRENT') ||
      this.configService.get<string>('DEVELOPER_KEYS_PEPPER') ||
      'mediqora-default-pepper'
    );
  }

  private getAllPeppers(): string[] {
    const current = this.getCurrentPepper();
    const previous = this.configService.get<string>(
      'DEVELOPER_KEYS_PEPPER_PREVIOUS',
    );
    return Array.from(
      new Set(
        [current, previous, 'mediqora-default-pepper'].filter(
          Boolean,
        ) as string[],
      ),
    );
  }

  private safeEquals(a: string, b: string): boolean {
    const aBuffer = Buffer.from(a, 'utf8');
    const bBuffer = Buffer.from(b, 'utf8');
    if (aBuffer.length !== bBuffer.length) return false;
    return timingSafeEqual(aBuffer, bBuffer);
  }

  private hashWithPepper(value: string, pepper: string): string {
    return createHash('sha256').update(`${value}:${pepper}`).digest('hex');
  }

  private hashSecret(value: string): string {
    return `v2:${this.hashWithPepper(value, this.getCurrentPepper())}`;
  }

  private matchesHash(rawValue: string, storedHash: string): boolean {
    const peppers = this.getAllPeppers();
    const isVersioned = storedHash.startsWith('v2:');

    for (const pepper of peppers) {
      const candidate = isVersioned
        ? `v2:${this.hashWithPepper(rawValue, pepper)}`
        : this.hashWithPepper(rawValue, pepper);

      if (this.safeEquals(candidate, storedHash)) {
        return true;
      }
    }

    return false;
  }

  private buildCandidateHashes(rawValue: string): string[] {
    const peppers = this.getAllPeppers();
    const hashes: string[] = [];

    for (const pepper of peppers) {
      const base = this.hashWithPepper(rawValue, pepper);
      hashes.push(`v2:${base}`);
      hashes.push(base); // compat legacy
    }

    return Array.from(new Set(hashes));
  }

  private generateRawKey(environment: DeveloperEnvironment): string {
    const token = randomBytes(24).toString('hex');
    const prefix =
      environment === DeveloperEnvironment.PRODUCTION
        ? 'mediqora_live'
        : 'mediqora_test';
    return `${prefix}_${token}`;
  }

  async createKey(input: {
    name: string;
    scopes: string[];
    environment: DeveloperEnvironment;
    allowedIps?: string[];
    expiresAt?: Date;
    createdBy?: string;
  }) {
    const rawKey = this.generateRawKey(input.environment);
    const prefix = rawKey.slice(0, 18);
    const keyHash = this.hashSecret(rawKey);

    const row = this.apiKeyRepo.create({
      name: input.name,
      keyPrefix: prefix,
      keyHash,
      lastFour: rawKey.slice(-4),
      scopes: input.scopes,
      environment: input.environment,
      allowedIps: input.allowedIps,
      expiresAt: input.expiresAt,
      createdBy: input.createdBy,
    });

    const saved = await this.apiKeyRepo.save(row);
    await this.auditService.log({
      actorId: input.createdBy,
      action: 'developer.api_key.created',
      targetType: 'ApiKey',
      targetId: saved.id,
      metadata: {
        scopes: saved.scopes,
        environment: saved.environment,
      },
    });

    return {
      id: saved.id,
      key: rawKey,
      keyPrefix: saved.keyPrefix,
      lastFour: saved.lastFour,
      scopes: saved.scopes,
      environment: saved.environment,
      createdAt: saved.createdAt,
    };
  }

  async listKeys(): Promise<Array<Partial<ApiKey>>> {
    const rows = await this.apiKeyRepo.find({ order: { createdAt: 'DESC' } });
    return rows.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      lastFour: k.lastFour,
      scopes: k.scopes,
      environment: k.environment,
      isRevoked: k.isRevoked,
      allowedIps: k.allowedIps,
      expiresAt: k.expiresAt,
      lastUsedAt: k.lastUsedAt,
      usageCount: k.usageCount,
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
    }));
  }

  async revokeKey(id: string, actorId?: string): Promise<ApiKey> {
    const key = await this.apiKeyRepo.findOne({ where: { id } });
    if (!key) throw new NotFoundException('API key not found');

    key.isRevoked = true;
    key.revokedAt = new Date();
    const saved = await this.apiKeyRepo.save(key);

    await this.auditService.log({
      actorId,
      action: 'developer.api_key.revoked',
      targetType: 'ApiKey',
      targetId: id,
    });

    return saved;
  }

  async rotateKey(id: string, actorId?: string) {
    const current = await this.apiKeyRepo.findOne({ where: { id } });
    if (!current) throw new NotFoundException('API key not found');

    current.isRevoked = true;
    current.revokedAt = new Date();
    await this.apiKeyRepo.save(current);

    return this.createKey({
      name: `${current.name} (rotated)`,
      scopes: current.scopes,
      environment: current.environment,
      allowedIps: current.allowedIps,
      expiresAt: current.expiresAt,
      createdBy: actorId || current.createdBy,
    });
  }

  async validateKeyOrThrow(
    rawKey: string,
    requestIp?: string,
  ): Promise<ApiKey> {
    const candidateHashes = this.buildCandidateHashes(rawKey);
    const key = await this.apiKeyRepo
      .createQueryBuilder('apiKey')
      .where('apiKey.keyHash IN (:...hashes)', { hashes: candidateHashes })
      .getOne();

    if (!key || key.isRevoked) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (!this.matchesHash(rawKey, key.keyHash)) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (key.expiresAt && key.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Expired API key');
    }

    if (key.allowedIps && key.allowedIps.length > 0 && requestIp) {
      const allowed = key.allowedIps.includes(requestIp);
      if (!allowed) {
        throw new UnauthorizedException(
          'IP address not allowed for this API key',
        );
      }
    }

    const expectedCurrentHash = this.hashSecret(rawKey);
    if (!this.safeEquals(key.keyHash, expectedCurrentHash)) {
      key.keyHash = expectedCurrentHash;
      await this.apiKeyRepo.save(key);
    }

    return key;
  }

  async recordUsage(id: string): Promise<void> {
    await this.apiKeyRepo.increment({ id }, 'usageCount', 1);
    await this.apiKeyRepo.update(id, { lastUsedAt: new Date() });
  }
}
