// src/ai-gateway/ai-gateway.service.ts
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import OpenAI from 'openai';
import { Repository } from 'typeorm';
import {
  InstallationAiStatus,
  InstallationRegistry,
  InstallationStatus,
} from '../license-authority/entities/installation-registry.entity';
import { credentialMatches } from '../license-authority/credential.util';
import {
  AiGatewayRequestLog,
  AiGatewayRequestStatus,
} from './entities/ai-gateway-request-log.entity';
import { resolveAiProviderConfig } from '../common/ai/ai-provider.config';

export interface AiCompletionRequest {
  model?: string | null;
  messages: Array<{ role: string; content: string }>;
  maxTokens?: number | null;
  temperature?: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface AiCompletionResponse {
  content: string;
  model: string;
  tokensUsed: number | null;
  requestId: string | null;
}

const DEFAULT_PRICE_PER_1K_TOKENS = 0;

@Injectable()
export class AiGatewayService {
  private readonly logger = new Logger(AiGatewayService.name);
  private client: OpenAI | null = null;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(InstallationRegistry)
    private readonly registryRepo: Repository<InstallationRegistry>,
    @InjectRepository(AiGatewayRequestLog)
    private readonly logRepo: Repository<AiGatewayRequestLog>,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  async complete(
    installationId: string | null,
    credential: string | null,
    request: AiCompletionRequest,
    context: { userId?: number | null; module?: string | null } = {},
  ): Promise<AiCompletionResponse> {
    if (!installationId || !credential) {
      throw new BadRequestException(
        'En-têtes x-mediqora-installation-id et x-mediqora-installation-credential requis.',
      );
    }
    if (!Array.isArray(request?.messages) || request.messages.length === 0) {
      throw new BadRequestException('messages requis.');
    }

    const installation = await this.authenticate(installationId, credential);
    await this.assertContractAllows(installation, context);

    const model = this.resolveModel(request.model);
    const startedAt = Date.now();

    try {
      const client = this.getClient();
      if (!client) {
        throw new ServiceUnavailableException(
          'AI Gateway: aucune clé fournisseur configurée côté cloud.',
        );
      }

      const isGpt5 = /^gpt-5/i.test(model);
      const params: Record<string, unknown> = {
        model,
        messages: request.messages,
      };

      const maxTokens = this.resolveMaxTokens(request.maxTokens);
      if (isGpt5) {
        if (maxTokens) {
          params.max_completion_tokens = maxTokens;
        }
      } else {
        params.temperature =
          typeof request.temperature === 'number' ? request.temperature : 0;
        if (maxTokens) {
          params.max_tokens = maxTokens;
        }
      }

      const completion: any = await client.chat.completions.create(
        params as any,
      );

      const content: string =
        completion?.choices?.[0]?.message?.content ?? '';
      const tokensUsed: number | null =
        typeof completion?.usage?.total_tokens === 'number'
          ? completion.usage.total_tokens
          : null;
      const requestId: string | null =
        typeof completion?.id === 'string' ? completion.id : null;

      await this.log({
        installationId,
        userId: context.userId ?? null,
        module: context.module ?? null,
        model,
        status: AiGatewayRequestStatus.SUCCESS,
        tokensUsed,
        latencyMs: Date.now() - startedAt,
        requestId,
        error: null,
      });

      return { content, model, tokensUsed, requestId };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      await this.log({
        installationId,
        userId: context.userId ?? null,
        module: context.module ?? null,
        model,
        status: AiGatewayRequestStatus.ERROR,
        tokensUsed: null,
        latencyMs: Date.now() - startedAt,
        requestId: null,
        error: this.describeError(error),
      });

      this.logger.error(
        `Échec requête IA (installation=${installationId}): ${this.describeError(error)}`,
      );
      throw new ServiceUnavailableException(
        'AI Gateway: échec de la génération IA.',
      );
    }
  }

