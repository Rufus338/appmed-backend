import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class OpenAIService {
  private readonly logger = new Logger(OpenAIService.name);
  private openai: OpenAI;
  private model: string;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL', 'https://api.openai.com/v1');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-5-mini');

    if (!apiKey) {
      this.logger.warn('⚠️ OPENAI_API_KEY not found in environment variables. OpenAI features will be disabled.');
      this.logger.warn('   Le système utilisera le mode de secours basé sur des règles.');
    } else {
      this.logger.log(`✅ OpenAI configuré avec le modèle: ${this.model}`);
    }

    this.openai = new OpenAI({
      apiKey: apiKey || 'dummy-key',
      baseURL,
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
      const requestParams: any = {
        model: this.model,
        messages,
        temperature: options?.temperature ?? 0.7,
        max_tokens: options?.maxTokens ?? 2000,
      };

      if (options?.responseFormat) {
        requestParams.response_format = options.responseFormat;
      }

      const response = await this.openai.chat.completions.create(requestParams);

      return response.choices[0]?.message?.content || '';
    } catch (error) {
      this.logger.error('Error calling OpenAI API:', error);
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
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    return !!apiKey;
  }
}

