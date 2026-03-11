// src/common/pipes/trim.pipe.ts
// ✅ MOYEN #18: Pipe pour normaliser les données (trim)
import { PipeTransform, Injectable, ArgumentMetadata } from '@nestjs/common';

@Injectable()
export class TrimPipe implements PipeTransform {
  transform(value: any, metadata: ArgumentMetadata) {
    // Ne s'applique qu'aux body requests
    if (metadata.type !== 'body') {
      return value;
    }

    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const trimmed: any = {};
      
      Object.keys(value).forEach(key => {
        if (typeof value[key] === 'string') {
          trimmed[key] = value[key].trim();
        } else if (typeof value[key] === 'object' && value[key] !== null) {
          // Récursif pour les objets imbriqués
          trimmed[key] = this.transform(value[key], metadata);
        } else {
          trimmed[key] = value[key];
        }
      });
      
      return trimmed;
    }
    
    if (typeof value === 'string') {
      return value.trim();
    }
    
    return value;
  }
}

