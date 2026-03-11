// ✅ MOYENNE #12: Interceptor pour limiter la profondeur des relations TypeORM
import { Injectable, NestInterceptor, ExecutionContext, CallHandler, BadRequestException } from '@nestjs/common';
import { Observable } from 'rxjs';
import { Reflector } from '@nestjs/core';

const MAX_RELATION_DEPTH = 3; // Profondeur maximale autorisée

@Injectable()
export class RelationDepthInterceptor implements NestInterceptor {
  constructor(private reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    
    // Vérifier les paramètres de requête pour les relations nested
    const relations = request.query?.relations || request.body?.relations;
    
    if (relations) {
      const depth = this.calculateDepth(relations);
      
      if (depth > MAX_RELATION_DEPTH) {
        throw new BadRequestException(
          `Profondeur de relations excessive (${depth}). Maximum autorisé: ${MAX_RELATION_DEPTH}`
        );
      }
    }

    return next.handle();
  }

  /**
   * Calcule la profondeur maximale des relations
   * Exemple: "user.staff.department" = profondeur 3
   */
  private calculateDepth(relations: string | string[]): number {
    if (typeof relations === 'string') {
      relations = [relations];
    }

    let maxDepth = 0;
    for (const relation of relations) {
      const depth = (relation.match(/\./g) || []).length + 1;
      maxDepth = Math.max(maxDepth, depth);
    }

    return maxDepth;
  }
}

