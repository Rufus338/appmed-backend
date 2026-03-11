import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestLoggingMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    const correlationId = (req as any)['correlationId'] || 'unknown';
    const startTime = Date.now();

    this.logger.log(
      `Incoming ${req.method} ${req.url} - Correlation ID: ${correlationId}`,
    );

    res.on('finish', () => {
      const duration = Date.now() - startTime;
      this.logger.log(
        `Outgoing ${req.method} ${req.url} - ${res.statusCode} (${duration}ms) - Correlation ID: ${correlationId}`,
      );
    });

    next();
  }
}
