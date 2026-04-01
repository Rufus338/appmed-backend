import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => {
  // Support pour REDIS_URL (format cloud) ou variables individuelles
  const redisUrl = process.env.REDIS_URL;
  
  if (redisUrl) {
    // Parser l'URL Redis: redis://[:password@]host[:port][/db-number]
    // Exemple: redis://default:password@host:port/0
    try {
      const url = new URL(redisUrl);
      return {
        host: url.hostname,
        port: parseInt(url.port || '6379', 10),
        password: url.password || undefined,
        db: parseInt(url.pathname.slice(1) || '0', 10),
        ttl: parseInt(process.env.REDIS_TTL || '600', 10),
        // ✅ CRITIQUE : Support SSL pour Upstash / Cloud
        tls: (url.protocol === 'rediss:' || process.env.NODE_ENV === 'production') ? {} : undefined,
      };
    } catch (error) {
      console.warn('⚠️ Erreur lors du parsing de REDIS_URL, utilisation des variables individuelles');
    }
  }
  
  // Configuration par défaut (variables individuelles)
  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
    ttl: parseInt(process.env.REDIS_TTL || '600', 10),
    max: parseInt(process.env.REDIS_MAX || '100', 10),
  };
});
