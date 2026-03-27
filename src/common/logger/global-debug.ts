// Lightweight debug helper that prefers AppLogger if available, falls back to console
import { AppLogger } from './logger.service';

export function debugLog(...args: any[]) {
  try {
    const isDebug =
      (
        process.env.LOG_LEVEL ||
        process.env.CONSOLE_LOG_LEVEL ||
        'info'
      ).toLowerCase() === 'debug';
    if (!isDebug) return;

    const globalAny: any = globalThis as any;
    const appLogger: AppLogger | undefined = globalAny.__APP_LOGGER;
    const message =
      args.length === 1
        ? args[0]
        : args
            .map((a) => (typeof a === 'string' ? a : JSON.stringify(a)))
            .join(' ');

    if (appLogger && typeof appLogger.debug === 'function') {
      appLogger.debug(message);
      return;
    }

    // Fallback
    console.log(message);
  } catch (e) {
    try {
      console.log(...args);
    } catch {}
  }
}
