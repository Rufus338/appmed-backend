import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { ValueTransformer } from 'typeorm';

@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly algorithm = 'aes-256-gcm';
  private readonly keyLength = 32; // 256 bits
  private readonly ivLength = 16; // 128 bits
  private readonly tagLength = 16; // 128 bits
  private readonly key: Buffer;

  constructor(private readonly configService: ConfigService) {
    const encryptionKey = this.configService.get<string>('ENCRYPTION_KEY');
    if (!encryptionKey) {
      throw new Error('ENCRYPTION_KEY must be set in environment variables');
    }

    // ✅ CRIT-03: Sel KDF depuis variable d'environnement (ne jamais coder en dur)
    // Générer avec: openssl rand -hex 32
    const encryptionSalt = this.configService.get<string>('ENCRYPTION_SALT');
    if (!encryptionSalt) {
      throw new Error('ENCRYPTION_SALT must be set in environment variables (generate with: openssl rand -hex 32)');
    }

    this.key = crypto.scryptSync(
      encryptionKey,
      encryptionSalt,
      this.keyLength,
    );
  }

  /**
   * Encrypts sensitive data with AES-256-GCM
   */
  encrypt(plaintext: string): string {
    try {
      if (!plaintext || plaintext.trim() === '') {
        return plaintext;
      }

      const iv = crypto.randomBytes(this.ivLength);
      const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);

      let encrypted = cipher.update(plaintext, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      const tag = cipher.getAuthTag();

      // Combine IV + encrypted data + auth tag
      const combined =
        iv.toString('hex') + ':' + encrypted + ':' + tag.toString('hex');

      return combined;
    } catch (error) {
      this.logger.error('Encryption failed', error);
      throw new Error('Encryption failed');
    }
  }

  /**
   * Decrypts data encrypted with AES-256-GCM
   */
  decrypt(encryptedData: string): string {
    try {
      if (!encryptedData || encryptedData.trim() === '') {
        return encryptedData;
      }

      const parts = encryptedData.split(':');
      if (parts.length !== 3) {
        throw new Error('Invalid encrypted data format');
      }

      const ivPart = parts[0];
      const encryptedPart = parts[1];
      const tagPart = parts[2];

      if (!ivPart || !encryptedPart || !tagPart) {
        throw new Error('Invalid encrypted data format: missing parts');
      }

      const iv = Buffer.from(ivPart, 'hex');
      const encrypted = encryptedPart;
      const tag = Buffer.from(tagPart, 'hex');

      const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
      decipher.setAuthTag(tag);

      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      this.logger.error('Decryption failed', error);
      throw new Error('Decryption failed');
    }
  }

  /**
   * Generates a secure hash for data integrity verification
   */
  generateHash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }
}

/**
 * TypeORM Value Transformer for automatic encryption/decryption
 */
export class EncryptionTransformer implements ValueTransformer {
  private static encryptionService: EncryptionService;

  static setEncryptionService(service: EncryptionService) {
    this.encryptionService = service;
  }

  to(value: any): any {
    if (!value) return value;

    if (typeof value === 'object') {
      return EncryptionTransformer.encryptionService.encrypt(
        JSON.stringify(value),
      );
    }

    return EncryptionTransformer.encryptionService.encrypt(String(value));
  }

  from(value: any): any {
    if (!value) return value;

    const decrypted = EncryptionTransformer.encryptionService.decrypt(value);

    try {
      return JSON.parse(decrypted);
    } catch {
      return decrypted;
    }
  }
}

/**
 * Decorator for encrypting sensitive fields
 */
export function Encrypted() {
  return function (target: any, propertyKey: string) {
    const transformer = new EncryptionTransformer();

    // Set TypeORM column metadata with transformer
    Reflect.defineMetadata(
      'design:column',
      {
        transformer,
      },
      target,
      propertyKey,
    );
  };
}
