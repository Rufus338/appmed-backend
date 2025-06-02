import {
  Injectable,
  NestMiddleware,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as jwt from 'jsonwebtoken';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtMiddleware implements NestMiddleware {
  constructor(private readonly configService: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      throw new UnauthorizedException('Token manquant');
    }

    const jwtSecret = this.configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error(
        "JWT_SECRET non défini dans les variables d'environnement",
      );
    }

    try {
      const decoded = jwt.verify(token, jwtSecret);
      req['user'] = decoded;
      console.log('✅ Middleware JWT - User:', decoded);
      next();
    } catch (err) {
      throw new UnauthorizedException('Token invalide ou expiré');
    }
  }
}
