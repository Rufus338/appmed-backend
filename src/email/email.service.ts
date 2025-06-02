// src/email/email.service.ts
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { EmailToken } from './email-token.entity';
import { UserService } from '../user/user.service';
import * as nodemailer from 'nodemailer';
import { randomBytes } from 'crypto';

@Injectable()
export class EmailService {
  private transporter: nodemailer.Transporter;

  constructor(
    @InjectRepository(EmailToken)
    private readonly tokenRepo: Repository<EmailToken>,
    private readonly userService: UserService,
    private readonly config: ConfigService,
  ) {
    const host = this.config.get<string>('SMTP_HOST');
    const port = this.config.get<number>('SMTP_PORT');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    if (!host || !port || !user || !pass) {
      throw new Error('Missing SMTP configuration');
    }
    this.transporter = nodemailer.createTransport({ host, port, auth: { user, pass } });
  }

  /** Génère et stocke un token de vérification */
  async generateVerificationToken(userId: number): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 60); // 1h
    await this.tokenRepo.save({ token: raw, user: { id: userId } as any, expiresAt: expires });
    return raw;
  }

  /** Envoie l'email de vérification (création + envoi) */
  async sendVerificationEmail(email: string): Promise<void> {
    const user = await this.userService.findByEmail(email);
    if (!user) return; // ou lever NotFound si vous préférez

    const token = await this.generateVerificationToken(user.id);
    const url = `${this.config.get('APP_URL')}/auth/verify?token=${token}`;

    try {
      await this.transporter.sendMail({
        to: user.email,
        subject: 'Vérifiez votre compte',
        html: `<p>Cliquez <a href="${url}">ici</a> pour vérifier votre email.</p>`,
      });
    } catch (err) {
      throw new InternalServerErrorException('Échec de l’envoi de l’e-mail');
    }
  }

  /** Confirme l’e-mail à partir du token */
  async confirmEmail(token: string): Promise<void> {
    const record = await this.tokenRepo.findOne({ where: { token }, relations: ['user'] });
    if (!record || record.expiresAt < new Date()) {
      throw new InternalServerErrorException('Token invalide ou expiré');
    }
    await this.userService.markEmailVerified(record.user.id);
    await this.tokenRepo.delete(record.id);
  }
}
