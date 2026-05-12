import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const correlationId =
      (req.headers['x-correlation-id'] as string) || uuidv4();
    const traceId = (req.headers['x-trace-id'] as string) || uuidv4();
    (req as any)['correlationId'] = correlationId;
    (req as any)['traceId'] = traceId;
    // ✅ Propagate IDs to response headers so clients can trace requests end-to-end
    res.setHeader('x-correlation-id', correlationId);
    res.setHeader('x-trace-id', traceId);
    next();
  }
}
