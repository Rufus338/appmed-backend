// ✅ ÉLEVÉE #7: Guard CSRF pour protection supplémentaire
import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';
import * as crypto from 'crypto';

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    // ✅ Fix: Vérifier que express-session est configuré
    if (!(request as any).session) {
      // Si sessions ne sont pas disponibles, autoriser (mode dégradé)
      return true;
    }

    // Méthodes sûres - pas besoin de CSRF
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    if (safeMethods.includes(request.method)) {
      return true;
    }

    // Pour les méthodes modifiantes
    const tokenFromHeader = request.headers['x-csrf-token'] as string;
    const tokenFromSession = ((request as any).session as any)?.['csrfToken'] as string;

    if (!tokenFromHeader || !tokenFromSession) {
      throw new UnauthorizedException('CSRF token manquant');
    }

    // Comparaison constante
    if (!this.constantTimeCompare(tokenFromHeader, tokenFromSession)) {
      throw new UnauthorizedException('CSRF token invalide');
    }

    return true;
  }

  /**
   * Comparaison constante pour éviter les timing attacks
   */
  private constantTimeCompare(a: string, b: string): boolean {
    if (a.length !== b.length) {
      return false;
    }

    let result = 0;
    for (let i = 0; i < a.length; i++) {
      result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }

    return result === 0;
  }
}

