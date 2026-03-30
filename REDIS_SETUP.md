# Configuration Redis avec Neon

Redis et Neon sont deux systèmes complémentaires :
- **Neon** = Base de données PostgreSQL (déjà configuré ✅)
- **Redis** = Cache et queue (à configurer)

## Option 1 : Redis Local (Développement)

### Installation sur Windows

1. **Télécharger Redis pour Windows** :
   - Option A : Utiliser WSL2 avec Redis
   - Option B : Utiliser Memurai (Redis pour Windows) : https://www.memurai.com/
   - Option C : Docker : `docker run -d -p 6379:6379 redis:latest`

2. **Configuration dans `.env`** :
```env
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
```

## Option 2 : Redis Cloud (Production recommandé)

### Upstash Redis (Gratuit jusqu'à 10K requêtes/jour)

1. Créez un compte sur [upstash.com](https://upstash.com)
2. Créez une base Redis
3. Copiez l'URL de connexion
4. Configurez dans `.env` :

```env
# Format Upstash: redis://default:password@host:port
REDIS_HOST=votre-host.upstash.io
REDIS_PORT=6379
REDIS_PASSWORD=votre-password
REDIS_DB=0
```

### Redis Cloud (Alternative)

1. Créez un compte sur [redis.com/cloud](https://redis.com/cloud)
2. Créez une base de données
3. Configurez dans `.env` avec les identifiants fournis

## Option 3 : Utiliser Redis URL (comme DATABASE_URL)

Pour une configuration similaire à Neon, vous pouvez utiliser `REDIS_URL` :

### Mise à jour de la configuration

Modifiez `src/config/redis.config.ts` pour supporter `REDIS_URL` :

```typescript
import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => {
  const redisUrl = process.env.REDIS_URL;
  
  if (redisUrl) {
    // Parser l'URL Redis: redis://[:password@]host[:port][/db-number]
    const url = new URL(redisUrl);
    return {
      host: url.hostname,
      port: parseInt(url.port || '6379', 10),
      password: url.password || undefined,
      db: parseInt(url.pathname.slice(1) || '0', 10),
      ttl: parseInt(process.env.REDIS_TTL || '600', 10),
      max: parseInt(process.env.REDIS_MAX || '100', 10),
    };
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
```

Puis dans `.env` :

```env
# Option 1: URL complète (recommandé pour cloud)
REDIS_URL=redis://default:password@host:port/0

# Option 2: Variables individuelles (pour local)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
```

## Test de la connexion

Créez un script de test :

```bash
# test-redis.js
const redis = require('redis');
const client = redis.createClient({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
});

client.on('error', (err) => console.error('Redis Error:', err));
client.on('connect', () => console.log('✅ Redis connecté!'));

client.connect().then(() => {
  client.set('test', 'Hello Redis');
  client.get('test').then((value) => {
    console.log('Valeur:', value);
    client.quit();
  });
});
```

Exécutez : `node test-redis.js`

## Vérification dans l'application

Après configuration, démarrez l'application :

```bash
npm run start:dev
```

Redis sera utilisé automatiquement pour :
- Cache des requêtes
- Rate limiting
- Queue de tâches (si configuré)

## Recommandation

- **Développement** : Redis local ou Docker
- **Production** : Upstash Redis (gratuit) ou Redis Cloud

