// ✅ ÉLEVÉE #7: Middleware CSRF pour protection contre les attaques cross-site request forgery
import { Injectable, NestMiddleware, UnauthorizedException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';

@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  /**
   * Génère un token CSRF unique pour chaque session
   */
  private generateToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  use(req: Request, res: Response, next: NextFunction) {
    // ✅ Fix: Vérifier que express-session est configuré
    if (!(req as any).session) {
      // Si sessions ne sont pas disponibles, passer sans CSRF (mode dégradé)
      return next();
    }

    // ✅ API REST : Ignorer CSRF pour toutes les routes API
    // Les routes API utilisent JWT dans les headers, pas besoin de CSRF
    // Vérifier à la fois req.path et req.originalUrl pour être sûr
    const isApiRoute = req.path.startsWith('/api/') || req.originalUrl?.startsWith('/api/');
    if (isApiRoute) {
      return next();
    }

    // ✅ Routes système/externes : Ignorer CSRF pour certaines routes
    const publicRoutes = ['/health'];
    if (publicRoutes.some(route => req.path.startsWith(route))) {
      return next();
    }

    // ✅ API REST avec JWT : Ignorer CSRF pour les requêtes avec Authorization header
    // (Double vérification pour les routes non-API qui utilisent JWT)
    const hasAuthHeader = req.headers['authorization'] || req.headers['Authorization'];
    if (hasAuthHeader) {
      // Requête avec JWT - pas besoin de CSRF
      return next();
    }

    // Méthodes sûres (GET, HEAD, OPTIONS) - pas besoin de CSRF
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    if (safeMethods.includes(req.method)) {
      // Générer un nouveau token pour les requêtes GET (pour le frontend)
      const session = (req as any).session as any;
      if (!session['csrfToken']) {
        session['csrfToken'] = this.generateToken();
      }
      res.setHeader('X-CSRF-Token', session['csrfToken']);
      return next();
    }

    // Pour les méthodes modifiantes (POST, PUT, PATCH, DELETE)
    const methodsRequiringCsrf = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (methodsRequiringCsrf.includes(req.method)) {
      // Vérifier le token CSRF
      const tokenFromHeader = req.headers['x-csrf-token'] as string;
      const tokenFromSession = ((req as any).session as any)?.['csrfToken'] as string;

      if (!tokenFromHeader || !tokenFromSession) {
        throw new UnauthorizedException('CSRF token manquant');
      }

      // Comparaison constante pour éviter les timing attacks
      if (!this.constantTimeCompare(tokenFromHeader, tokenFromSession)) {
        throw new UnauthorizedException('CSRF token invalide');
      }
    }

    next();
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

