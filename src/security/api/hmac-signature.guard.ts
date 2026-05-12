import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHmac, timingSafeEqual, randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';

/**
 * Phase 11 — Advanced API Security
 *
 * Guard: HmacSignatureGuard
 *
 * Protège les endpoints critiques contre:
 * - Replay attacks (timestamp validation + nonce)
 * - Request tampering (HMAC signature)
 * - Man-in-the-middle (request integrity)
 *
 * Usage:
 * ```typescript
 * @Post('critical-action')
 * @UseGuards(HmacSignatureGuard)
 * @HmacProtected()
 * async criticalAction(@Body() dto: any) { ... }
 * ```
 *
 * Client doit inclure dans les headers:
 * - X-Mediqora-Timestamp: Unix timestamp (ms)
 * - X-Mediqora-Nonce: UUID v4 unique par requête
 * - X-Mediqora-Signature: HMAC-SHA256 de "timestamp:nonce:body"
 *
 * Compliance:
 * - OWASP API Security Top 10 — API8:2023 Security Misconfiguration
 * - NIST SP 800-204 — Security strategies for microservices
 */

export const HMAC_PROTECTED_KEY = 'hmac-protected';
export const HmacProtected = () => {
  return (target: any, key: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata(HMAC_PROTECTED_KEY, true, descriptor.value);
    return descriptor;
  };
};

@Injectable()
export class HmacSignatureGuard implements CanActivate {
  private readonly logger = new Logger(HmacSignatureGuard.name);

  // Replay protection: store used nonces with expiry
  private readonly usedNonces = new Map<string, number>(); // nonce → expiry timestamp

  // Timestamp tolerance: ±5 minutes (to account for clock drift)
  private readonly TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;

  // Nonce TTL (must be >= TIMESTAMP_TOLERANCE_MS)
  private readonly NONCE_TTL_MS = 10 * 60 * 1000;

  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {
    // Cleanup expired nonces every minute
    setInterval(() => this.cleanupExpiredNonces(), 60_000);
  }

  canActivate(context: ExecutionContext): boolean {
    // Check if route requires HMAC protection
    const isProtected = this.reflector.get<boolean>(
      HMAC_PROTECTED_KEY,
      context.getHandler(),
    );

    if (!isProtected) return true; // Not protected — skip

    const request = context.switchToHttp().getRequest();
    return this.validateRequest(request);
  }

  private validateRequest(request: any): boolean {
    const timestamp = request.headers['x-mediqora-timestamp'];
    const nonce = request.headers['x-mediqora-nonce'];
    const signature = request.headers['x-mediqora-signature'];

    // All headers required
    if (!timestamp || !nonce || !signature) {
      this.logger.warn(
        'HMAC validation failed: Missing required security headers',
      );
      throw new UnauthorizedException(
        'Missing required security headers: X-Mediqora-Timestamp, X-Mediqora-Nonce, X-Mediqora-Signature',
      );
    }

    // 1. Validate timestamp (replay protection)
    const requestTime = parseInt(timestamp, 10);
    const now = Date.now();
    const delta = Math.abs(now - requestTime);

    if (isNaN(requestTime) || delta > this.TIMESTAMP_TOLERANCE_MS) {
      this.logger.warn(
        `HMAC timestamp invalid: delta=${delta}ms tolerance=${this.TIMESTAMP_TOLERANCE_MS}ms`,
      );
      throw new UnauthorizedException(
        `Request timestamp is invalid or expired (delta: ${delta}ms)`,
      );
    }

    // 2. Validate nonce (anti-replay)
    if (!this.validateNonce(nonce)) {
      this.logger.warn(`HMAC nonce reuse detected: ${nonce}`);
      throw new UnauthorizedException(
        'Nonce already used — possible replay attack',
      );
    }

    // 3. Validate HMAC signature
    const isValid = this.validateHmacSignature(
      timestamp,
      nonce,
      signature,
      request,
    );
    if (!isValid) {
      this.logger.warn(
        `HMAC signature invalid for ${request.method} ${request.url}`,
      );
      throw new UnauthorizedException('Request signature invalid');
    }

    this.logger.debug(
      `✅ HMAC validated: ${request.method} ${request.url} nonce=${nonce}`,
    );
    return true;
  }

  private validateNonce(nonce: string): boolean {
    // Validate nonce format (UUID v4)
    const uuidV4Regex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidV4Regex.test(nonce)) return false;

    // Check if nonce was already used
    if (this.usedNonces.has(nonce)) return false;

    // Register nonce
    this.usedNonces.set(nonce, Date.now() + this.NONCE_TTL_MS);
    return true;
  }

  private validateHmacSignature(
    timestamp: string,
    nonce: string,
    providedSignature: string,
    request: any,
  ): boolean {
    const hmacSecret = this.configService.get<string>('API_HMAC_SECRET');
    if (!hmacSecret) {
      this.logger.warn(
        'API_HMAC_SECRET not configured — HMAC validation skipped',
      );
      return true; // Skip in dev if not configured
    }

    // Reconstruct the signed payload
    const body = JSON.stringify(request.body ?? {});
    const signedPayload = `${timestamp}:${nonce}:${body}`;

    const expectedSignature = createHmac('sha256', hmacSecret)
      .update(signedPayload)
      .digest('hex');

    // Timing-safe comparison to prevent timing attacks
    try {
      const expected = Buffer.from(expectedSignature, 'utf8');
      const provided = Buffer.from(providedSignature, 'utf8');

      if (expected.length !== provided.length) return false;
      return timingSafeEqual(expected, provided);
    } catch {
      return false;
    }
  }

  private cleanupExpiredNonces(): void {
    const now = Date.now();
    for (const [nonce, expiry] of this.usedNonces.entries()) {
      if (expiry < now) {
        this.usedNonces.delete(nonce);
      }
    }
  }
}
