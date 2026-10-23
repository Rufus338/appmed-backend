import type { Response } from 'express';

/**
 * Utilitaires SSE (Server-Sent Events) pour les réponses IA en streaming.
 *
 * `Cache-Control: no-transform` empêche le middleware `compression` de
 * bufferiser le flux (il désactive alors la compression pour la réponse).
 */
export function initSse(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('X-No-Compression', '1');
  // Envoie immédiatement les en-têtes au client.
  res.flushHeaders?.();
  // Commentaire initial pour ouvrir le flux côté proxies.
  res.write(': connected\n\n');
}

export function sendSse(
  res: Response,
  event: string,
  data: unknown,
): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
  (res as any).flush?.();
}

export function endSse(res: Response): void {
  if (!res.writableEnded && !res.destroyed) {
    res.end();
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof Error &&
      (error.name === 'AbortError' || error.message === 'Génération interrompue')) ||
    (typeof error === 'object' &&
      error !== null &&
      (error as any).name === 'AbortError')
  );
}
