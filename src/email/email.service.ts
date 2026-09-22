// src/email/email.service.ts
import {
  Injectable,
  InternalServerErrorException,
  BadRequestException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { EmailToken } from './email-token.entity';
import { UserService } from '../user/user.service';
import { ApprovalStatus } from '../user/user.entity';
import { Inject, forwardRef, Optional } from '@nestjs/common';
import { NotificationService } from '../notification/notification.service';
import * as nodemailer from 'nodemailer';
import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';

interface EmailOptions {
  to: string;
  subject: string;
  html?: string;
  text?: string;
  template?: string;
  context?: Record<string, any>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter?: nodemailer.Transporter;
  private templates: Map<string, handlebars.TemplateDelegate> = new Map();
  private readonly smtpFrom?: string;

  constructor(
    @InjectRepository(EmailToken)
    private readonly tokenRepo: Repository<EmailToken>,
    private readonly userService: UserService,
    private readonly config: ConfigService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService, // Optionnel pour éviter erreurs circulaires
    @Optional()
    @Inject(forwardRef(() => require('../staff/staff.service').StaffService))
    private readonly staffService?: any, // ✅ NOUVEAU : Pour emails staff (any pour éviter import circulaire)
  ) {
    // ✅ SANITIZE: Railway sometimes stores values with surrounding quotes ("value").
    // Strip matching outer quotes and trim values to avoid authentication issues.
    const stripOuterQuotes = (v?: any): string | undefined => {
      if (v === undefined || v === null) return undefined;
      let s = String(v).trim();
      if (s.length >= 2) {
        const first = s.charAt(0);
        const last = s.charAt(s.length - 1);
        if (
          (first === '"' && last === '"') ||
          (first === "'" && last === "'")
        ) {
          s = s.slice(1, -1);
        }
      }
      return s.trim();
    };

    const rawHost = stripOuterQuotes(this.config.get<any>('SMTP_HOST')) || '';
    const rawPort = stripOuterQuotes(this.config.get<any>('SMTP_PORT')) || '';
    const rawUser = stripOuterQuotes(this.config.get<any>('SMTP_USER')) || '';
    const rawPass = stripOuterQuotes(this.config.get<any>('SMTP_PASS')) || '';
    const rawFrom = stripOuterQuotes(this.config.get<any>('SMTP_FROM')) || '';

    this.smtpFrom =
      rawFrom ||
      rawUser ||
      this.config.get<string>('RESEND_FROM') ||
      this.config.get<string>('EMAIL_FROM') ||
      'MediQora <contact@mediqora.org>';

    // Utiliser le hostname tel quel (Railway résout le DNS correctement)
    const host = rawHost;
    const smtpPort = Number(rawPort || 0);
    const user = rawUser;
    const pass = rawPass;

    if (!host || !smtpPort || !user || !pass) {
      const missingVars = [];
      if (!host) missingVars.push('SMTP_HOST');
      if (!smtpPort) missingVars.push('SMTP_PORT');
      if (!user) missingVars.push('SMTP_USER');
      if (!pass) missingVars.push('SMTP_PASS');

      const errorMsg = `⚠️ SERVICE EMAIL DÉSACTIVÉ : Variables SMTP manquantes (${missingVars.join(', ')}). Vérifiez Railway !`;
      this.logger.warn(errorMsg);
      // Supprimé le throw pour permettre au Healthcheck de passer
      return;
    }

    // ✅ Check for placeholder values
    if (
      host.includes('example.com') ||
      user.includes('ton_user') ||
      pass.includes('mot_de_passe')
    ) {
      this.logger.warn(
        `⚠️ SERVICE EMAIL DÉSACTIVÉ : Configuration fictive détectée (Current host: ${host})`,
      );
      return;
    }

    const normalizedHost = host.trim();
    const normalizedUser = user.trim();
    const normalizedPass = pass.trim();

    if (normalizedHost && smtpPort === 465) {
      this.logger.log(
        `ℹ️ Configuration ${normalizedHost}:465 détectée - SSL actif`,
      );
    }

    this.transporter = nodemailer.createTransport({
      host: normalizedHost,
      port: smtpPort,
      secure: smtpPort === 465, // SSL pour le port 465
      auth: { user: normalizedUser, pass: normalizedPass },
      // ✅ SÉCURITÉ: Forcer IPv4 pour éviter l'erreur ENETUNREACH de Railway
      family: 4,
      connectionTimeout: 15000,
      greetingTimeout: 10000,
      tls: {
        // Essential for Hostinger to accept the SSL/TLS handshake
        servername: normalizedHost,
        minVersion: 'TLSv1.2',
        rejectUnauthorized:
          process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false',
      },
    } as any);

    const smtpVerifyEnv = this.config.get<any>('SMTP_VERIFY');
    // ✅ CRITIQUE: NE JAMAIS vérifier SMTP au démarrage en production
    // Le verify() timeout après 2min et bloque le healthcheck Railway
    const shouldVerify =
      smtpVerifyEnv &&
      String(smtpVerifyEnv).toLowerCase() === 'true' &&
      process.env.NODE_ENV !== 'production';

    if (shouldVerify && this.transporter) {
      this.transporter
        .verify()
        .then(() => {
          this.logger.log(
            `✅ SMTP connection verified (${normalizedHost}:${smtpPort})`,
          );
        })
        .catch((verifyError) => {
          const verifyMessage =
            verifyError instanceof Error
              ? verifyError.message
              : String(verifyError);
          this.logger.error(
            `❌ SMTP verification failed: ${verifyMessage}. Vérifiez SMTP_USER / SMTP_PASS (mot de passe d'application).`,
          );
        });
    } else if (shouldVerify && !this.transporter) {
      this.logger.warn(
        'ℹ️ SMTP verification skipped (Transporter not initialized).',
      );
    } else {
      this.logger.log(
        'ℹ️ SMTP verification skipped (production or SMTP_VERIFY not true).',
      );
    }

    this.logger.log(
      `✅ Email service initialized with SMTP_HOST: ${normalizedHost}:${smtpPort}`,
    );

    // ✅ Charger les templates Handlebars au démarrage
    this.loadTemplates();
  }

  /**
   * Charge tous les templates email Handlebars
   */
  private loadTemplates(): void {
    // ✅ CHASSEUR INFALLIBLE: Chercher les templates à tous les endroits possibles
    const possiblePaths = [
      path.join(process.cwd(), 'dist', 'email', 'templates'), // Railwa-v1
      path.join(process.cwd(), 'dist', 'src', 'email', 'templates'), // Railway-v2
      path.join(__dirname, 'templates'), // Standard NestJS
      path.join(process.cwd(), 'src', 'email', 'templates'), // Dev local
    ];

    let templatesDir = '';
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        templatesDir = p;
        this.logger.log(`🔍 Dossier templates trouvé à: ${p}`);
        break;
      }
    }

    if (!templatesDir) {
      this.logger.warn(
        `❌ AUCUN dossier templates trouvé ! (Chemins testés: ${possiblePaths.join(', ')})`,
      );
      return;
    }

    try {
      const templateFiles = [
        'verification-email.hbs',
        'password-reset.hbs',
        'welcome-email.hbs',
        // ✅ NOUVEAUX templates staff
        'staff-welcome.hbs',
        'staff-password-reset.hbs',
        'staff-password-changed.hbs',
        'staff-account-suspended.hbs',
        'staff-invitation.hbs',
      ];

      templateFiles.forEach((file) => {
        const templatePath = path.join(templatesDir, file);
        if (fs.existsSync(templatePath)) {
          const templateContent = fs.readFileSync(templatePath, 'utf-8');
          const compiled = handlebars.compile(templateContent);
          const templateName = file.replace('.hbs', '');
          this.templates.set(templateName, compiled);
          this.logger.log(`✅ Template chargé: ${templateName}`);
        } else {
          this.logger.warn(`⚠️ Template non trouvé: ${file}`);
        }
      });
    } catch (error) {
      this.logger.error('Erreur lors du chargement des templates:', error);
    }
  }

  /**
   * Rend un template avec les données fournies
   */
  private renderTemplate(
    templateName: string,
    context: Record<string, any>,
  ): string {
    const template = this.templates.get(templateName);
    if (!template) {
      this.logger.warn(
        `Template ${templateName} non trouvé, utilisation du fallback`,
      );
      return this.getFallbackTemplate(templateName, context);
    }
    return template(context);
  }

  /**
   * Template de secours si Handlebars échoue
   */
  private getFallbackTemplate(
    templateName: string,
    context: Record<string, any>,
  ): string {
    // Fallback simple pour assurer que l'email fonctionne toujours
    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1>MediQora</h1>
        <p>Contenu: ${JSON.stringify(context)}</p>
      </div>
    `;
  }

  /** Envoie un email générique */
  async sendEmail(options: EmailOptions): Promise<boolean> {
    let content = options.html || options.text || '';

    // Simple template replacement
    if (options.template && options.context) {
      Object.keys(options.context).forEach((key) => {
        const value = options.context![key];
        content = content.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
      });
    }

    const resendApiKey =
      this.config.get<string>('RESEND_API_KEY') || process.env.RESEND_API_KEY;
    const brevoApiKey =
      this.config.get<string>('BREVO_API_KEY') || process.env.BREVO_API_KEY;
    const fromAddress =
      this.smtpFrom ||
      this.config.get<string>('RESEND_FROM') ||
      this.config.get<string>('EMAIL_FROM') ||
      process.env.RESEND_FROM ||
      process.env.SMTP_FROM ||
      'MediQora <contact@mediqora.org>';
    const senderEmailMatch = fromAddress.match(/<([^>]+)>/);
    const senderEmail = senderEmailMatch?.[1] ?? fromAddress;
    const senderName =
      fromAddress
        .split('<')[0]
        ?.trim()
        .replace(/^['\"]|['\"]$/g, '') || 'MediQora';

    // 1. Priorité: RESEND (HTTP/443 - jamais bloqué par Railway)
    if (resendApiKey) {
      try {
        this.logger.debug(`Envoi via API Resend (HTTP) à ${options.to}`);
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [options.to],
            subject: options.subject,
            html: content,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          this.logger.warn(
            `⚠️ Resend a rejeté l'email (${res.status}): ${JSON.stringify(errData)} — tentative avec le provider suivant`,
          );
          // Fall through to next provider
        } else {
          this.logger.log(`✅ Email envoyé via Resend à ${options.to}`);
          return true;
        }
      } catch (resendErr) {
        this.logger.warn(
          `⚠️ Resend indisponible: ${resendErr instanceof Error ? resendErr.message : resendErr} — tentative avec le provider suivant`,
        );
      }
    }

    // 2. Alternative: BREVO (ex-Sendinblue, HTTP/443)
    if (brevoApiKey) {
      try {
        this.logger.debug(`Envoi via API Brevo (HTTP) à ${options.to}`);
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoApiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { name: senderName, email: senderEmail },
            to: [{ email: options.to }],
            subject: options.subject,
            htmlContent: content,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          this.logger.warn(
            `⚠️ Brevo a rejeté l'email (${res.status}): ${JSON.stringify(errData)} — tentative avec le provider suivant`,
          );
          // Fall through to SMTP
        } else {
          this.logger.log(`✅ Email envoyé via Brevo à ${options.to}`);
          return true;
        }
      } catch (brevoErr) {
        this.logger.warn(
          `⚠️ Brevo indisponible: ${brevoErr instanceof Error ? brevoErr.message : brevoErr} — tentative avec le provider suivant`,
        );
      }
    }

    // 3. Fallback: SMTP Legacy (Nodemailer - port 465/587 peut être bloqué sur Railway)
    if (!this.transporter) {
      this.logger.error(
        `❌ Impossible d'envoyer l'email à ${options.to}: aucun provider email configuré (RESEND_API_KEY, BREVO_API_KEY ou variables SMTP manquantes/invalides)`,
      );
      throw new InternalServerErrorException(
        "Échec de l'envoi de l'e-mail: aucun provider email disponible",
      );
    }

    try {
      this.logger.debug(
        `Envoi via SMTP Legacy à ${options.to} (attention: peut être bloqué par Railway)`,
      );
      await this.transporter.sendMail({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: content,
      });
      this.logger.log(`✅ Email envoyé via SMTP à ${options.to}`);
      return true;
    } catch (smtpErr) {
      this.logger.error(
        `❌ SMTP a échoué pour ${options.to}: ${smtpErr instanceof Error ? smtpErr.message : smtpErr}`,
      );
      throw new InternalServerErrorException("Échec de l'envoi de l'e-mail");
    }
  }

  /** Génère et stocke un token de vérification */
  async generateVerificationToken(userId: number): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 60); // 1h
    await this.tokenRepo.save({
      token: raw,
      user: { id: userId } as any,
      expiresAt: expires,
    });
    return raw;
  }

  /** Envoie l'email de vérification (création + envoi) */
  async sendVerificationEmail(email: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user) {
      // Pour sécurité, ne pas révéler si l'email existe
      return;
    }

    // Si déjà vérifié, ne pas renvoyer (géré par resendVerificationEmail)
    if (user.emailVerified) {
      return;
    }

    const token = await this.generateVerificationToken(user.id);
    // ✅ Utiliser l'URL du frontend pour la vérification
    const frontendUrl =
      this.config.get('FRONTEND_URL') || 'http://localhost:5173';
    const verificationUrl = `${frontendUrl}/verify-email?token=${token}`;

    // ✅ Utiliser le template Handlebars professionnel
    const htmlContent = this.renderTemplate('verification-email', {
      username: user.username || 'Utilisateur',
      email: user.email,
      verificationUrl,
      expiryHours: 1,
    });

    try {
      const emailSent = await this.sendEmail({
        to: user.email,
        subject: 'Vérifiez votre compte MediQora',
        html: htmlContent,
      });

      if (!emailSent) {
        this.logger.warn(
          `⚠️ Impossible d'envoyer l'e-mail de vérification à ${user.email} (aucun provider email actif)`,
        );
        return;
      }

      this.logger.log(`Email de vérification envoyé à ${user.email}`);

      // ✅ Notification : Email de vérification envoyé
      if (this.notificationService) {
        try {
          await this.notificationService.createNotification({
            userId: user.id,
            type: NotificationType.SYSTEM,
            priority: NotificationPriority.MEDIUM,
            title: 'Email de vérification envoyé',
            message:
              'Un email de vérification a été envoyé à votre adresse email.',
            data: { email: user.email },
          });
        } catch (notifError) {
          this.logger.warn('Erreur création notification:', notifError);
        }
      }
    } catch (err) {
      // Log error but do not throw to avoid blocking user flows when SMTP is
      // temporarily unavailable (dev machines, local misconfigurations).
      this.logger.error("Échec de l'envoi de l'e-mail:", err);
      // Optionally create a notification for operators
      if (this.notificationService) {
        try {
          await this.notificationService.createNotification({
            userId: user?.id,
            type: NotificationType.SYSTEM,
            priority: NotificationPriority.HIGH,
            title: 'Email non envoyé',
            message: `Échec envoi email de vérification à ${user?.email}`,
            data: { error: (err && (err as any).message) || String(err) },
          });
        } catch (notifErr) {
          this.logger.warn(
            'Erreur création notification après échec email:',
            notifErr,
          );
        }
      }
      return;
    }
  }

  async sendStructureRejectionEmail(
    email: string,
    context: {
      username?: string;
      structureName?: string;
      rejectionReason?: string;
    } = {},
  ): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user) {
      return;
    }

    const frontendUrl =
      this.config.get('FRONTEND_URL') || 'http://localhost:5173';
    const htmlContent = this.renderTemplate('structure-rejected', {
      username: context.username || user.username || 'Utilisateur',
      structureName: context.structureName || user.legalName || user.name || 'Votre structure',
      rejectionReason: context.rejectionReason,
      supportEmail: this.config.get('SUPPORT_EMAIL') || 'support@mediqora.org',
      appUrl: frontendUrl,
    });

    try {
      const emailSent = await this.sendEmail({
        to: user.email,
        subject: 'MediQora - décision concernant votre inscription',
        html: htmlContent,
      });

      if (!emailSent) {
        this.logger.warn(
          `⚠️ Impossible d'envoyer l'e-mail de rejet à ${user.email} (aucun provider email actif)`,
        );
        return;
      }

      this.logger.log(`Email de rejet envoyé à ${user.email}`);
    } catch (err) {
      this.logger.error("Échec de l'envoi de l'e-mail de rejet:", err);
    }
  }

  /** Réenvoie l'email de vérification si non vérifié */
  async resendVerificationEmail(email: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user) {
      throw new BadRequestException('Email non trouvé');
    }

    if (user.emailVerified) {
      throw new BadRequestException('Cet email est déjà vérifié');
    }

    // Réutiliser la méthode d'envoi
    await this.sendVerificationEmail(email);
  }

  /** Confirme l'e-mail à partir du token */
  async confirmEmail(token: string): Promise<void> {
    const record = await this.tokenRepo.findOne({
      where: { token },
      relations: ['user'],
    });
    if (!record || record.expiresAt < new Date()) {
      throw new BadRequestException('Token invalide ou expiré');
    }

    const userId = record.user.id;
    const userEmail = record.user.email;

    await this.userService.markEmailVerified(userId);
    await this.tokenRepo.delete(record.id);

    this.logger.log(`Email vérifié avec succès pour user ${userId}`);

    // ✅ Envoyer email de bienvenue après vérification
    try {
      const frontendUrl =
        this.config.get('FRONTEND_URL') || 'http://localhost:5173';
      const welcomeHtml = this.renderTemplate('welcome-email', {
        username: record.user.username || 'Utilisateur',
        email: userEmail,
        appUrl: frontendUrl,
      });

      const emailSent = await this.sendEmail({
        to: userEmail,
        subject: 'Bienvenue sur MediQora !',
        html: welcomeHtml,
      });

      if (emailSent) {
        this.logger.log(`Email de bienvenue envoyé à ${userEmail}`);
      }
    } catch (emailError) {
      this.logger.warn('Erreur envoi email de bienvenue:', emailError);
    }

    // ✅ Notification : Email vérifié
    if (this.notificationService) {
      try {
        await this.notificationService.createNotification({
          userId,
          type: NotificationType.EMAIL_VERIFIED,
          priority: NotificationPriority.HIGH,
          title: 'Email vérifié',
          message:
            'Votre adresse email a été vérifiée avec succès. Bienvenue sur MediQora !',
          data: { email: userEmail },
        });
      } catch (notifError) {
        this.logger.warn('Erreur création notification:', notifError);
      }
    }
  }

  /** Envoie l'email de réinitialisation de mot de passe */
  async sendPasswordResetEmail(
    email: string,
    resetToken: string,
  ): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user) {
      // Pour des raisons de sécurité, on ne révèle pas si l'email existe ou non
      return;
    }

    // ✅ Utiliser l'URL du frontend pour la réinitialisation
    const frontendUrl =
      this.config.get('FRONTEND_URL') || 'http://localhost:5173';
    const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;

    // ✅ Utiliser le template Handlebars professionnel
    const htmlContent = this.renderTemplate('password-reset', {
      username: user.username || 'Utilisateur',
      email: user.email,
      resetUrl,
      expiryHours: 1,
    });

    try {
      const emailSent = await this.sendEmail({
        to: email,
        subject: 'Réinitialisation de votre mot de passe - MediQora',
        html: htmlContent,
      });

      if (!emailSent) {
        this.logger.error(
          `⚠️ Impossible d'envoyer l'email reset à ${email} (aucun provider email actif)`,
        );
        return;
      }

      this.logger.log(`Email de réinitialisation envoyé à ${email}`);

      // ✅ Notification : Email de réinitialisation envoyé
      if (this.notificationService) {
        try {
          await this.notificationService.createNotification({
            userId: user.id,
            type: NotificationType.PASSWORD_RESET,
            priority: NotificationPriority.HIGH,
            title: 'Réinitialisation de mot de passe demandée',
            message:
              'Un email de réinitialisation de mot de passe a été envoyé à votre adresse email.',
            data: { email: user.email },
          });
        } catch (notifError) {
          this.logger.warn('Erreur création notification:', notifError);
        }
      }
    } catch (err) {
      // Log error but do not throw to keep password-reset endpoint idempotent and
      // avoid leaking or failing user flows when SMTP is down locally.
      this.logger.error(
        "Échec de l'envoi de l'e-mail de réinitialisation:",
        err,
      );
      if (this.notificationService) {
        try {
          await this.notificationService.createNotification({
            userId: user?.id,
            type: NotificationType.PASSWORD_RESET,
            priority: NotificationPriority.HIGH,
            title: 'Échec envoi email reset',
            message: `Échec envoi email reset pour ${user?.email}`,
            data: { error: (err && (err as any).message) || String(err) },
          });
        } catch (notifErr) {
          this.logger.warn(
            'Erreur création notification après échec email reset:',
            notifErr,
          );
        }
      }
      return;
    }
  }

  // ========================================
  // MÉTHODES STAFF (NOUVELLES - NE PAS TOUCHER AUX MÉTHODES USER CI-DESSUS)
  // ========================================

  /**
   * Envoie un email de bienvenue au staff avec mot de passe temporaire
   */
  async sendStaffWelcomeEmail(staff: any, tempPassword: string): Promise<void> {
    if (!staff.email) {
      this.logger.warn("Staff sans email, impossible d'envoyer le bienvenue");
      return;
    }

    const frontendUrl =
      this.config.get('FRONTEND_URL') || 'http://localhost:5173';
    const htmlContent = this.renderTemplate('staff-welcome', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      role: this.translateRole(staff.role),
      structureName: staff.user?.legalName || 'votre structure',
      tempPassword: tempPassword,
      loginUrl: `${frontendUrl}/login`,
      matricule: staff.matricule,
    });

    try {
      if (!this.transporter) return;

      await this.transporter.sendMail({
        from: this.smtpFrom || '',
        to: staff.email,
        subject: `Bienvenue dans l'équipe de ${staff.user?.legalName || 'MediQora'}`,
        html: htmlContent,
      });

      this.logger.log(`Email de bienvenue staff envoyé à ${staff.email}`);

      // ✅ Notification
      if (this.notificationService && staff.user) {
        try {
          await this.notificationService.createNotification({
            userId: staff.user.id,
            type: NotificationType.ACCOUNT_CREATED,
            priority: NotificationPriority.HIGH,
            title: "Bienvenue dans l'équipe",
            message: `Votre compte staff a été créé chez ${staff.user.legalName}. Consultez votre email pour vos identifiants.`,
            data: { email: staff.email, role: staff.role },
          });
        } catch (notifError) {
          this.logger.warn('Erreur notification staff welcome:', notifError);
        }
      }
    } catch (err) {
      this.logger.error('Échec envoi email bienvenue staff:', err);
      // Ne pas bloquer la création du staff
    }
  }

  /**
   * Envoie un email de réinitialisation de mot de passe pour staff
   */
  async sendStaffPasswordResetEmail(
    email: string,
    token: string,
  ): Promise<void> {
    if (!this.staffService) {
      this.logger.warn('StaffService non disponible pour reset email');
      return;
    }

    const staff = await this.staffService.findByEmail(email);
    if (!staff) {
      // Pour sécurité, ne pas révéler si l'email existe
      this.logger.warn(`Tentative reset pour staff inexistant: ${email}`);
      return;
    }

    // ✅ Utiliser l'URL du frontend pour la réinitialisation (même page pour USER et STAFF)
    const frontendUrl =
      this.config.get('FRONTEND_URL') || 'http://localhost:5173';
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;

    const htmlContent = this.renderTemplate('staff-password-reset', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      resetUrl,
      expiryHours: 1,
      structureName: staff.user?.legalName || 'votre structure',
    });

    try {
      if (!this.transporter) return;

      await this.transporter.sendMail({
        from: this.smtpFrom || '',
        to: email,
        subject: 'Réinitialisation de votre mot de passe - MediQora Staff',
        html: htmlContent,
      });

      this.logger.log(`Email réinitialisation staff envoyé à ${email}`);

      // ✅ Notification
      if (this.notificationService && staff.user) {
        try {
          await this.notificationService.createNotification({
            userId: staff.user.id,
            type: NotificationType.PASSWORD_RESET,
            priority: NotificationPriority.HIGH,
            title: 'Réinitialisation demandée',
            message:
              'Un email de réinitialisation a été envoyé à votre adresse.',
            data: { email: staff.email },
          });
        } catch (notifError) {
          this.logger.warn('Erreur notification staff reset:', notifError);
        }
      }
    } catch (err) {
      this.logger.error('Échec envoi email réinitialisation staff:', err);
      throw new InternalServerErrorException("Échec de l'envoi de l'e-mail");
    }
  }

  /**
   * Envoie un email de confirmation après changement de mot de passe
   */
  async sendStaffPasswordChangedEmail(staff: any): Promise<void> {
    if (!staff.email) return;

    const htmlContent = this.renderTemplate('staff-password-changed', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      structureName: staff.user?.legalName || 'votre structure',
      changeDate: new Date().toLocaleString('fr-FR', {
        dateStyle: 'long',
        timeStyle: 'short',
      }),
    });

    try {
      if (!this.transporter) return;

      await this.transporter.sendMail({
        from: this.smtpFrom || '',
        to: staff.email,
        subject: 'Votre mot de passe a été modifié - MediQora',
        html: htmlContent,
      });

      this.logger.log(`Email password changed staff envoyé à ${staff.email}`);
    } catch (err) {
      this.logger.error('Échec envoi email password changed staff:', err);
    }
  }

  /**
   * Envoie un email de suspension de compte
   */
  async sendStaffAccountSuspendedEmail(
    staff: any,
    reason?: string,
  ): Promise<void> {
    if (!staff.email) return;

    const htmlContent = this.renderTemplate('staff-account-suspended', {
      staffName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      email: staff.email,
      structureName: staff.user?.legalName || 'votre structure',
      reason: reason || 'Décision administrative',
      contactEmail: staff.user?.email || 'contact@mediqora.org',
    });

    try {
      if (!this.transporter) return;

      await this.transporter.sendMail({
        from: this.smtpFrom || '',
        to: staff.email,
        subject: 'Votre compte a été suspendu - MediQora',
        html: htmlContent,
      });

      this.logger.log(`Email suspension staff envoyé à ${staff.email}`);
    } catch (err) {
      this.logger.error('Échec envoi email suspension staff:', err);
    }
  }

  /**
   * 📧 Envoie un email d'invitation staff
   *
   * Utilisé lorsqu'un nouveau staff est invité à rejoindre une structure
   * @param email - Email du staff invité
   * @param invitationData - Données de l'invitation
   */
  async sendStaffInvitationEmail(
    email: string,
    invitationData: {
      inviteeName?: string;
      structureName: string;
      departmentName?: string;
      role: string;
      matricule?: string;
      invitedByName?: string;
      existingAccount: boolean;
      acceptanceLink: string;
      appLink: string;
      expirationDate: string;
      supportEmail?: string;
    },
  ): Promise<void> {
    if (!email) return;

    const htmlContent = this.renderTemplate('staff-invitation', {
      inviteeName: invitationData.inviteeName || 'Nouveau Staff',
      structureName: invitationData.structureName,
      departmentName: invitationData.departmentName || 'À définir',
      role: this.translateRole(invitationData.role),
      matricule: invitationData.matricule,
      invitedByName: invitationData.invitedByName || 'Administrateur',
      existingAccount: invitationData.existingAccount,
      acceptanceLink: invitationData.acceptanceLink,
      appLink: invitationData.appLink,
      expirationDate: invitationData.expirationDate,
      supportEmail: invitationData.supportEmail || 'contact@mediqora.org',
    });

    try {
      const emailSent = await this.sendEmail({
        to: email,
        subject: "📧 Invitation - Rejoins l'équipe MediQora",
        html: htmlContent,
      });

      if (!emailSent) {
        throw new Error('No email provider configured');
      }

      this.logger.log(`✅ Email d'invitation envoyé à ${email}`);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `❌ Échec envoi email d'invitation à ${email}. Error: ${errorMessage}`,
        err instanceof Error ? err.stack : '',
      );
      throw new Error(`Failed to send invitation email: ${errorMessage}`);
    }
  }

  /**
   * Traduction des rôles staff pour affichage dans les emails
   */
  private translateRole(role: string): string {
    const translations: Record<string, string> = {
      MEDECIN: 'Médecin',
      INFIRMIER: 'Infirmier(ère)',
      PHARMACIEN: 'Pharmacien(ne)',
      SECRETAIRE: 'Secrétaire',
      LABO: 'Technicien de laboratoire',
      ADMIN_LOCAL: 'Administrateur local',
      ADMIN_GLOBAL: 'Administrateur global',
      MEDECIN_SIMPLE: 'Médecin',
      MEDECIN_CHEF_SERVICE: 'Médecin Chef de Service',
      MEDECIN_SUPERVISEUR: 'Médecin Superviseur',
      MEDECIN_STAGIAIRE: 'Médecin Stagiaire',
      INFIRMIER_CHEF: 'Infirmier Chef',
      INFIRMIER_SUPERVISEUR: 'Infirmier Superviseur',
      INFIRMIER_SIMPLE: 'Infirmier',
      INFIRMIER_STAGIAIRE: 'Infirmier Stagiaire',
      LABORANTIN: 'Laborantin',
    };
    return translations[role] || role;
  }

  /**
   * 🧪 Teste la connexion SMTP et envoie un email de test
   */
  async testSmtpConnection(
    testEmail: string,
  ): Promise<{ message: string; success: boolean }> {
    try {
      this.logger.log(
        `🧪 Testing SMTP connection and sending test email to ${testEmail}...`,
      );

      if (!this.transporter) {
        throw new Error(
          'Email service not initialized: transporter is missing.',
        );
      }

      // Vérifier d'abord la connexion
      await this.transporter.verify();
      this.logger.log('✅ SMTP connection verified successfully');

      // Envoyer un email de test
      const result = await this.transporter.sendMail({
        from: this.smtpFrom || '',
        to: testEmail,
        subject: '🧪 Test Email - MediQora SMTP Configuration',
        html: `
          <html>
            <head><meta charset="UTF-8" /></head>
            <body style="font-family: Arial, sans-serif; padding: 20px;">
              <h2 style="color: #10b981;">✅ MediQora SMTP Configuration Test Successful</h2>
              <p>This is a test email to verify that your SMTP configuration is working correctly.</p>
              <p><strong>Test Details:</strong></p>
              <ul>
                <li>SMTP Host: ${this.config.get<string>('SMTP_HOST')}</li>
                <li>SMTP Port: ${this.config.get<number>('SMTP_PORT')}</li>
                <li>From Address: ${this.smtpFrom}</li>
                <li>Test Time: ${new Date().toLocaleString('fr-FR')}</li>
              </ul>
              <p>If you received this email, your SMTP configuration is working correctly.</p>
            </body>
          </html>
        `,
      });

      this.logger.log(
        `✅ Test email sent successfully to ${testEmail}. Message ID: ${result.messageId}`,
      );
      return {
        message: `✅ Test email sent successfully to ${testEmail}. SMTP is configured correctly.`,
        success: true,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `❌ SMTP test failed: ${errorMessage}`,
        error instanceof Error ? error.stack : '',
      );
      return {
        message: `❌ SMTP test failed: ${errorMessage}. Please verify your SMTP configuration in .env file.`,
        success: false,
      };
    }
  }
}
