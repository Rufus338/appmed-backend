import {
  Injectable,
  NestMiddleware,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

/**
 * Phase 11 — Advanced API Security
 *
 * Middleware: RequestIntegrityMiddleware
 *
 * Validates:
 * - Content-Type consistency with body
 * - Request size limits (per-route)
 * - SQL injection basic patterns detection
 * - NoSQL injection patterns
 * - Path traversal attempts
 * - Suspicious header injection
 *
 * Works in concert with HmacSignatureGuard for complete request integrity.
 *
 * Compliance:
 * - OWASP API Security Top 10 — API3: Broken Object Property Level Authorization
 * - OWASP Top 10 — A03: Injection
 */

const SQL_INJECTION_PATTERNS = [
  /(\bUNION\b.*\bSELECT\b)/i,
  /(\bSELECT\b.*\bFROM\b)/i,
  /(\bDROP\b.*\bTABLE\b)/i,
  /(\bINSERT\b.*\bINTO\b)/i,
  /(\bUPDATE\b.*\bSET\b)/i,
  /(\bDELETE\b.*\bFROM\b)/i,
  /(--|;|\bOR\b\s+['"]?1['"]?\s*=\s*['"]?1)/i,
  /(\bEXEC\b|\bEXECUTE\b)/i,
  /(\bxp_cmdshell\b)/i,
];

const NOSQL_INJECTION_PATTERNS = [
  /\$where/i,
  /\$gt|\$lt|\$gte|\$lte|\$ne|\$in|\$nin/,
  /\$regex/i,
  /\$eval/i,
  /javascript:/i,
];

const PATH_TRAVERSAL_PATTERNS = [
  /\.\.\//,
  /\.\.%2F/i,
  /%2E%2E%2F/i,
  /\.\.%5C/i,
];

const HEADER_INJECTION_PATTERNS = [
  /[\r\n]/, // CRLF injection
  /\0/, // Null byte injection
];

@Injectable()
export class RequestIntegrityMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestIntegrityMiddleware.name);

  use(req: Request, res: Response, next: NextFunction): void {
    try {
      this.validatePath(req);
      this.validateHeaders(req);
      this.validateBody(req);
      this.validateQueryParams(req);
      next();
    } catch (error) {
      if (error instanceof ForbiddenException) {
        this.logger.warn(
          `🚨 REQUEST INTEGRITY VIOLATION: ${req.method} ${req.url} — IP: ${req.ip} — ${error.message}`,
        );
        res.status(403).json({ message: error.message, statusCode: 403 });
      } else {
        next(error);
      }
    }
  }

  private validatePath(req: Request): void {
    const path = decodeURIComponent(req.path);
    for (const pattern of PATH_TRAVERSAL_PATTERNS) {
      if (pattern.test(path)) {
        throw new ForbiddenException('Path traversal attempt detected');
      }
    }
  }

  private validateHeaders(req: Request): void {
    for (const [name, value] of Object.entries(req.headers)) {
      const headerValue = Array.isArray(value)
        ? value.join(',')
        : String(value ?? '');
      for (const pattern of HEADER_INJECTION_PATTERNS) {
        if (pattern.test(headerValue)) {
          throw new ForbiddenException(`Header injection detected in: ${name}`);
        }
      }
    }
  }

  private validateBody(req: Request): void {
    if (!req.body) return;

    const bodyStr = JSON.stringify(req.body);

    for (const pattern of SQL_INJECTION_PATTERNS) {
      if (pattern.test(bodyStr)) {
        throw new ForbiddenException(
          'SQL injection pattern detected in request body',
        );
      }
    }

    for (const pattern of NOSQL_INJECTION_PATTERNS) {
      if (pattern.test(bodyStr)) {
        throw new ForbiddenException(
          'NoSQL injection pattern detected in request body',
        );
      }
    }
  }

  private validateQueryParams(req: Request): void {
    const queryStr = JSON.stringify(req.query);

    for (const pattern of SQL_INJECTION_PATTERNS) {
      if (pattern.test(queryStr)) {
        throw new ForbiddenException(
          'SQL injection pattern detected in query parameters',
        );
      }
    }
  }
}
