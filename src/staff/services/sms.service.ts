import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHash } from 'crypto';

export interface SmsSendResult {
  delivered: boolean;
  providerMessageId?: string;
  reason?: string;
}

/**
 * 📱 SmsService
 *
 * Envoi de SMS transactionnels (OTP, codes d'activation). Transport pluggable
 * via variables d'environnement :
 * - `SMS_WEBHOOK_URL` : endpoint HTTP générique recevant { to, message }
 * - `SMS_API_KEY`     : clé Bearer/API optionnelle
 *
 * Si aucun transport n'est configuré, l'envoi est journalisé (jamais bloquant
 * pour le flux) et `delivered=false`. En production, préférer le canal CODE
 * (code communiqué en main propre) tant qu'aucun fournisseur n'est branché.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    return Boolean(
      this.configService.get<string>('SMS_WEBHOOK_URL') ||
        process.env.SMS_WEBHOOK_URL,
    );
  }

  /**
   * Ne JAMAIS logger le contenu du SMS (contient l'OTP).
   */
  async send(to: string, message: string): Promise<SmsSendResult> {
    const webhookUrl =
      this.configService.get<string>('SMS_WEBHOOK_URL') ||
      process.env.SMS_WEBHOOK_URL;

    if (!webhookUrl) {
      this.logger.warn(
        `Aucun transport SMS configuré — SMS non envoyé vers ${this.mask(to)}`,
      );
      return { delivered: false, reason: 'SMS_NOT_CONFIGURED' };
    }

    const apiKey =
      this.configService.get<string>('SMS_API_KEY') ||
      process.env.SMS_API_KEY;

    try {
      const response = await axios.post(
        webhookUrl,
        { to, message },
        {
          timeout: 10_000,
          headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
        },
      );

      const providerMessageId =
        response?.data?.id || response?.data?.messageId || undefined;

      this.logger.log(`✅ SMS envoyé vers ${this.mask(to)}`);
      return { delivered: true, providerMessageId };
    } catch (error) {
      this.logger.error(
        `❌ Échec envoi SMS vers ${this.mask(to)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return { delivered: false, reason: 'SMS_PROVIDER_ERROR' };
    }
  }

  /** Empreinte courte pour les logs */
  private mask(value: string): string {
    const hash = createHash('sha256').update(value).digest('hex').substring(0, 8);
    return `#${hash}`;
  }
}
