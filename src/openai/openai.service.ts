import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { describeAiError, resolveAiProviderConfig } from '../common/ai/ai-provider.config';

@Injectable()
export class OpenAIService {
  private readonly logger = new Logger(OpenAIService.name);
  private openai: OpenAI;
  private model: string;
  private provider: string;
  private baseURL: string;

  constructor(private configService: ConfigService) {
    const aiConfig = resolveAiProviderConfig(this.configService);
    this.model = aiConfig.model;
    this.provider = aiConfig.provider;
    this.baseURL = aiConfig.baseURL;

    if (!aiConfig.apiKey) {
      this.logger.warn('⚠️ Aucune clé API IA trouvée (OPENAI_API_KEY / AI_API_KEY / DEEPSEEK_API_KEY / GROQ_API_KEY). Les fonctionnalités IA seront désactivées.');
      this.logger.warn('   Le système utilisera le mode de secours basé sur des règles.');
    } else {
      this.logger.log(
        `✅ IA configurée: provider=${aiConfig.provider}, modèle=${aiConfig.model}`,
      );
      this.logger.log(`  - baseURL: ${aiConfig.baseURL}`);
    }

    this.openai = new OpenAI({
      apiKey: aiConfig.apiKey || 'dummy-key',
      baseURL: aiConfig.baseURL,
    });
  }

  async generateChatCompletion(
    messages: OpenAI.Chat.ChatCompletionMessageParam[],
    options?: {
      temperature?: number;
      maxTokens?: number;
      responseFormat?: { type: 'json_object' | 'text' };
    },
  ): Promise<string> {
    try {
      const isGpt5Model = /^gpt-5/i.test(this.model);
      const isReasoningModel =
        /reasoner|(^|[-_/])r1($|[-_/])|^o[134]/i.test(this.model);
      const requestParams: any = {
        model: this.model,
        messages,
      };

      if (isGpt5Model) {
        requestParams.max_completion_tokens = options?.maxTokens ?? 2000;
      } else {
        requestParams.max_tokens = options?.maxTokens ?? 2000;
      }

      if (!isGpt5Model && !isReasoningModel) {
        requestParams.temperature = options?.temperature ?? 0.7;
      }

      if (options?.responseFormat) {
        requestParams.response_format = options.responseFormat;
      }

      const response = await this.openai.chat.completions.create(requestParams);

      return response.choices[0]?.message?.content || '';
    } catch (error) {
      this.logger.error(
        `Erreur appel IA (${this.provider}/${this.model}, ${this.baseURL}): ${describeAiError(error)}`,
      );
      throw new Error('Failed to generate AI response');
    }
  }

  async generateStructuredAnalysis<T>(
    systemPrompt: string,
    userPrompt: string,
    schema?: string,
  ): Promise<T> {
    let systemContent = systemPrompt;
    
    if (schema) {
      systemContent += `\n\nRéponds UNIQUEMENT au format JSON suivant:\n${schema}`;
    }

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemContent },
      { role: 'user', content: userPrompt },
    ];

    const response = await this.generateChatCompletion(messages, {
      temperature: 0.3,
      maxTokens: 3000,
      responseFormat: { type: 'json_object' },
    });

    try {
      return JSON.parse(response) as T;
    } catch (error) {
      this.logger.error('Error parsing JSON response:', error);
      this.logger.error('Response was:', response);
      throw new Error('Failed to parse AI response as JSON');
    }
  }

  isAvailable(): boolean {
    return !!resolveAiProviderConfig(this.configService).apiKey;
  }
}

