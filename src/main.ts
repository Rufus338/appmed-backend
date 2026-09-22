// ✅ ULTRA-CRITICAL: Ensure we can see errors immediately
// Note: LOG_LEVEL n'est pas encore chargé, on loggue toujours ce premier message
console.error(
  `\n[STARTUP] ${new Date().toISOString()} - Node.js process starting...`,
);

// Load environment variables as early as possible so modules reading process.env at import time work correctly
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import * as dns from 'dns';

// ✅ FIX: Force Node.js to prefer IPv4 for all DNS resolution to avoid Railway ENETUNREACH IPv6 errors when sending emails
dns.setDefaultResultOrder('ipv4first');

try {
  dotenv.config();
} catch (e) {
  console.error(
    `[STARTUP-ERROR] Failed to load dotenv:`,
    e instanceof Error ? e.message : e,
  );
}

// ─────────────────────────────────────────────────────────
// 🔇 LOG LEVEL GATING
//    LOG_LEVEL=error  → seules les erreurs critiques
//    LOG_LEVEL=warn   → erreurs + avertissements
//    LOG_LEVEL=log    → tout (défaut)
//    LOG_LEVEL=debug  → tout + debug legacy
// ─────────────────────────────────────────────────────────
const LOG_LEVEL = (process.env.LOG_LEVEL || 'log').toLowerCase();
const LEVEL_SCORE: Record<string, number> = { error: 0, warn: 1, log: 2, debug: 3 };
const currentLevelScore = LEVEL_SCORE[LOG_LEVEL] ?? 2;

function shouldLog(minLevel: 'error' | 'warn' | 'log' | 'debug'): boolean {
  return currentLevelScore >= (LEVEL_SCORE[minLevel] ?? 2);
}

// Logguer le niveau actif (toujours, car critique pour le diagnostic)
console.error(`[STARTUP] LOG_LEVEL=${LOG_LEVEL} | Environment variables loaded`);

try {
  const _origConsoleLog = console.log.bind(console);
  const _origConsoleDebug = (console.debug?.bind(console)) || _origConsoleLog;
  const _origConsoleWarn = console.warn.bind(console);
  const _origConsoleError = console.error.bind(console);

  // ── console.debug → toujours supprimé sauf LOG_LEVEL=debug ──
  if (LOG_LEVEL !== 'debug') {
    console.debug = () => {};
  }

  // ── console.log → supprime [DEBUG]/[VERBOSE] sauf en mode debug ──
  if (LOG_LEVEL !== 'debug') {
    console.log = (...args: any[]) => {
      const first = args[0];
      if (typeof first === 'string' && (first.includes('[DEBUG]') || first.includes('[VERBOSE]'))) {
        return;
      }
      _origConsoleLog(...args);
    };
  }

  // ── console.warn → muet en LOG_LEVEL=error ──
  if (!shouldLog('warn')) {
    console.warn = () => {};
  }

  // ── console.error → seulement les vraies erreurs en LOG_LEVEL=error/warn ──
  //    En mode error/warn, on filtre les messages purement informatifs
  if (!shouldLog('log')) {
    const INFO_PREFIXES = ['[STARTUP]', '[BOOTSTRAP]', '[STARTUP-WARNING]'];
    console.error = (...args: any[]) => {
      const first = args[0];
      if (typeof first === 'string') {
        // Toujours laisser passer les vraies erreurs
        const isError =
          first.includes('[ERROR]') ||
          first.includes('[BOOTSTRAP-ERROR') ||
          first.includes('[STARTUP-ERROR]') ||
          first.includes('[FATAL]');
        const isInfo = INFO_PREFIXES.some((p) => first.startsWith(p));
        if (isInfo && !isError) {
          return; // supprimer les messages info en mode error/warn
        }
      }
      _origConsoleError(...args);
    };
  }
} catch (e) {
  // silencieux : si la suppression échoue, tant pis
}

