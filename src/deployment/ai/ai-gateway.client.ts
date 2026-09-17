// src/deployment/ai/ai-gateway.client.ts
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import axios from 'axios';
import { Repository } from 'typeorm';
import { DeploymentService } from '../deployment.service';
import {
  AiUsageLog,
  AiUsageModule,
  AiUsageStatus,
} from '../entities/ai-usage-log.entity';

export interface AiGatewayCompletionRequest {
  model?: string | null;
  messages: Array<{ role: string; content: string }>;
  maxTokens?: number;
  temperature?: number;
  metadata?: Record<string, unknown>;
}

export interface AiGatewayCompletionResult {
  content: string;
  model: string | null;
  tokensUsed: number | null;
  requestId: string | null;
  raw?: unknown;
}

const DEFAULT_TIMEOUT_MS = 120000;

@Injectable()
export class AiGatewayClient {
  private readonly logger = new Logger(AiGatewayClient.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly deploymentService: DeploymentService,
    @InjectRepository(AiUsageLog)
    private readonly usageRepo: Repository<AiUsageLog>,
  ) {}

  getGatewayUrl(): string | null {
    const url = this.configService.get<string>('MEDIQORA_AI_GATEWAY_URL');
    if (!url || !url.trim()) {
      return null;
    }
    return url.trim().replace(/\/+$/, '');
  }

  private getCredential(): string | null {
    const credential = this.configService.get<string>(
      'MEDIQORA_AI_GATEWAY_CREDENTIAL',
    );
    return credential && credential.trim() ? credential.trim() : null;
  }

  getTimeoutMs(): number {
    const configured = Number(
      this.configService.get('MEDIQORA_AI_GATEWAY_TIMEOUT_MS') ??
        DEFAULT_TIMEOUT_MS,
    );
    return Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_TIMEOUT_MS;
  }

  isConfigured(): boolean {
    return Boolean(this.getGatewayUrl() && this.getCredential());
  }

  /**
   * Appelle l'AI Gateway MediQora avec le credential d'installation.
   * Aucune clé fournisseur (OpenAI, etc.) n'est présente localement.
   */
  async complete(
    request: AiGatewayCompletionRequest,
    context: { userId?: number | null; module?: AiUsageModule } = {},
  ): Promise<AiGatewayCompletionResult> {
    const gatewayUrl = this.getGatewayUrl();
    const credential = this.getCredential();
    if (!gatewayUrl || !credential) {
      throw new Error(
        "AI Gateway MediQora non configurée (MEDIQORA_AI_GATEWAY_URL / MEDIQORA_AI_GATEWAY_CREDENTIAL).",
      );
    }

    const profile = await this.deploymentService.getEffectiveProfile();
    const installationId = profile.installationId ?? null;
    if (!installationId) {
      throw new Error(
        "installation_id introuvable: impossible d'authentifier l'installation auprès de l'AI Gateway.",
      );
    }

    const module = context.module ?? AiUsageModule.IA_CONSULTATIONS;

    try {
      const response = await axios.post(
        `${gatewayUrl}/v1/completions`,
        request,
        {
          timeout: this.getTimeoutMs(),
          headers: {
            'content-type': 'application/json',
            'x-mediqora-installation-id': installationId,
            'x-mediqora-installation-credential': credential,
          },
        },
      );

      const data = (response.data ?? {}) as Record<string, unknown>;
      const result: AiGatewayCompletionResult = {
        content: this.extractContent(data),
        model: typeof data.model === 'string' ? data.model : null,
        tokensUsed:
          typeof data.tokensUsed === 'number' ? data.tokensUsed : null,
        requestId:
          typeof data.requestId === 'string'
            ? data.requestId
            : (response.headers?.['x-request-id'] as string | undefined) ?? null,
        raw: data,
      };

      await this.recordUsage({
        installationId,
        userId: context.userId ?? null,
        module,
        requestId: result.requestId,
        status: AiUsageStatus.SUCCESS,
        tokensUsed: result.tokensUsed,
      });

      return result;
    } catch (error) {
      await this.recordUsage({
        installationId,
        userId: context.userId ?? null,
        module,
        requestId: null,
        status: AiUsageStatus.ERROR,
        tokensUsed: null,
      });

      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        this.logger.warn(
          `AI Gateway a refusé la requête (status=${status ?? 'n/a'}): ${error.message}`,
        );
      } else {
        this.logger.error(
          `Erreur AI Gateway: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      throw error;
    }
  }

  async recordUsage(entry: {
    installationId: string | null;
    userId: number | null;
    module: AiUsageModule;
    requestId: string | null;
    status: AiUsageStatus;
    tokensUsed: number | null;
  }): Promise<void> {
    try {
      await this.usageRepo.save(
        this.usageRepo.create({
          installationId: entry.installationId,
          userId: entry.userId,
          module: entry.module,
          requestId: entry.requestId,
          status: entry.status,
          tokensUsed: entry.tokensUsed,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Échec d'enregistrement de l'usage IA: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private extractContent(data: Record<string, unknown>): string {
    if (typeof data.content === 'string') {
      return data.content;
    }
    const choices = data.choices;
    if (Array.isArray(choices) && choices.length > 0) {
      const first = choices[0] as Record<string, unknown> | undefined;
      const message = first?.message as Record<string, unknown> | undefined;
      if (message && typeof message.content === 'string') {
        return message.content;
      }
      if (first && typeof first.text === 'string') {
        return first.text;
      }
    }
    return '';
  }
}
