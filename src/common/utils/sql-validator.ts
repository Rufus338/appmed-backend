// src/common/utils/sql-validator.ts
// ✅ CRITIQUE #22: Validateur pour prévenir les injections SQL
import { Logger } from '@nestjs/common';

export class SqlValidator {
  private static readonly logger = new Logger(SqlValidator.name);

  /**
   * Valide qu'une requête SQL n'utilise pas de concaténation dangereuse
   * @param query La requête SQL à valider
   * @param params Les paramètres liés (optionnel, pour logging)
   * @throws Error si un pattern dangereux est détecté
   */
  static validateQuery(query: string, params?: any): void {
    if (!query || typeof query !== 'string') {
      throw new Error('Query must be a non-empty string');
    }

    // Détecter les patterns dangereux
    const dangerousPatterns = [
      {
        pattern: /\$\{.*\}/,
        description: 'Template literals in SQL query',
      },
      {
        pattern: /\+.*['"]/,
        description: 'String concatenation with quotes',
      },
      {
        pattern: /queryRunner\.query\([^)]*\+/,
        description: 'Concatenation in queryRunner.query()',
      },
      {
        pattern: /`[^`]*\$\{[^}]+\}[^`]*`/,
        description: 'Template literal in backticks',
      },
    ];
    
    for (const { pattern, description } of dangerousPatterns) {
      if (pattern.test(query)) {
        this.logger.error(`Dangerous SQL pattern detected: ${description}`, {
          query: query.substring(0, 200), // Log first 200 chars only
          hasParams: !!params,
        });
        throw new Error(
          `Dangerous SQL pattern detected: ${description}. Use parameterized queries instead.`
        );
      }
    }
  }

  /**
   * Valide que tous les paramètres sont fournis pour une requête paramétrée
   * @param query La requête SQL
   * @param params Les paramètres fournis
   */
  static validateParams(query: string, params: Record<string, any>): void {
    // Extraire les paramètres de la requête (format :paramName)
    const paramMatches = query.match(/:\w+/g);
    
    if (paramMatches) {
      const requiredParams = [...new Set(paramMatches.map(m => m.substring(1)))];
      const providedParams = Object.keys(params || {});
      
      const missingParams = requiredParams.filter(
        param => !providedParams.includes(param)
      );
      
      if (missingParams.length > 0) {
        this.logger.warn('Missing SQL parameters', {
          missing: missingParams,
          required: requiredParams,
          provided: providedParams,
        });
        // Ne pas throw, juste logger - certains paramètres peuvent être optionnels
      }
    }
  }

  /**
   * Sanitize une valeur pour l'utiliser dans une requête (ne JAMAIS utiliser directement)
   * Cette méthode est uniquement pour des cas très spécifiques et doit être évitée
   * @deprecated Utiliser des paramètres liés à la place
   */
  static sanitize(value: string): string {
    // Échapper les caractères dangereux
    return value
      .replace(/'/g, "''")
      .replace(/;/g, '')
      .replace(/--/g, '')
      .replace(/\/\*/g, '')
      .replace(/\*\//g, '');
  }
}

