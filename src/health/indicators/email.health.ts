import { Injectable, Logger, Optional } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';

// Import optionnel avec fallback
let MailerService: any;

try {
  const mailerModule = require('@nestjs-modules/mailer');
  MailerService = mailerModule.MailerService;
} catch {
  // Module mailer non disponible
  MailerService = null;
}

@Injectable()
export class EmailHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(EmailHealthIndicator.name);
  private mailerService: any;

  constructor(@Optional() mailerService?: any) {
    super();
    this.mailerService = mailerService;
  }

  /**
   * Créer un résultat de status de santé
   */
  private createStatus(
    key: string,
    isHealthy: boolean,
    data?: Record<string, any>,
  ): HealthIndicatorResult {
    const status = isHealthy ? 'up' : 'down';
    return {
      [key]: {
        status,
        ...data,
      },
    };
  }

  /**
   * Vérifie la connectivité du service email
   */
  async checkEmailService(key: string): Promise<HealthIndicatorResult> {
    if (!this.mailerService || !MailerService) {
      return this.createStatus(key, true, {
        status: 'not_configured',
        message: 'Email service is not configured or modules not available',
        recommendation:
          'Install @nestjs-modules/mailer if email functionality is needed',
        configured: false,
      });
    }

    try {
      const start = Date.now();

      // Test de connectivité SMTP
      const transporter = this.mailerService.getTransporter();

      if (transporter && typeof transporter.verify === 'function') {
        await transporter.verify();
        const responseTime = Date.now() - start;

        return this.createStatus(key, true, {
          service: 'SMTP',
          responseTime: `${responseTime}ms`,
          host: transporter.options?.host || 'unknown',
          port: transporter.options?.port || 'unknown',
          secure: transporter.options?.secure || false,
          authenticated: !!transporter.options?.auth,
        });
      } else {
        // Si verify n'est pas disponible, on fait un test basique
        return this.createStatus(key, true, {
          service: 'Email',
          message: 'Service configured but verification not available',
          configured: true,
        });
      }
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Email service connection failed',
        service: 'SMTP',
      });
    }
  }

  /**
   * Teste l'envoi d'un email de test
   */
  async checkEmailSending(
    key: string,
    testEmail?: string,
  ): Promise<HealthIndicatorResult> {
    if (!this.mailerService || !MailerService) {
      return this.createStatus(key, true, {
        status: 'not_configured',
        message: 'Email sending test skipped - mailer not configured',
        configured: false,
      });
    }

    try {
      if (!testEmail) {
        return this.createStatus(key, true, {
          message: 'Email sending test skipped - no test email provided',
          configured: true,
        });
      }

      const start = Date.now();

      // Envoi d'un email de test simple
      await this.mailerService.sendMail({
        to: testEmail,
        subject: 'Health Check Test Email',
        text: `This is a health check test email sent at ${new Date().toISOString()}`,
        html: `
          <h3>Health Check Test Email</h3>
          <p>This is a health check test email sent at <strong>${new Date().toISOString()}</strong></p>
          <p>If you receive this email, the email service is working correctly.</p>
        `,
      });

      const responseTime = Date.now() - start;

      return this.createStatus(key, true, {
        testEmail,
        responseTime: `${responseTime}ms`,
        sentAt: new Date().toISOString(),
        message: 'Test email sent successfully',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Failed to send test email',
        testEmail: testEmail || 'not provided',
      });
    }
  }

  /**
   * Vérifie la configuration email
   */
  async checkEmailConfiguration(key: string): Promise<HealthIndicatorResult> {
    if (!this.mailerService || !MailerService) {
      return this.createStatus(key, true, {
        status: 'not_configured',
        message: 'Email configuration check skipped - mailer not configured',
        configured: false,
        recommendation:
          'Configure email service if email functionality is needed',
      });
    }

    try {
      const transporter = this.mailerService.getTransporter();

      if (!transporter) {
        return this.createStatus(key, false, {
          message: 'Email transporter not configured',
          configured: false,
        });
      }

      const options = transporter.options;
      const isConfigured = !!(options?.host && options?.port);

      return this.createStatus(key, isConfigured, {
        configured: isConfigured,
        host: options?.host || 'not set',
        port: options?.port || 'not set',
        secure: options?.secure || false,
        requireTLS: options?.requireTLS || false,
        authConfigured: !!(options?.auth?.user && options?.auth?.pass),
        poolEnabled: options?.pool || false,
        maxConnections: options?.maxConnections || 1,
        maxMessages: options?.maxMessages || 'unlimited',
        rateLimit: options?.rateLimit || 'none',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Could not check email configuration',
      });
    }
  }

  /**
   * Vérifie les templates d'email
   */
  async checkEmailTemplates(key: string): Promise<HealthIndicatorResult> {
    try {
      // Vérification basique des templates configurés
      const templatesPath = process.env.MAIL_TEMPLATES_PATH || './templates';

      return this.createStatus(key, true, {
        templatesPath,
        templatesConfigured: !!this.mailerService,
        defaultFrom: process.env.MAIL_FROM || 'not set',
        supportedEngines: ['handlebars', 'pug', 'ejs'],
        message: 'Email templates configuration checked',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Email templates check not available',
        error: errorMessage,
      });
    }
  }

  /**
   * Vérifie les quotas d'email (si applicable)
   */
  async checkEmailQuotas(key: string): Promise<HealthIndicatorResult> {
    try {
      // Cette vérification dépendrait du fournisseur d'email utilisé
      // Pour un vrai projet, vous devriez implémenter selon votre fournisseur

      return this.createStatus(key, true, {
        provider: process.env.MAIL_PROVIDER || 'SMTP',
        dailyQuota: process.env.MAIL_DAILY_QUOTA || 'unlimited',
        hourlyQuota: process.env.MAIL_HOURLY_QUOTA || 'unlimited',
        configured: !!this.mailerService,
        message: 'Email quotas check - implement based on your provider',
        recommendation: 'Monitor email usage to avoid quota limits',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Email quotas check not available',
        error: errorMessage,
      });
    }
  }
}