import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { ValidationPipe, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import express from 'express';
import crypto from 'crypto';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppLogger } from './common/logger/logger.service';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor';
import { PerformanceInterceptor } from './common/interceptors/performance.interceptor';
import { TrimPipe } from './common/pipes/trim.pipe'; // ✅ MOYEN #18
import { LowercaseEmailPipe } from './common/pipes/lowercase-email.pipe'; // ✅ MOYEN #18
import { isAllowedCorsOrigin } from './config/cors.util';

function serializeErrorForLog(error: unknown): string {
  try {
    if (error instanceof Error) {
      const maybeError = error as Error & {
        code?: unknown;
        cause?: unknown;
      };

      return JSON.stringify({
        name: error.name,
        message: error.message,
        stack: error.stack,
        code: maybeError.code ?? null,
        cause:
          maybeError.cause instanceof Error
            ? {
                name: maybeError.cause.name,
                message: maybeError.cause.message,
                stack: maybeError.cause.stack,
              }
            : (maybeError.cause ?? null),
      });
    }

    return JSON.stringify({
      value:
        typeof error === 'string' ||
        typeof error === 'number' ||
        typeof error === 'boolean' ||
        error === null
          ? error
          : String(error),
    });
  } catch (serializationError) {
    return JSON.stringify({
      value: String(error),
      serializationError:
        serializationError instanceof Error
          ? serializationError.message
          : String(serializationError),
    });
  }
}

function logStructuredBootstrapError(stage: string, error: unknown): void {
  console.error(
    `[BOOTSTRAP-ERROR-JSON] ${JSON.stringify({
      stage,
      timestamp: new Date().toISOString(),
      error: JSON.parse(serializeErrorForLog(error)),
    })}`,
  );
}

process.on('unhandledRejection', (reason) => {
  logStructuredBootstrapError('process.unhandledRejection', reason);
});

process.on('uncaughtExceptionMonitor', (error, origin) => {
  logStructuredBootstrapError(`process.uncaughtExceptionMonitor:${origin}`, error);
});

