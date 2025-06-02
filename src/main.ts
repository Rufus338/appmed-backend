import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppLogger } from './common/logger/logger.service';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  const logger = app.get(AppLogger);
  app.useLogger(logger);

  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');

  // Security configuration
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: true,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  if (nodeEnv === 'production') {
    app.use(
      helmet.hsts({
        maxAge: 63072000, // 2 years in seconds
        includeSubDomains: true,
        preload: true,
      }),
    );
  }

  app.use(compression());

  // Request size limits
  app.use(compression());
  app.use((req, res, next) => {
    if (req.headers['content-length'] && 
        parseInt(req.headers['content-length']) > 10 * 1024 * 1024) { // 10MB limit
      res.status(413).send('Payload too large');
      return;
    }
    next();
  });

  // CORS configuration
  const corsOrigin = configService.get<string>('CORS_ORIGIN', '');
  const allowedOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter((o) => o);

  app.enableCors({
    origin: nodeEnv === 'production' ? allowedOrigins : true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['X-Total-Count'],
    maxAge: 3600,
  });

  // Global pipes
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      disableErrorMessages: nodeEnv === 'production',
    }),
  );

  // Global interceptors and filters
  app.useGlobalInterceptors(new ResponseTransformInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());

  // Swagger configuration (development only)
  if (nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('AppMed API')
      .setDescription('Documentation API AppMed')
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

  // Health check endpoint
  const server = app.getHttpAdapter().getInstance();
  server.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      env: nodeEnv,
      version: process.env.npm_package_version,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    });
  });

  // Global prefix
  app.setGlobalPrefix('api');

  // Start server
  const port = Number(configService.get('PORT')) || 3000;
  await app.listen(port);
  logger.log(`AppMed listening on port ${port} in ${nodeEnv} mode`);
}

bootstrap().catch((error) => {
  console.error('Application failed to start:', error);
  process.exit(1);
});
