import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class SecurityValidationService {
  private readonly logger = new Logger(SecurityValidationService.name);

  /**
   * Validate medical data for security compliance
   */
  validateMedicalData(data: any): {
    isValid: boolean;
    errors: string[];
    warnings: string[];
  } {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      // Check for sensitive data exposure
      if (this.containsSensitiveData(data)) {
        errors.push('Contains sensitive medical data');
      }

      // Check for data integrity
      if (!this.validateDataIntegrity(data)) {
        errors.push('Data integrity validation failed');
      }

      // Check for malicious content
      if (this.containsMaliciousContent(data)) {
        errors.push('Contains potentially malicious content');
      }

      // Check for required fields
      if (!this.validateRequiredFields(data)) {
        errors.push('Missing required fields');
      }

      // Check for data format
      if (!this.validateDataFormat(data)) {
        warnings.push('Data format may need attention');
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      this.logger.error('Error validating medical data:', error);
      return {
        isValid: false,
        errors: ['Validation error occurred'],
        warnings: [],
      };
    }
  }

  /**
   * Validate URL parameters for security
   */
  validateUrlParams(params: Record<string, any>): {
    isValid: boolean;
    errors: string[];
    sanitizedParams: Record<string, any>;
  } {
    const errors: string[] = [];
    const sanitizedParams: Record<string, any> = {};

    try {
      for (const [key, value] of Object.entries(params)) {
        // Check for SQL injection attempts
        if (this.containsSqlInjection(value)) {
          errors.push(`SQL injection attempt detected in parameter: ${key}`);
          continue;
        }

        // Check for XSS attempts
        if (this.containsXss(value)) {
          errors.push(`XSS attempt detected in parameter: ${key}`);
          continue;
        }

        // Check for path traversal attempts
        if (this.containsPathTraversal(value)) {
          errors.push(`Path traversal attempt detected in parameter: ${key}`);
          continue;
        }

        // Sanitize the value
        const sanitizedValue = this.sanitizeValue(value);
        sanitizedParams[key] = sanitizedValue;
      }

      return {
        isValid: errors.length === 0,
        errors,
        sanitizedParams,
      };
    } catch (error) {
      this.logger.error('Error validating URL parameters:', error);
      return {
        isValid: false,
        errors: ['Parameter validation error occurred'],
        sanitizedParams: {},
      };
    }
  }

  private containsSensitiveData(data: any): boolean {
    const sensitiveFields = [
      'password',
      'token',
      'secret',
      'key',
      'ssn',
      'creditCard',
      'bankAccount',
    ];

    const dataString = JSON.stringify(data).toLowerCase();
    return sensitiveFields.some(field => dataString.includes(field));
  }

  private validateDataIntegrity(data: any): boolean {
    // Basic data integrity checks
    if (typeof data !== 'object' || data === null) {
      return false;
    }

    // Check for circular references
    try {
      JSON.stringify(data);
    } catch {
      return false;
    }

    return true;
  }

  private containsMaliciousContent(data: any): boolean {
    const maliciousPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /vbscript:/gi,
      /data:/gi,
    ];

    const dataString = JSON.stringify(data);
    return maliciousPatterns.some(pattern => pattern.test(dataString));
  }

  private validateRequiredFields(data: any): boolean {
    // Basic required fields validation
    if (!data || typeof data !== 'object') {
      return false;
    }

    return true;
  }

  private validateDataFormat(data: any): boolean {
    // Basic format validation
    if (!data || typeof data !== 'object') {
      return false;
    }

    return true;
  }

  private containsSqlInjection(value: any): boolean {
    const sqlPatterns = [
      /(\b(union|select|insert|update|delete|drop|create|alter|exec|execute)\b)/gi,
      /(\b(or|and)\b\s+\d+\s*=\s*\d+)/gi,
      /(\b(union|select|insert|update|delete|drop|create|alter|exec|execute)\b.*\b(union|select|insert|update|delete|drop|create|alter|exec|execute)\b)/gi,
    ];

    const valueString = String(value).toLowerCase();
    return sqlPatterns.some(pattern => pattern.test(valueString));
  }

  private containsXss(value: any): boolean {
    const xssPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
      /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
    ];

    const valueString = String(value);
    return xssPatterns.some(pattern => pattern.test(valueString));
  }

  private containsPathTraversal(value: any): boolean {
    const pathTraversalPatterns = [
      /\.\.\//gi,
      /\.\.\\/gi,
      /%2e%2e%2f/gi,
      /%2e%2e%5c/gi,
    ];

    const valueString = String(value);
    return pathTraversalPatterns.some(pattern => pattern.test(valueString));
  }

  private sanitizeValue(value: any): any {
    if (typeof value === 'string') {
      // Remove HTML tags
      value = value.replace(/<[^>]*>/g, '');
      
      // Encode special characters
      value = value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
    }

    return value;
  }
} 