async function bootstrap() {
  try {
    // ✅ ULTRA-CRITICAL: Start health server IMMEDIATELY with zero deps
    console.error(
      `\n[BOOTSTRAP][${new Date().toISOString()}] 🚀 Application starting - v0.1.5-SHERLOCK`,
    );
    const port = Number(process.env.PORT) || 3000;
    const isCloudRun = Boolean(process.env.K_SERVICE || process.env.K_REVISION);
    const earlyBindOverride = process.env.EARLY_BIND_HEALTHCHECK;
    // ✅ Cloud Run a besoin d'un health check immédiat (timeout ~300s).
    // Sans early-binding, NestFactory.create() peut prendre 2-4 min
    // (Neon cold start + TypeORM), dépassant le timeout → échec déploiement.
    // Early-binding = health endpoints actifs immédiatement, NestJS en arrière-plan.
    const useEarlyBinding = earlyBindOverride !== 'false';

    console.error(
      `[BOOTSTRAP] NODE_ENV: ${process.env.NODE_ENV || 'development'}`,
    );
    console.error(`[BOOTSTRAP] PORT: ${port}`);
    console.error(
      `[BOOTSTRAP] Cloud Run detected: ${isCloudRun ? 'yes' : 'no'} | early binding: ${useEarlyBinding ? 'enabled' : 'disabled'}`,
    );

    // Create Express app for routing (using imported express module)
    const expressApp = express();
    let appReady = false;
    let lastInitError: string | null = null;
    // ✅ MED-03: Trust Cloudflare (hop 1) + Railway (hop 2) proxies
    // 2 hops ensures req.ip returns the real client IP for rate-limiting.
    // ✅ SÉCURITÉ: configurable via TRUST_PROXY (nombre exact de proxys ou
    // valeur Express). Défaut inchangé (2) → aucune régression.
    const trustProxyEnv = process.env.TRUST_PROXY;
    const trustProxyValue =
      trustProxyEnv === undefined || trustProxyEnv.trim() === ''
        ? 2
        : /^\d+$/.test(trustProxyEnv.trim())
          ? Number(trustProxyEnv.trim())
          : trustProxyEnv.trim();
    expressApp.set('trust proxy', trustProxyValue);
    console.error(`[BOOTSTRAP] Express instance created`);

    // ✅ Register health endpoints BEFORE anything else
    // ⚠️ ZERO-DOWNTIME : /api/health ne retourne 200 QUE si NestJS est complètement prêt.
    // Tant que appReady === false, on retourne 503 → Railway garde l'ancienne instance
    // en vie et continue de la router. Dès que NestJS est prêt → 200 → Railway bascule.
    expressApp.get('/api/health', (_req: any, res: any) => {
      const payload = {
        status: appReady ? 'ok' : 'starting',
        version: '0.1.5-SHERLOCK',
        mode: 'early-binding',
        ready: appReady,
        lastInitError,
      };

      if (!appReady) {
        return res.status(503).json(payload);
      }

      return res.status(200).json(payload);
    });

    expressApp.get('/api/ready', (_req: any, res: any) => {
      if (appReady) {
        return res.status(200).json({
          status: 'ready',
          ready: true,
        });
      }

      return res.status(503).json({
        status: 'starting_or_degraded',
        ready: false,
        lastInitError,
      });
    });

    expressApp.get('/health', (_req: any, res: any) => {
      if (!appReady) {
        return res.status(503).json({ status: 'starting', ready: false });
      }
      res.status(200).json({ status: 'ok', ready: true });
    });

    expressApp.get('/', (_req: any, res: any) => {
      const payload = {
        status: appReady ? 'ok' : 'starting_or_degraded',
        service: 'MediQora API',
        ready: appReady,
        lastInitError,
      };

      if (!appReady) {
        return res.status(503).json(payload);
      }

      return res.status(200).json(payload);
    });

    expressApp.use((req: any, res: any, next: any) => {
      if (appReady) {
        next();
        return;
      }

      if (
        req.path === '/api/health' ||
        req.path === '/health' ||
        req.path === '/'
      ) {
        next();
        return;
      }

      res.status(503).json({
        statusCode: 503,
        message:
          'Application en cours de démarrage. Réessayez dans quelques secondes.',
        path: req.originalUrl || req.url,
        timestamp: new Date().toISOString(),
      });
    });
    console.error(`[BOOTSTRAP] Health endpoints registered`);

    let httpServer: any;
    if (useEarlyBinding) {
      // ✅ START LISTENING IMMEDIATELY (before NestFactory)
      console.error(`[BOOTSTRAP] Starting Express on 0.0.0.0:${port}`);
      httpServer = expressApp.listen(port, '0.0.0.0', () => {
        console.error(
          `[BOOTSTRAP] ✅ Health server active: GET /api/health, /health, /`,
        );
      });

      httpServer.on('error', (err: any) => {
        console.error(`[BOOTSTRAP-SERVER-ERROR] ${err.code}: ${err.message}`);
        if (err.code !== 'EADDRINUSE') {
          process.exit(1);
        }
      });

      // Set TCP_NODELAY to avoid buffering delays
      httpServer.on('connection', (socket: any) => {
        socket.setNoDelay(true);
      });
    } else {
      console.error(
        '[BOOTSTRAP] Early binding disabled; HTTP server will listen only after full NestJS initialization.',
      );
    }

    // ✅ Pré-chauffe Neon JUSTE avant NestFactory.create
    // Neon scale-to-zero : le compute peut se rendormir en <5 min d'inactivité.
    // Ce probe ouvre une vraie connexion pg, exécute SELECT 1, puis la ferme.
    // Cela garantit que le compute Neon est CHAUD quand TypeORM tente sa première connexion.
    const rawDbUrl = process.env.DATABASE_URL;
    if (rawDbUrl) {
      try {
        const { Client } = await import('pg');
        // Nettoyer les paramètres incompatibles avec PgBouncer avant le probe
        const probeUrl = rawDbUrl
          .replace(/[&?]channel_binding=[^&]*/g, '')
          .replace(/[&?]connect_timeout=[^&]*/g, '')
          .replace(/\?&/, '?')
          .replace(/[?&]$/, '');
        const probeClient = new Client({
          connectionString: probeUrl,
          ssl: {
            rejectUnauthorized:
              process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
          },
          connectionTimeoutMillis: 30000,
          statement_timeout: 5000,
        });
        await probeClient.connect();
        await probeClient.query('SELECT 1 AS warm');
        await probeClient.end();
        console.error('[BOOTSTRAP] ✅ Neon compute warm — proceeding to NestFactory.create');
      } catch (probeErr) {
        // Ne pas bloquer le démarrage si le probe échoue
        console.error('[BOOTSTRAP] ⚠️ Neon warm-up probe failed (will retry via TypeORM):', probeErr instanceof Error ? probeErr.message : probeErr);
      }
    }

    // Now start the full NestJS app initialization in background
    if (shouldLog('log')) {
      console.error(
        '--- ⏳ Loading NestJS application (health check active during init)... ---',
      );
    }
    const createPromise = NestFactory.create(
      AppModule,
      new ExpressAdapter(expressApp),
      {
        logger: LOG_LEVEL === 'error'
          ? ['error']
          : LOG_LEVEL === 'warn'
            ? ['error', 'warn']
            : LOG_LEVEL === 'debug'
              ? ['error', 'warn', 'log', 'debug', 'verbose']
              : ['error', 'warn', 'log'],
        abortOnError: false, // ✅ Démarre NestJS même si TypeORM échoue temporairement
      },
    ).catch((error) => {
      logStructuredBootstrapError('NestFactory.create', error);
      throw error;
    });

    // ✅ En mode Cloud Run, on ne doit JAMAIS quitter définitivement en mode
    // health-only juste parce que Nest met du temps à initialiser. On garde
    // les endpoints de santé actifs et on attend la fin réelle de l'init.
    let createWarnTimeout: NodeJS.Timeout | undefined;
    createWarnTimeout = setTimeout(() => {
      console.warn(
        '[BOOTSTRAP] NestFactory.create dépasse 150s. Les endpoints de santé restent actifs et les routes métier resteront en 503 jusqu’à la fin complète de l’initialisation.',
      );
    }, 150000);

    let tempApp: any;
    try {
      tempApp = await createPromise;
    } finally {
      if (createWarnTimeout) {
        clearTimeout(createWarnTimeout);
      }
    }

    if (shouldLog('log')) {
      console.log('🚀🚀🚀 [MEDIQORA-API] VERSION 0.1.5-SHERLOCK (BOOT) 🚀🚀🚀');
      console.log('--- ✅ NestFactory.create completed ---');
    }
    const configService = tempApp.get(ConfigService) as ConfigService;
    const nodeEnv = configService.get<string>(
      'NODE_ENV',
      process.env.NODE_ENV || 'development',
    );

    // ✅ SÉCURITÉ : S'assurer que le dossier d'uploads existe pour les photos
    const uploadsDir = path.join(process.cwd(), 'uploads');
    const staffPhotosDir = path.join(uploadsDir, 'staff-photos');

    if (!fs.existsSync(uploadsDir))
      fs.mkdirSync(uploadsDir, { recursive: true });
    if (!fs.existsSync(staffPhotosDir))
      fs.mkdirSync(staffPhotosDir, { recursive: true });

    if (shouldLog('log')) console.log("📁 Dossiers d'uploads vérifiés/créés.");

    // ✅ Configuration centralisée des origines
    const corsOrigin = configService.get<string>('CORS_ORIGIN', '');
    const allowedOrigins = [
      ...corsOrigin
        .split(',')
        .map((origin: string) => origin.trim())
        .filter((o: string) => Boolean(o)),
      'https://app.mediqora.org',
      'https://mediqora.org',
      // ✅ Tauri desktop app (WebView2) — the desktop app loads the frontend
      // from a custom origin (http://tauri.localhost on Windows).
      'http://tauri.localhost',
      'https://tauri.localhost',
      // ✅ Applications natives (Tauri / Capacitor Android & iOS)
      // Le WebView expose une origine « localhost » qu'il faut autoriser
      // explicitement (et uniquement elle), sans réouvrir tout le LAN.
      'http://localhost',
      'https://localhost',
      'http://localhost:*',
      'https://localhost:*',
      'http://127.0.0.1',
      'https://127.0.0.1',
      'http://127.0.0.1:*',
      'https://127.0.0.1:*',
      'capacitor://localhost',
      'ionic://localhost',
    ];

    const devOrigins = [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:8081',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
      // ✅ Tauri dev builds also use the tauri.localhost origin
      'http://tauri.localhost',
    ];

    // Réactiver uniquement les logs essentiels
    const app = tempApp;

    // Note: AppLogger sera utilisé automatiquement via app.useLogger() plus tard
    // Pour le bootstrap, on utilise le logger par défaut de NestJS

    // ✅ CRITIQUE #2: Vérification JWT_SECRET en production (WARN ONLY pour Railway)
    if (nodeEnv === 'production') {
      const jwtSecret =
        process.env.JWT_SECRET || configService.get('JWT_SECRET');
      const jwtRefreshSecret =
        process.env.JWT_REFRESH_SECRET ||
        configService.get('JWT_REFRESH_SECRET');

      if (!jwtSecret || jwtSecret.length < 32) {
        console.error(
          '⚠️ ATTENTION: JWT_SECRET manquant ou trop court en production (min 32 caractères). Le backend utilise une clé par défaut peu sécurisée.',
        );
        // NE PAS EXIT POUR LE HEALTH CHECK RAILWAY
      }

      if (!jwtRefreshSecret || jwtRefreshSecret.length < 32) {
        console.error(
          '⚠️ ATTENTION: JWT_REFRESH_SECRET manquant ou trop court en production (min 32 caractères). Le backend utilise une clé par défaut peu sécurisée.',
        );
        // NE PAS EXIT POUR LE HEALTH CHECK RAILWAY
      }
    }
    // ✅ CRITICAL: Configure the body parser JSON BEFORE all other middlewares
    // (crypto already imported at top)
    app.use(express.json({ limit: '10mb' }));
    app.use(express.urlencoded({ extended: true, limit: '10mb' }));
    // ✅ ÉLEVÉE #7: Configuration des sessions pour CSRF (AVANT les middlewares CSRF)
    // Note: express-session nécessite un store. En développement, on utilise MemoryStore par défaut.
    // En production, utiliser un store Redis ou autre pour la persistance.
    try {
      const session = require('express-session');
      const sessionSecret =
        configService.get<string>('SESSION_SECRET') ||
        crypto.randomBytes(32).toString('hex');
      app.use(
        session({
          secret: sessionSecret,
          resave: false,
          saveUninitialized: false,
          cookie: {
            secure: nodeEnv === 'production', // HTTPS uniquement en production
            httpOnly: true, // Protection XSS
            sameSite: 'strict', // Protection CSRF
            maxAge: 24 * 60 * 60 * 1000, // 24 heures
          },
          name: 'mediqora.sid', // Nom de cookie personnalisé
        }),
      );
    } catch (error) {
      // Si express-session n'est pas installé ou a un problème, continuer sans sessions
    }
    // ✅ CRITIQUE #3: Middleware pour générer nonces CSP (avant Helmet)
    app.use((req: any, res: any, next: any) => {
      res.locals.nonce = crypto.randomBytes(16).toString('base64');
      next();
    });

    // Security configuration - Protection contre les cyberattaques
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: [
              "'self'",
              (req: any, res: any) => `'nonce-${res.locals.nonce}'`,
            ], // ✅ CRITIQUE #3: Nonces au lieu de unsafe-inline
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'"],
            fontSrc: ["'self'"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'"],
            frameSrc: ["'none'"],
          },
        },
        crossOriginEmbedderPolicy: false, // ✅ Permettre les images cross-origin
        crossOriginOpenerPolicy: true,
        crossOriginResourcePolicy: false, // ✅ Permettre les fichiers statiques (photos) depuis le frontend
        referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
        hsts: {
          maxAge: 63072000,
          includeSubDomains: true,
          preload: true,
        },
        noSniff: true,
        xssFilter: true,
        frameguard: { action: 'deny' },
      }),
    );

    if (nodeEnv === 'production') {
      app.use(
        helmet.hsts({
          maxAge: 63072000, // 2 years in seconds
          includeSubDomains: true,
          preload: true,
        }),
      );
    }

    // ✅ 4.5: Compression optimisée avec niveau et threshold
    app.use(
      compression({
        filter: (req: any, res: any) => {
          if (req.headers['x-no-compression']) {
            return false;
          }
          return compression.filter(req, res);
        },
        level: 6, // Niveau de compression (0-9, 6 = bon équilibre)
        threshold: 1024, // Seuil minimum (1KB) - ne compresse que les réponses > 1KB
      }),
    );

    // ✅ Servir les fichiers statiques (photos de profil) avec headers CORS
    app.use(
      '/uploads/*path', // ✅ Version moderne pour path-to-regexp
      (req: any, res: any, next: any) => {
        // Ajouter les headers CORS pour les fichiers statiques
        const origin = req.headers.origin;

        const isAllowed = isAllowedCorsOrigin(
          origin,
          allowedOrigins,
          devOrigins,
          nodeEnv,
        );

        if (origin && isAllowed) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Access-Control-Allow-Credentials', 'true');
        }

        // Headers pour les images
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        next();
      },
      express.static(path.join(__dirname, '..', 'uploads')),
    );
    // Request size limits - Protection contre les attaques DoS
    app.use((req: any, res: any, next: any) => {
      if (
        req.headers['content-length'] &&
        parseInt(req.headers['content-length']) > 10 * 1024 * 1024
      ) {
        // 10MB limit
        res.status(413).send('Payload too large');
        return;
      }
      next();
    });

    // ✅ CORS robuste et sécurisé (restreint aux domaines officiels)
    app.enableCors({
      origin: (
        origin: string | undefined,
        callback: (error: Error | null, allow?: boolean) => void,
      ) => {
        // ✅ CRIT-01: pass nodeEnv so private LAN is blocked in production
        if (isAllowedCorsOrigin(origin, allowedOrigins, devOrigins, nodeEnv)) {
          callback(null, true);
          return;
        }

        // Refuser proprement sans transformer un preflight OPTIONS en 500.
        // Le navigateur bloquera l'appel faute de headers CORS, mais l'API ne
        // polluera plus les logs avec une fausse Internal Server Error.
        callback(null, false);
      },
      methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
      credentials: true,
      allowedHeaders:
        'Content-Type, Accept, Authorization, X-Device-Fingerprint, X-Session-ID, X-Requested-With, X-CSRF-Token, X-Audit-Action, X-Audit-Resource, X-Audit-Resource-Id',
      exposedHeaders: 'X-Total-Count',
      maxAge: 3600,
    });

    // Global pipes - Protection contre les injections
    const validationPipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true, // ✅ HIGH-01: rejeter toute propriété non déclarée dans le DTO (anti mass-assignment)
      transform: true,
      skipMissingProperties: false,
      skipUndefinedProperties: false,
      transformOptions: {
        // ✅ SÉCURITÉ: enableImplicitConversion désactivé
        // Empêche les attaquants de contourner les validations de type
        // (ex: envoyer une string où un number est attendu)
        enableImplicitConversion: false,
      },
      disableErrorMessages: nodeEnv === 'production',
      exceptionFactory: (errors) => {
        return new BadRequestException(errors);
      },
    });

    app.useGlobalPipes(
      new TrimPipe(), // ✅ MOYEN #18: Normalisation des données (trim)
      new LowercaseEmailPipe(), // ✅ MOYEN #18: Normalisation des emails
      validationPipe,
    );

    // Global interceptors and filters
    app.useGlobalInterceptors(
      new ResponseTransformInterceptor(),
      new PerformanceInterceptor(),
    );
    // ✅ HAUTE #8: AllExceptionsFilter avec ConfigService requis
    app.useGlobalFilters(new AllExceptionsFilter(configService));

    // Swagger configuration (development only)
    if (nodeEnv !== 'production') {
      // ✅ MED-04: Protéger Swagger par Basic-Auth en staging (SWAGGER_PASS requis)
      const swaggerPass = configService.get<string>('SWAGGER_PASS', '');
      const swaggerUser = configService.get<string>('SWAGGER_USER', 'admin');
      if (swaggerPass) {
        app.use('/api/docs', (req: any, res: any, next: any) => {
          const authHeader: string | undefined = req.headers['authorization'];
          if (!authHeader || !authHeader.startsWith('Basic ')) {
            res.setHeader(
              'WWW-Authenticate',
              'Basic realm="MediQora API Docs"',
            );
            return res.status(401).send('Authentication required');
          }
          const decoded = Buffer.from(authHeader.slice(6), 'base64').toString(
            'utf8',
          );
          const colonIdx = decoded.indexOf(':');
          const user = decoded.slice(0, colonIdx);
          const pass = decoded.slice(colonIdx + 1);
          if (user !== swaggerUser || pass !== swaggerPass) {
            res.setHeader(
              'WWW-Authenticate',
              'Basic realm="MediQora API Docs"',
            );
            return res.status(401).send('Invalid credentials');
          }
          next();
        });
      }

      const swaggerConfig = new DocumentBuilder()
        .setTitle('MediQora API')
        .setDescription('Documentation API MediQora')
        .setVersion('1.0')
        .addBearerAuth(
          { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          'JWT',
        )
        .addTag('Auth', 'Authentification et gestion des utilisateurs')
        .addTag('Patients', 'Gestion des patients')
        .addTag('Consultations', 'Gestion des consultations médicales')
        .addTag('Dossiers', 'Gestion des dossiers médicaux')
        .build();

      const document = SwaggerModule.createDocument(app, swaggerConfig);
      SwaggerModule.setup('api/docs', app, document);
    }

    // Global prefix
    app.setGlobalPrefix('api'); // ✅ Railway cherche /api/health, donc on laisse le préfixe s'appliquer.

    // Prefer AppLogger as Nest logger and expose it globally for legacy code
    try {
      // AppLogger is a request/transient-scoped provider. Using app.get() here
      // can throw InvalidClassScopeException. Use app.resolve() which supports
      // resolving scoped providers and returns a promise.
      const appLogger = await app.resolve(AppLogger);
      app.useLogger(appLogger);
      (globalThis as any).__APP_LOGGER = appLogger;
    } catch (e) {
      // ignore if AppLogger not available yet or resolution failed
      // (application will continue to run with Nest default logger)
    }

    // ─────────────────────────────────────────────────────────
    // ✅ FIX (2026-08-12) : Socket.IO + early-binding
    // En mode `useEarlyBinding`, le serveur HTTP est créé manuellement AVANT
    // NestFactory (health check actif). `app.init()` ne monte alors jamais
    // Socket.IO sur ce serveur → 404 sur `/api/socket.io`.
    // On fournit un IoAdapter qui force l'utilisation de `httpServer` existant
    // AVANT `app.init()`, afin que les gateways créent leurs serveurs Socket.IO
    // avec `new Server(httpServer, { path: '/api/socket.io' })`.
    // ─────────────────────────────────────────────────────────
    if (useEarlyBinding && httpServer) {
      try {
        const { IoAdapter } = await import('@nestjs/platform-socket.io');
        const httpServerRef = httpServer;
        class FixedHttpServerIoAdapter extends IoAdapter {
          override createIOServer(port: any, options?: any): any {
            // Toujours attacher au serveur HTTP existant (path géré par les gateways)
            const opts = { ...(options || {}), cors: options?.cors ?? true };
            return new (require('socket.io').Server)(httpServerRef as any, opts);
          }
        }
        app.useWebSocketAdapter(new FixedHttpServerIoAdapter(app as any));
        console.log(`✅ Socket.IO adapter bound to existing HTTP server (early-binding)`);
      } catch (socketCfgErr: any) {
        console.error(
          '[BOOTSTRAP] ⚠️ Socket.IO adapter setup failed (non bloquant):',
          socketCfgErr instanceof Error ? socketCfgErr.message : socketCfgErr,
        );
      }
    }

    // Finish configuration and initialize app logic
    let initWarnTimeout: NodeJS.Timeout | undefined;
    try {
      const initPromise = useEarlyBinding
        ? app.init()
        : app.listen(port, '0.0.0.0');
      initWarnTimeout = setTimeout(() => {
        console.warn(
          useEarlyBinding
            ? '[BOOTSTRAP] app.init() dépasse 60s. La startup gate reste active jusqu’à la fin complète de l’initialisation NestJS.'
            : '[BOOTSTRAP] NestJS listen/init dépasse 60s. Cloud Run ne verra pas le port ouvert tant que l’initialisation complète n’est pas terminée.',
        );
      }, 60000);
      await initPromise;
      if (initWarnTimeout) {
        clearTimeout(initWarnTimeout);
        initWarnTimeout = undefined;
      }
      appReady = true;

      if (shouldLog('log')) {
        console.log(`✅ Application NestJS fully initialized on 0.0.0.0:${port}`);
        console.log(`📚 Documentation API: http://0.0.0.0:${port}/api/docs`);
      }
    } catch (listenError) {
      if (initWarnTimeout) {
        clearTimeout(initWarnTimeout);
      }
      lastInitError =
        listenError instanceof Error
          ? `${listenError.name}: ${listenError.message}`
          : String(listenError);
      logStructuredBootstrapError('app.init', listenError);
      console.error(
        '[BOOTSTRAP] Error during app.init():',
        listenError instanceof Error ? listenError.message : listenError,
      );
      console.warn(
        '[BOOTSTRAP] Keeping startup gate active because NestJS initialization did not complete.',
      );
    }
  } catch (error) {
    // ✅ CRITICAL: Graceful degradation - continue serving health even if NestJS fails
    logStructuredBootstrapError('bootstrap.catch', error);
    console.error(
      '[BOOTSTRAP] ❌ NestJS initialization error (but healthcheck remains active):',
    );
    if (error instanceof Error) {
      console.error('[ERROR-MESSAGE]', error.message);
      console.error('[ERROR-STACK]', error.stack);
    } else {
      console.error('[ERROR]', error);
    }
    console.warn(
      '[BOOTSTRAP] ⚠️ DEGRADED MODE: Express server active for health checks only. Full API unavailable.',
    );
    // Exit gracefully - httpServer should still be listening on the port
  }
}

bootstrap().catch((error) => {
  logStructuredBootstrapError('bootstrap.fatal', error);
  console.error('[BOOTSTRAP-FATAL] Caught fatal error in bootstrap:');
  if (error instanceof Error) {
    console.error('[BOOTSTRAP-FATAL-MESSAGE]', error.message);
    console.error('[BOOTSTRAP-FATAL-STACK]', error.stack);
  } else {
    console.error('[BOOTSTRAP-FATAL-ERROR]', error);
  }
  console.error(
    '[BOOTSTRAP-FATAL] Application running in limited mode - health endpoint should still be available.',
  );
  process.exit(1);
});