  async getUsageSummary(query: {
    installationId?: string;
    days?: number;
  }) {
    const days = Math.min(365, Math.max(1, Number(query.days) || 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const qb = this.logRepo
      .createQueryBuilder('log')
      .select('log.installation_id', 'installationId')
      .addSelect('log.status', 'status')
      .addSelect('COUNT(*)', 'requests')
      .addSelect('COALESCE(SUM(log.tokens_used), 0)', 'tokens')
      .where('log.created_at >= :since', { since })
      .groupBy('log.installation_id')
      .addGroupBy('log.status')
      .orderBy('log.installation_id', 'ASC');

    if (query.installationId) {
      qb.andWhere('log.installation_id = :installationId', {
        installationId: query.installationId,
      });
    }

    const rows = await qb.getRawMany();
    return { days, rows };
  }

  async listRecentLogs(query: { installationId?: string; limit?: number }) {
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 50));
    return this.logRepo.find({
      where: query.installationId
        ? { installationId: query.installationId }
        : {},
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  private async authenticate(
    installationId: string,
    credential: string,
  ): Promise<InstallationRegistry> {
    const installation = await this.registryRepo.findOne({
      where: { installationId },
    });

    if (!installation) {
      throw new ForbiddenException('Installation inconnue.');
    }
    if (!credentialMatches(credential, installation.credentialHash)) {
      throw new ForbiddenException('Credential d’installation invalide.');
    }
    if (installation.status === InstallationStatus.REVOKED) {
      throw new ForbiddenException('Installation révoquée.');
    }
    if (installation.status === InstallationStatus.SUSPENDED) {
      throw new ForbiddenException('Installation suspendue.');
    }

    return installation;
  }

  private async assertContractAllows(
    installation: InstallationRegistry,
    context: { userId?: number | null; module?: string | null },
  ): Promise<void> {
    const now = new Date();

    const contractActive =
      installation.aiStatus === InstallationAiStatus.ACTIVE &&
      (!installation.aiExpiresAt || installation.aiExpiresAt.getTime() > now.getTime());

    if (!contractActive) {
      await this.log({
        installationId: installation.installationId,
        userId: context.userId ?? null,
        module: context.module ?? null,
        model: null,
        status: AiGatewayRequestStatus.DENIED,
        tokensUsed: null,
        latencyMs: 0,
        requestId: null,
        error: `Contrat IA ${installation.aiStatus}`,
      });
      throw new HttpException(
        `Service IA non actif (contrat ${installation.aiStatus}).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const usage = await this.getMonthlyAggregate(installation.installationId);

    const quotaExceeded =
      typeof installation.aiIncludedRequests === 'number' &&
      installation.aiIncludedRequests >= 0 &&
      usage.requests >= installation.aiIncludedRequests;

    const price = this.getPricePer1kTokens();
    const budget = this.toNumber(installation.aiMonthlyBudgetUsd);
    const budgetExceeded =
      budget !== null &&
      price > 0 &&
      (usage.tokens * price) / 1000 >= budget;

    if (
      (quotaExceeded || budgetExceeded) &&
      !installation.aiOverageAllowed
    ) {
      await this.log({
        installationId: installation.installationId,
        userId: context.userId ?? null,
        module: context.module ?? null,
        model: null,
        status: AiGatewayRequestStatus.DENIED,
        tokensUsed: null,
        latencyMs: 0,
        requestId: null,
        error: quotaExceeded ? 'quota_exceeded' : 'budget_exceeded',
      });
      throw new HttpException(
        quotaExceeded
          ? 'Quota IA mensuel atteint.'
          : 'Budget IA mensuel atteint.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async getMonthlyAggregate(
    installationId: string,
  ): Promise<{ requests: number; tokens: number }> {
    const start = new Date();
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);

    const raw = await this.logRepo
      .createQueryBuilder('log')
      .select('COUNT(*)', 'requests')
      .addSelect('COALESCE(SUM(log.tokens_used), 0)', 'tokens')
      .where('log.installation_id = :installationId', { installationId })
      .andWhere('log.status = :status', {
        status: AiGatewayRequestStatus.SUCCESS,
      })
      .andWhere('log.created_at >= :start', { start })
      .getRawOne<{ requests: string; tokens: string }>();

    return {
      requests: Number(raw?.requests ?? 0),
      tokens: Number(raw?.tokens ?? 0),
    };
  }

  private async log(entry: {
    installationId: string;
    userId: number | null;
    module: string | null;
    model: string | null;
    status: AiGatewayRequestStatus;
    tokensUsed: number | null;
    latencyMs: number;
    requestId: string | null;
    error: string | null;
  }): Promise<void> {
    try {
      await this.logRepo.save(this.logRepo.create(entry));
    } catch (error) {
      this.logger.warn(
        `Échec d'écriture du journal AI Gateway: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private resolveModel(requested?: string | null): string {
    const forced = this.configService.get<string>('AI_GATEWAY_FORCE_MODEL');
    if (forced && forced.trim()) {
      return forced.trim();
    }

    const candidates = [
      requested,
      this.configService.get<string>('AI_GATEWAY_DEFAULT_MODEL'),
      resolveAiProviderConfig(this.configService).model,
    ];

    for (const candidate of candidates) {
      if (candidate && String(candidate).trim()) {
        return String(candidate).trim();
      }
    }

    return 'gpt-5-mini';
  }

  private resolveMaxTokens(requested?: number | null): number | null {
    if (typeof requested === 'number' && Number.isFinite(requested) && requested > 0) {
      return Math.trunc(requested);
    }
    const configured = Number(
      this.configService.get('AI_GATEWAY_MAX_TOKENS') ?? 0,
    );
    return Number.isFinite(configured) && configured > 0
      ? Math.trunc(configured)
      : null;
  }

  private getPricePer1kTokens(): number {
    const configured = Number(
      this.configService.get('AI_GATEWAY_USD_PER_1K_TOKENS') ??
        DEFAULT_PRICE_PER_1K_TOKENS,
    );
    return Number.isFinite(configured) && configured >= 0 ? configured : 0;
  }

  private getApiKey(): string | null {
    const key =
      this.configService.get<string>('AI_GATEWAY_OPENAI_API_KEY') ||
      resolveAiProviderConfig(this.configService).apiKey;
    return key && key.trim() ? key.trim() : null;
  }

  private getClient(): OpenAI | null {
    if (this.client) {
      return this.client;
    }

    const apiKey = this.getApiKey();
    if (!apiKey) {
      return null;
    }

    const baseURL =
      this.configService.get<string>('AI_GATEWAY_OPENAI_BASE_URL') ||
      resolveAiProviderConfig(this.configService).baseURL;

    this.client = new OpenAI({ apiKey, baseURL });
    return this.client;
  }

  private describeError(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    return message.slice(0, 300);
  }

  private toNumber(value: unknown): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
