// src/common/pipes/lowercase-email.pipe.ts
// ✅ MOYEN #18: Pipe pour normaliser les emails (lowercase)
import { PipeTransform, Injectable, ArgumentMetadata } from '@nestjs/common';

@Injectable()
export class LowercaseEmailPipe implements PipeTransform {
  transform(value: any, metadata: ArgumentMetadata) {
    // Ne s'applique qu'aux body requests
    if (metadata.type !== 'body') {
      return value;
    }

    if (typeof value === 'object' && value !== null) {
      const transformed: any = { ...value };
      
      // Normaliser les champs email
      if (transformed.email && typeof transformed.email === 'string') {
        transformed.email = transformed.email.toLowerCase().trim();
      }
      
      // Normaliser aussi dans les objets imbriqués
      Object.keys(transformed).forEach(key => {
        if (typeof transformed[key] === 'object' && transformed[key] !== null && !Array.isArray(transformed[key])) {
          transformed[key] = this.transform(transformed[key], metadata);
        }
      });
      
      return transformed;
    }
    
    return value;
  }
}

