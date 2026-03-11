import { Process, Processor } from '@nestjs/bull';
import { Logger, Injectable } from '@nestjs/common';
import { Job } from 'bull';
import { EmailService } from '../../email/email.service';
import { NotificationJobData } from '../queue.service';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Processor('notification')
@Injectable()
export class NotificationProcessor {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private emailService: EmailService,
    private configService: ConfigService,
    private httpService: HttpService,
  ) {}

  @Process('send-notification')
  async handleNotification(job: Job<NotificationJobData>) {
    const { type, to, subject, content, metadata } = job.data;

    this.logger.log(`Processing notification job ${job.id}: ${type} to ${to}`);

    try {
      switch (type) {
        case 'email':
          await this.sendEmail(to, subject, content, metadata);
          break;

        case 'sms':
          await this.sendSMS(to, content, metadata);
          break;

        case 'push':
          await this.sendPushNotification(to, subject, content, metadata);
          break;

        default:
          throw new Error(`Unknown notification type: ${type}`);
      }

      await job.progress(100);

      return {
        success: true,
        type,
        to,
        sentAt: new Date(),
      };
    } catch (error) {
      this.logger.error(`Notification job ${job.id} failed:`, error);
      throw error;
    }
  }

  /**
   * Envoie un email
   */
  private async sendEmail(
    to: string,
    subject: string,
    content: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    const emailOptions: any = {
      to,
      subject,
      html: content,
    };

    if (metadata) {
      emailOptions.context = metadata;
    }

    await this.emailService.sendEmail(emailOptions);

    this.logger.log(`Email sent to ${to}`);
  }

  /**
   * Envoie un SMS via un provider externe
   */
  private async sendSMS(
    phoneNumber: string,
    message: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    const smsProvider = this.configService.get('SMS_PROVIDER');

    if (!smsProvider) {
      this.logger.warn('SMS provider not configured, skipping SMS');
      return;
    }

    try {
      // Exemple avec Twilio
      if (smsProvider === 'twilio') {
        const accountSid = this.configService.get('TWILIO_ACCOUNT_SID');
        const authToken = this.configService.get('TWILIO_AUTH_TOKEN');
        const fromNumber = this.configService.get('TWILIO_FROM_NUMBER');

        const auth = Buffer.from(`${accountSid}:${authToken}`).toString(
          'base64',
        );

        const response = await firstValueFrom(
          this.httpService.post(
            `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
            new URLSearchParams({
              From: fromNumber,
              To: phoneNumber,
              Body: message,
            }),
            {
              headers: {
                Authorization: `Basic ${auth}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
            },
          ),
        );

        this.logger.log(
          `SMS sent to ${phoneNumber} via Twilio: ${response.data.sid}`,
        );
      }

      // Ajouter d'autres providers ici (Nexmo, etc.)
    } catch (error) {
      this.logger.error(`Failed to send SMS to ${phoneNumber}:`, error);
      throw error;
    }
  }

  /**
   * Envoie une notification push
   */
  private async sendPushNotification(
    userId: string,
    title: string,
    body: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    const pushProvider = this.configService.get('PUSH_PROVIDER');

    if (!pushProvider) {
      this.logger.warn(
        'Push provider not configured, skipping push notification',
      );
      return;
    }

    try {
      // Exemple avec Firebase Cloud Messaging
      if (pushProvider === 'fcm') {
        const serverKey = this.configService.get('FCM_SERVER_KEY');

        // Récupérer le token FCM de l'utilisateur depuis la base de données
        // Pour cet exemple, on suppose qu'il est dans les metadata
        const fcmToken = metadata?.fcmToken;

        if (!fcmToken) {
          this.logger.warn(`No FCM token for user ${userId}`);
          return;
        }

        const response = await firstValueFrom(
          this.httpService.post(
            'https://fcm.googleapis.com/fcm/send',
            {
              to: fcmToken,
              notification: {
                title,
                body,
                icon: '/icon-192x192.png',
                badge: '/badge-72x72.png',
              },
              data: {
                ...metadata,
                userId,
                timestamp: new Date().toISOString(),
              },
            },
            {
              headers: {
                Authorization: `key=${serverKey}`,
                'Content-Type': 'application/json',
              },
            },
          ),
        );

        this.logger.log(
          `Push notification sent to user ${userId}: ${response.data.success}`,
        );
      }

      // Ajouter d'autres providers ici (OneSignal, etc.)
    } catch (error) {
      this.logger.error(
        `Failed to send push notification to ${userId}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Gère les notifications groupées
   */
  @Process('send-bulk-notification')
  async handleBulkNotification(
    job: Job<{
      type: 'email' | 'sms' | 'push';
      recipients: string[];
      subject: string;
      content: string;
      metadata?: Record<string, any>;
    }>,
  ) {
    const { type, recipients, subject, content, metadata } = job.data;

    this.logger.log(
      `Processing bulk notification job ${job.id}: ${type} to ${recipients.length} recipients`,
    );

    const results: Array<{ recipient: string; success: boolean }> = [];
    const errors: Array<{ recipient: string; error: string }> = [];

    for (let i = 0; i < recipients.length; i++) {
      const recipient = recipients[i];

      if (!recipient) {
        errors.push({ recipient: 'unknown', error: 'Recipient is undefined' });
        continue;
      }

      try {
        switch (type) {
          case 'email':
            await this.sendEmail(recipient, subject, content, metadata);
            break;
          case 'sms':
            await this.sendSMS(recipient, content, metadata);
            break;
          case 'push':
            await this.sendPushNotification(
              recipient,
              subject,
              content,
              metadata,
            );
            break;
        }

        results.push({ recipient, success: true });
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        errors.push({ recipient, error: errorMessage });
        this.logger.error(`Failed to send ${type} to ${recipient}:`, error);
      }

      // Mettre à jour la progression
      await job.progress(Math.round(((i + 1) / recipients.length) * 100));
    }

    return {
      total: recipients.length,
      successful: results.length,
      failed: errors.length,
      errors,
    };
  }
}
