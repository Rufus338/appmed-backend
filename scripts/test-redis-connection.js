/**
 * Script de test pour vérifier la connexion Redis
 * Usage: node scripts/test-redis-connection.js
 */

require('dotenv').config();
const Redis = require('ioredis');

async function testRedisConnection() {
  console.log('🔍 Test de connexion Redis...\n');

  // Récupérer la configuration
  const redisUrl = process.env.REDIS_URL;
  let redisConfig;

  if (redisUrl) {
    console.log('📋 Utilisation de REDIS_URL');
    try {
      const url = new URL(redisUrl);
      redisConfig = {
        host: url.hostname,
        port: parseInt(url.port || '6379', 10),
        password: url.password || undefined,
        db: parseInt(url.pathname.slice(1) || '0', 10),
      };
      console.log(`   Host: ${redisConfig.host}`);
      console.log(`   Port: ${redisConfig.port}`);
      console.log(`   DB: ${redisConfig.db}`);
      console.log(`   Password: ${redisConfig.password ? '***' : 'non défini'}\n`);
    } catch (error) {
      console.error('❌ Erreur lors du parsing de REDIS_URL:', error.message);
      return;
    }
  } else {
    console.log('📋 Utilisation des variables individuelles');
    redisConfig = {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      password: process.env.REDIS_PASSWORD || undefined,
      db: parseInt(process.env.REDIS_DB || '0', 10),
    };
    console.log(`   Host: ${redisConfig.host}`);
    console.log(`   Port: ${redisConfig.port}`);
    console.log(`   DB: ${redisConfig.db}`);
    console.log(`   Password: ${redisConfig.password ? '***' : 'non défini'}\n`);
  }

  // Activer TLS si le port est 6380 ou si c'est Upstash
  const redisClientConfig = {
    ...redisConfig,
    maxRetriesPerRequest: 3,
    connectTimeout: 10000,
    lazyConnect: true,
  };

  // Activer TLS pour Upstash (port 6380) ou si l'host contient upstash.io
  if (redisConfig.port === 6380 || redisConfig.host.includes('upstash.io')) {
    redisClientConfig.tls = {
      rejectUnauthorized: false, // Upstash utilise des certificats valides
    };
    console.log('🔒 TLS activé pour la connexion sécurisée\n');
  }

  // Créer le client Redis
  const redis = new Redis(redisClientConfig);

  // Gestionnaires d'événements
  redis.on('connect', () => {
    console.log('✅ Connexion établie');
  });

  redis.on('ready', () => {
    console.log('🚀 Redis prêt');
  });

  redis.on('error', (error) => {
    console.error('❌ Erreur Redis:', error.message);
  });

  try {
    // Tenter la connexion
    console.log('⏳ Connexion en cours...');
    await redis.connect();

    // Test 1: PING
    console.log('\n📡 Test 1: PING');
    const pong = await redis.ping();
    console.log(`   Réponse: ${pong}`);

    // Test 2: SET/GET
    console.log('\n📡 Test 2: SET/GET');
    await redis.set('test:connection', 'Hello Redis from AppMed!', 'EX', 60);
    const value = await redis.get('test:connection');
    console.log(`   Valeur stockée: ${value}`);

    // Test 3: INFO
    console.log('\n📡 Test 3: INFO');
    const info = await redis.info('server');
    const versionMatch = info.match(/redis_version:([^\r\n]+)/);
    if (versionMatch) {
      console.log(`   Version Redis: ${versionMatch[1]}`);
    }

    // Test 4: DBSIZE
    console.log('\n📡 Test 4: DBSIZE');
    const dbSize = await redis.dbsize();
    console.log(`   Nombre de clés: ${dbSize}`);

    // Nettoyage
    await redis.del('test:connection');

    console.log('\n✅ Tous les tests sont passés avec succès!');
    console.log('🎉 Redis est correctement configuré et fonctionne.\n');

  } catch (error) {
    console.error('\n❌ Erreur lors des tests:', error.message);
    console.error('\n💡 Vérifiez:');
    console.error('   1. Que Redis est démarré (si local)');
    console.error('   2. Que les identifiants sont corrects');
    console.error('   3. Que votre IP n\'est pas bloquée (si cloud)');
    console.error('   4. Que le port est correct (6379 ou 6380 pour TLS)\n');
    process.exit(1);
  } finally {
    await redis.quit();
    console.log('👋 Connexion fermée');
  }
}

// Exécuter le test
testRedisConnection().catch(console.error);

