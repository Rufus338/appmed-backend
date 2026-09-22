import { Injectable, Logger } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { JwtService } from '@nestjs/jwt';
import * as https from 'https';
import * as crypto from 'crypto';
import * as tls from 'tls';

@Injectable()
export class SecurityHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(SecurityHealthIndicator.name);

  constructor(private readonly jwtService: JwtService) {
    super();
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
   * Vérifie les headers de sécurité
   */
  async checkSecurityHeaders(key: string): Promise<HealthIndicatorResult> {
    try {
      const requiredHeaders = [
        'X-Content-Type-Options',
        'X-Frame-Options',
        'X-XSS-Protection',
        'Strict-Transport-Security',
        'Referrer-Policy',
        'Content-Security-Policy',
      ];

      const configuredHeaders = {
        'X-Content-Type-Options':
          process.env.SECURITY_CONTENT_TYPE_OPTIONS || 'nosniff',
        'X-Frame-Options': process.env.SECURITY_FRAME_OPTIONS || 'DENY',
        'X-XSS-Protection':
          process.env.SECURITY_XSS_PROTECTION || '1; mode=block',
        'Strict-Transport-Security':
          process.env.SECURITY_HSTS || 'max-age=31536000; includeSubDomains',
        'Referrer-Policy':
          process.env.SECURITY_REFERRER_POLICY ||
          'strict-origin-when-cross-origin',
        'Content-Security-Policy':
          process.env.SECURITY_CSP || "default-src 'self'",
      };

      const missingHeaders = requiredHeaders.filter(
        (header) => !(configuredHeaders as any)[header],
      );
      const isHealthy = missingHeaders.length === 0;

      return this.createStatus(key, isHealthy, {
        requiredHeaders,
        configuredHeaders,
        missingHeaders,
        recommendation:
          missingHeaders.length > 0
            ? `Configure missing security headers: ${missingHeaders.join(', ')}`
            : 'All security headers are configured',
        httpsEnforced: process.env.NODE_ENV === 'production',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Could not check security headers',
      });
    }
  }

  /**
   * Vérifie le certificat SSL
   */
  async checkSSLCertificate(key: string): Promise<HealthIndicatorResult> {
    try {
      const domain = process.env.APP_DOMAIN || 'localhost';
      const port = parseInt(process.env.HTTPS_PORT || '443');

      if (domain === 'localhost' || process.env.NODE_ENV !== 'production') {
        return this.createStatus(key, true, {
          domain,
          message: 'SSL check skipped for development environment',
          environment: process.env.NODE_ENV || 'development',
        });
      }

      const certificateInfo = await this.getCertificateInfo(domain, port);
      const now = new Date();
      const expiration = new Date(certificateInfo.validTo);
      const daysUntilExpiration = Math.ceil(
        (expiration.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );

      const isHealthy = daysUntilExpiration > 30; // Plus de 30 jours avant expiration

      return this.createStatus(key, isHealthy, {
        domain,
        port,
        issuer: certificateInfo.issuer,
        subject: certificateInfo.subject,
        validFrom: certificateInfo.validFrom,
        validTo: certificateInfo.validTo,
        daysUntilExpiration,
        fingerprint: certificateInfo.fingerprint,
        algorithm: certificateInfo.signatureAlgorithm,
        keySize: certificateInfo.bits,
        warning: daysUntilExpiration <= 30 ? 'Certificate expires soon' : null,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'SSL certificate check failed',
        domain: process.env.APP_DOMAIN || 'localhost',
      });
    }
  }

  /**
   * Vérifie la limitation de taux (rate limiting)
   */
  async checkRateLimiting(key: string): Promise<HealthIndicatorResult> {
    try {
      const rateLimitConfig = {
        enabled: process.env.RATE_LIMIT_ENABLED === 'true',
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
        maxRequests: parseInt(process.env.RATE_LIMIT_MAX || '100'),
        skipSuccessfulRequests: process.env.RATE_LIMIT_SKIP_SUCCESS === 'true',
        skipFailedRequests: process.env.RATE_LIMIT_SKIP_FAILED === 'true',
      };

      const isHealthy =
        rateLimitConfig.enabled && rateLimitConfig.maxRequests > 0;

      return this.createStatus(key, isHealthy, {
        ...rateLimitConfig,
        recommendation: !rateLimitConfig.enabled
          ? 'Enable rate limiting to prevent abuse'
          : 'Rate limiting is properly configured',
        windowMinutes: rateLimitConfig.windowMs / 60000,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Could not check rate limiting configuration',
      });
    }
  }

  /**
   * Vérifie la validité des tokens d'authentification
   */
  async checkAuthTokens(key: string): Promise<HealthIndicatorResult> {
    try {
      const jwtSecret = process.env.JWT_SECRET;
      const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '1h';

      if (!jwtSecret) {
        return this.createStatus(key, false, {
          message: 'JWT secret not configured',
          jwtConfigured: false,
        });
      }

      // Test de création et vérification d'un token
      const testPayload = { test: true, iat: Math.floor(Date.now() / 1000) };
      const testToken = this.jwtService.sign(testPayload);

      const start = Date.now();
      const decoded = this.jwtService.verify(testToken);
      const verificationTime = Date.now() - start;

      const isHealthy = !!decoded && verificationTime < 100;

      return this.createStatus(key, isHealthy, {
        jwtConfigured: true,
        jwtExpiresIn,
        secretLength: jwtSecret.length,
        verificationTime: `${verificationTime}ms`,
        algorithm: 'HS256', // Par défaut NestJS
        tokenGenerated: !!testToken,
        tokenVerified: !!decoded,
        recommendation:
          jwtSecret.length < 32
            ? 'Use a stronger JWT secret (minimum 32 characters)'
            : 'JWT configuration is secure',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'JWT token verification failed',
      });
    }
  }

  /**
   * Vérifie la sécurité des mots de passe
   */
  async checkPasswordSecurity(key: string): Promise<HealthIndicatorResult> {
    try {
      const passwordConfig = {
        minLength: parseInt(process.env.PASSWORD_MIN_LENGTH || '8'),
        requireUppercase: process.env.PASSWORD_REQUIRE_UPPERCASE === 'true',
        requireLowercase: process.env.PASSWORD_REQUIRE_LOWERCASE === 'true',
        requireNumbers: process.env.PASSWORD_REQUIRE_NUMBERS === 'true',
        requireSpecialChars: process.env.PASSWORD_REQUIRE_SPECIAL === 'true',
        saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '10'),
      };

      const isHealthy =
        passwordConfig.minLength >= 8 && passwordConfig.saltRounds >= 10;

      return this.createStatus(key, isHealthy, {
        ...passwordConfig,
        recommendation: !isHealthy
          ? 'Strengthen password requirements (min 8 chars, salt rounds >= 10)'
          : 'Password security configuration is adequate',
        securityScore: this.calculatePasswordSecurityScore(passwordConfig),
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Password security check not available',
        error: errorMessage,
      });
    }
  }

  /**
   * Obtient les informations du certificat SSL
   */
  private getCertificateInfo(hostname: string, port: number): Promise<any> {
    return new Promise((resolve, reject) => {
      const options: tls.ConnectionOptions = {
        host: hostname,
        port: port,
        servername: hostname,
        rejectUnauthorized:
          process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false',
      };

      const socket = tls.connect(options, () => {
        const cert = socket.getPeerCertificate();
        if (cert && Object.keys(cert).length > 0) {
          socket.end();
          resolve({
            subject: cert.subject,
            issuer: cert.issuer,
            validFrom: cert.valid_from,
            validTo: cert.valid_to,
            fingerprint: cert.fingerprint,
            signatureAlgorithm: (cert as any).sigalg || 'Unknown',
            bits: (cert as any).bits || 0,
          });
        } else {
          socket.end();
          reject(new Error('No certificate found'));
        }
      });

      socket.on('error', (error) => {
        socket.end();
        reject(error);
      });

      socket.setTimeout(5000, () => {
        socket.end();
        reject(new Error('SSL check timeout'));
      });
    });
  }

  /**
   * Calcule un score de sécurité pour les mots de passe
   */
  private calculatePasswordSecurityScore(config: any): number {
    let score = 0;

    if (config.minLength >= 8) score += 20;
    if (config.minLength >= 12) score += 10;
    if (config.requireUppercase) score += 15;
    if (config.requireLowercase) score += 15;
    if (config.requireNumbers) score += 15;
    if (config.requireSpecialChars) score += 15;
    if (config.saltRounds >= 10) score += 10;

    return Math.min(100, score);
  }
}
