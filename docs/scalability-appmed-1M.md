# 📊 Rapport d'Audit de Scalabilité - AppMed
## Plan Technique Complet pour Supporter ≥ 1 000 000 d'Utilisateurs Actifs

**Date** : 2024-12-19  
**Version** : 1.0  
**Auteur** : Expert Architecture Distribuée (30+ ans d'expérience)

---

## 📋 Table des Matières

1. [Executive Summary](#executive-summary)
2. [Architecture Actuelle & Audit](#architecture-actuelle--audit)
3. [Dimensionnement & Capacity Planning](#dimensionnement--capacity-planning)
4. [Plan d'Architecture Cible](#plan-darchitecture-cible)
5. [Checklist d'Actions Priorisées](#checklist-dactions-priorisées)
6. [Plan de Test de Montée en Charge](#plan-de-test-de-montée-en-charge)
7. [Plan de Mise en Production Progressif](#plan-de-mise-en-production-progressif)
8. [Observabilité & SRE](#observabilité--sre)
9. [Plan de Sécurité à l'Échelle](#plan-de-sécurité-à-léchelle)
10. [Estimation de Coûts](#estimation-de-coûts)
11. [Plan de Sauvegarde & DR](#plan-de-sauvegarde--dr)
12. [Appendices](#appendices)

---

## 1. Executive Summary

AppMed est une application NestJS avec PostgreSQL/TypeORM en architecture multi-tenant où chaque structure de santé (User) isole ses données via `user.id`. L'architecture actuelle peut supporter quelques milliers d'utilisateurs simultanés mais nécessite des modifications majeures pour atteindre 1M+ utilisateurs actifs.

**Points Critiques Identifiés** :
- Pool de connexions DB trop petit (10 connexions)
- Absence de read replicas PostgreSQL
- Pas de connection pooling externe (PgBouncer)
- Queues Bull commentées (pas de traitement asynchrone)
- Pas de CDN pour les assets statiques
- Cache Redis optionnel (fallback mémoire)
- Pas d'autoscaling configuré
- Monitoring limité (Sentry partiel)

**Stratégie Recommandée** : Transformation progressive vers une architecture distribuée avec scaling horizontal, read replicas, caching stratégique, queues asynchrones, et observabilité complète. Estimation : 6-9 mois pour mise en place complète.

---

## 2. Architecture Actuelle & Audit

### 2.1 Architecture Actuelle

```
┌─────────────────────────────────────────────────────────────┐
│                    CLIENT (Frontend React)                   │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTP/HTTPS
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              NestJS Application (Monolithique)                │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Main Module : app.module.ts                         │   │
│  │  - TypeORM avec pool: 10 connexions                  │   │
│  │  - Cache: Redis (optionnel) / Memory (fallback)      │   │
│  │  - Rate Limiting: ThrottlerModule (100 req/min)      │   │
│  │  - Queues: Bull (COMMENTÉES)                         │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                               │
│  Modules Métier:                                              │
│  - Auth, User, Staff, Patient                                │
│  - Consultation, DossierMedical, Ordonnance                  │
│  - Examens, Hospitalization, ActeChirurgical                │
│  - Pharmacie, Facturation, Nurse, WaitingQueue              │
│  - IA, Dashboard, Email, Notification                       │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              PostgreSQL (Instance Unique)                     │
│  - Database: appmed_db                                        │
│  - Multi-tenant: via user.id (isolation logic)              │
│  - Synchronize: false (migrations manuelles)                │
│  - Pas de read replicas                                      │
│  - Pas de sharding                                           │
└─────────────────────────────────────────────────────────────┘
```

**Fichiers Clés Analysés** :
- `src/main.ts` : Configuration serveur, middlewares sécurité
- `src/app.module.ts` : Module principal avec configuration TypeORM
- `src/data-source.ts` : Configuration DataSource TypeORM
- `src/config/database.config.ts` : Pool size = 10 (par défaut)
- `src/config/redis.config.ts` : Configuration Redis optionnelle
- `src/common/middleware/tenant.middleware.ts` : Isolation multi-tenant

### 2.2 Goulots d'Étranglement Identifiés

#### 🔴 CRITIQUE - Base de Données

**Problème 1 : Pool de Connexions Trop Petit**
```typescript
// src/app.module.ts:252
extra: {
  max: 10,  // ❌ TROP PETIT pour 1M users
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
}
```

**Impact** : Avec 1M utilisateurs actifs et ~10% de charge simultanée (100K concurrent), 10 connexions = 10 000 requêtes/requête. Latence explosera.

**Preuve** :
```bash
# Test actuel de connexions
SELECT count(*) FROM pg_stat_activity WHERE state = 'active';
```

**Problème 2 : Pas de Read Replicas**
- Toutes les lectures passent par la DB principale
- Pas de distribution de charge
- Risque de saturation des I/O disque

**Problème 3 : Pas de Connection Pooling Externe**
- TypeORM pool direct vers PostgreSQL
- Pas de PgBouncer/PgPool-II
- Connexions longues consomment ressources

#### 🟡 ÉLEVÉ - Traitement Synchrone

**Problème 4 : Queues Bull Commentées**
```typescript
// src/queue/queue.module.ts:24-43
// BullModule.forRootAsync({ ... })  // ❌ COMMENTÉ
```

**Impact** : 
- Génération PDF/Excel en synchrone → blocage requests
- Emails envoyés synchrone → latence élevée
- Exports bloquent le serveur

**Problème 5 : Pas de Worker Threads pour CPU-Bound**
- Node.js event loop bloqué par CPU-intensive tasks
- Pas d'isolation des tâches lourdes

#### 🟡 ÉLEVÉ - Cache & Performance

**Problème 6 : Cache Redis Optionnel**
```typescript
// src/app.module.ts:167-180
if (nodeEnv === 'production' && redisHost) {
  // Redis utilisé
} else {
  // Fallback mémoire ❌
}
```

**Impact** : Cache mémoire non partagé entre instances, pas de persistence.

**Problème 7 : Pas de CDN pour Assets**
```typescript
// src/main.ts:144-165
app.use('/uploads', express.static(...));  // ❌ Servi par NestJS
```

**Impact** : Serveur application sert fichiers statiques, consomme bande passante.

#### 🟡 ÉLEVÉ - Multi-Tenant

**Problème 8 : Isolation Logic-Based**
```typescript
// src/common/middleware/tenant.middleware.ts
(req as any).tenantId = staff.user.id;  // Filtrage via WHERE clause
```

**Impact** :
- Tous les tenants partagent même DB
- Risque de requêtes croisées (bugs)
- Pas de performance isolation

**Recommandation** : Évaluer sharding par tenant pour gros tenants.

#### 🟢 MOYEN - Monitoring & Observabilité

**Problème 9 : Monitoring Partiel**
- Sentry pour erreurs seulement
- Pas de métriques Prometheus complètes
- Pas de traces distribuées (OpenTelemetry)
- Logs non centralisés

**Problème 10 : Pas d'Alerting**
- Pas de PagerDuty/AlertManager configuré
- Pas de seuils automatiques

### 2.3 Métriques d'Utilisation Estimées

**Définition Utilisateur Actif** :
- **Daily Active Users (DAU)** : Utilisateur qui fait ≥1 action/jour
- **Weekly Active Users (WAU)** : ≥1 action/semaine  
- **Monthly Active Users (MAU)** : ≥1 action/mois

**Hypothèses pour 1M MAU** :
- **DAU** : ~200K (20% de MAU actif/jour)
- **Peak Concurrent** : ~20K (10% de DAU simultané)
- **Sessions par jour** : ~400K (2 sessions/DAU en moyenne)

**RPS Estimés** :
- **Baseline** : 50 RPS (charge normale)
- **Peak** : 250 RPS (5× baseline - heures ouvrables)
- **Burst** : 750 RPS (15× baseline - pic d'activité)

**Ratio Lecture/Écriture** :
- **Reads** : 85% (listes patients, consultations, dashboard)
- **Writes** : 15% (création consultation, ordonnance, paiement)

**Estimations par Endpoint** :
```
GET /api/patients           : 30% des requests
GET /api/consultations      : 25% des requests
GET /api/dashboard          : 15% des requests
POST /api/consultations     : 10% des requests
POST /api/ordonnances       : 8% des requests
Autres                      : 12% des requests
```

### 2.4 Tests de Détection de Bottlenecks

#### Test 1 : Connexions DB
```bash
# Se connecter à PostgreSQL
psql -h localhost -U postgres -d appmed_db

# Vérifier connexions actives
SELECT 
  count(*) as total_connections,
  count(*) FILTER (WHERE state = 'active') as active,
  count(*) FILTER (WHERE state = 'idle') as idle,
  max_conn as max_allowed
FROM pg_stat_activity, 
     (SELECT setting::int as max_conn FROM pg_settings WHERE name = 'max_connections') sub;

# Vérifier connexions par application
SELECT application_name, count(*) 
FROM pg_stat_activity 
WHERE datname = 'appmed_db'
GROUP BY application_name;
```

#### Test 2 : File Descriptors
```bash
# Linux/Mac
ulimit -n  # Limite actuelle
lsof -p $(pgrep -f "node.*main.js") | wc -l  # Utilisation actuelle

# Windows (PowerShell)
Get-Process -Name node | Select-Object -ExpandProperty HandleCount
```

#### Test 3 : Latence Queries
```sql
-- Activer log des queries lentes
ALTER DATABASE appmed_db SET log_min_duration_statement = 1000;  -- 1 seconde

-- Vérifier queries lentes
SELECT 
  query,
  calls,
  total_exec_time,
  mean_exec_time,
  max_exec_time
FROM pg_stat_statements
ORDER BY mean_exec_time DESC
LIMIT 20;
```

#### Test 4 : N+1 Queries Detection
```typescript
// Activer logging TypeORM
// src/app.module.ts:248
logging: ['query', 'error'],  // Temporaire pour debug

// Pattern N+1 typique:
// 1 query pour liste patients
// N queries pour consultations de chaque patient
```

#### Test 5 : Memory Leaks
```bash
# Monitorer mémoire Node.js
node --inspect dist/main.js

# Ou avec clinic.js
npm install -g clinic
clinic doctor -- node dist/main.js
```

---

## 3. Dimensionnement & Capacity Planning

### 3.1 Scénarios de Charge

| Scénario | Utilisateurs Concurrents | RPS | Utilisation DB | Pics |
|----------|-------------------------|-----|----------------|------|
| **Baseline** | 5K | 50 | 30% | Heures creuses |
| **Peak** | 20K | 250 | 70% | 9h-17h |
| **Burst** | 60K | 750 | 95% | Événement exceptionnel |

### 3.2 Dimensionnement Application Layer

#### Calcul RPS par Instance

**Hypothèses** :
- 1 instance NestJS = 2 vCPU, 4GB RAM
- Latence moyenne = 100ms (p95)
- Throughput max = 500 req/s par instance (avec cache)

**Calcul Baseline** :
```
50 RPS ÷ 500 req/s/instance = 0.1 instance
→ Minimum 1 instance (redondance)
→ Recommandé : 2 instances
```

**Calcul Peak** :
```
250 RPS ÷ 500 req/s/instance = 0.5 instance
→ Minimum 1 instance
→ Recommandé : 3-4 instances (headroom)
```

**Calcul Burst** :
```
750 RPS ÷ 500 req/s/instance = 1.5 instances
→ Minimum 2 instances
→ Recommandé : 5-6 instances (autoscaling)
```

#### Dimensionnement Final Application

| Métrique | Baseline | Peak | Burst |
|----------|----------|------|-------|
| **Instances NestJS** | 2 | 4 | 6 |
| **vCPU total** | 4 | 8 | 12 |
| **RAM total** | 8GB | 16GB | 24GB |
| **File Descriptors/instance** | 10K | 10K | 10K |
| **Threads Worker** | 2 | 4 | 6 |

### 3.3 Dimensionnement Base de Données

#### Calcul Connexions PostgreSQL

**Formule** : `connections = (RPS × avg_query_time_ms) / 1000 + buffer`

**Baseline** :
```
(50 RPS × 50ms) / 1000 = 2.5 connexions actives
+ Buffer 50% = 4 connexions
→ Pool TypeORM : 10 connexions (suffisant)
```

**Peak** :
```
(250 RPS × 50ms) / 1000 = 12.5 connexions actives
+ Buffer 50% = 19 connexions
→ Pool TypeORM : 25 connexions par instance
→ 4 instances × 25 = 100 connexions totales
```

**Burst** :
```
(750 RPS × 50ms) / 1000 = 37.5 connexions actives
+ Buffer 50% = 56 connexions
→ Pool TypeORM : 60 connexions par instance
→ 6 instances × 60 = 360 connexions totales
```

**⚠️ PROBLÈME** : PostgreSQL par défaut = 100 connexions max. Il faut augmenter.

#### Dimensionnement PostgreSQL

**Instance Primary (Writer)** :
```
Rôle : Écritures uniquement (15% des requests)
Connexions : 100 (max_connections = 200)
vCPU : 8 cores
RAM : 32GB
Disque : 500GB SSD (IOPS: 3000)
Backup : Daily snapshots
```

**Read Replicas (2×)** :
```
Rôle : Lectures (85% des requests)
Connexions : 150 chacune (max_connections = 200)
vCPU : 8 cores
RAM : 32GB
Disque : 500GB SSD (IOPS: 3000)
```

**Connection Pooler (PgBouncer)** :
```
Mode : Transaction pooling
Pool size : 200 connexions par instance
Instances : 2 (HA)
→ Total pooled connections : 400
→ Backend connections : 100 (Primary) + 150×2 (Replicas) = 400
```

#### Taille Disque Estimée

**Calcul par Tenant (Structure)** :
```
Patients : 10 000 × 2KB = 20MB
Consultations : 100 000 × 5KB = 500MB
Examens : 50 000 × 10KB = 500MB
Dossiers : 10 000 × 20KB = 200MB
Total/tenant : ~1.2GB
```

**1000 Tenants (1M users / 1000 users/tenant)** :
```
1000 × 1.2GB = 1.2TB données
+ Indexes (30%) = 1.56TB
+ Growth 3 ans (50%) = 2.34TB
→ Recommandé : 3TB (headroom)
```

**IOPS Requis** :
```
Reads : 250 RPS × 10 queries/request × 0.85 = 2125 IOPS
Writes : 250 RPS × 3 queries/request × 0.15 = 112 IOPS
Total : ~2250 IOPS (baseline SSD = 3000 IOPS ✅)
```

### 3.4 Dimensionnement Cache Redis

**Estimation Keys** :
```
Users sessions : 20K × 5KB = 100MB
Patients cache : 10K × 2KB = 20MB
Consultations cache : 5K × 10KB = 50MB
Dashboard cache : 1K × 50KB = 50MB
Total : ~220MB
```

**Redis Configuration** :
```
Instance : Redis 7.x Cluster Mode
Nodes : 3 (1 primary + 2 replicas)
RAM : 2GB par node (6GB total)
TTL moyen : 600s (10 min)
Eviction : allkeys-lru
Throughput : 100K ops/s par node
```

### 3.5 Dimensionnement Object Storage

**Uploads Estimés** :
```
Images patients : 1M × 500KB = 500GB
PDF consultations : 10M × 2MB = 20TB
PDF ordonnances : 5M × 500KB = 2.5TB
Total : ~23TB (croissance 10%/mois)
```

**S3-Compatible Storage** :
```
Bucket : appmed-uploads
Region : Multi-region (primary + backup)
Lifecycle : 
  - Hot (0-30 jours) : Standard storage
  - Warm (31-90 jours) : Infrequent Access
  - Cold (90+ jours) : Glacier
CDN : CloudFront/Cloudflare pour distribution
```

### 3.6 Dimensionnement Queue System

**Tâches Asynchrones Estimées** :
```
Emails : 10K/jour = 0.12/s (baseline)
PDF génération : 5K/jour = 0.06/s (baseline)
Exports : 1K/jour = 0.01/s (baseline)
Total baseline : ~0.2 jobs/s
```

**Bull/Redis Queue** :
```
Queues : 
  - email (priority: high)
  - pdf (priority: medium)
  - export (priority: low)
Workers : 3 instances (1 par queue type)
Concurrency : 10 jobs/worker
Throughput : 30 jobs/s (suffisant pour peak)
```

**Alternative : Managed Queue (SQS/Azure Service Bus)** :
```
SQS Standard : 3000 messages/s (suffisant)
Dead Letter Queue : Activé
Visibility Timeout : 300s
Retention : 14 jours
```

---

## 4. Plan d'Architecture Cible

### 4.1 Architecture Cible - Vue d'Ensemble

```mermaid
graph TB
    subgraph "CDN Layer"
        CDN[CloudFront/Cloudflare]
    end
    
    subgraph "Load Balancer"
        LB[Application Load Balancer<br/>Health Checks<br/>SSL Termination]
    end
    
    subgraph "Application Layer - Auto-Scaling"
        ASG[Auto Scaling Group<br/>2-10 instances]
        APP1[NestJS Instance 1<br/>2 vCPU, 4GB RAM]
        APP2[NestJS Instance 2]
        APP3[NestJS Instance 3]
        APP4[NestJS Instance N]
        ASG --> APP1
        ASG --> APP2
        ASG --> APP3
        ASG --> APP4
    end
    
    subgraph "Cache Layer"
        REDIS[Redis Cluster<br/>3 nodes<br/>2GB RAM each]
    end
    
    subgraph "Queue Layer"
        QUEUE[Bull/Redis Queue<br/>or SQS]
        WORKER1[Worker 1<br/>Email]
        WORKER2[Worker 2<br/>PDF]
        WORKER3[Worker 3<br/>Export]
        QUEUE --> WORKER1
        QUEUE --> WORKER2
        QUEUE --> WORKER3
    end
    
    subgraph "Connection Pooler"
        PGB[PgBouncer<br/>2 instances HA]
    end
    
    subgraph "Database Layer"
        PG_PRIMARY[PostgreSQL Primary<br/>Writer<br/>8 vCPU, 32GB RAM]
        PG_REPLICA1[PostgreSQL Replica 1<br/>Reader<br/>8 vCPU, 32GB RAM]
        PG_REPLICA2[PostgreSQL Replica 2<br/>Reader<br/>8 vCPU, 32GB RAM]
        PG_PRIMARY -->|Streaming Replication| PG_REPLICA1
        PG_PRIMARY -->|Streaming Replication| PG_REPLICA2
    end
    
    subgraph "Object Storage"
        S3[S3-Compatible<br/>23TB<br/>Multi-region]
    end
    
    subgraph "Monitoring & Observability"
        PROM[Prometheus]
        GRAFANA[Grafana]
        ELK[ELK Stack<br/>Centralized Logs]
        OTEL[OpenTelemetry<br/>Distributed Tracing]
    end
    
    CDN --> LB
    LB --> ASG
    APP1 --> REDIS
    APP2 --> REDIS
    APP3 --> REDIS
    APP4 --> REDIS
    APP1 --> QUEUE
    APP2 --> QUEUE
    APP3 --> QUEUE
    APP4 --> QUEUE
    APP1 --> PGB
    APP2 --> PGB
    APP3 --> PGB
    APP4 --> PGB
    PGB --> PG_PRIMARY
    PGB --> PG_REPLICA1
    PGB --> PG_REPLICA2
    WORKER1 --> PG_PRIMARY
    WORKER2 --> S3
    WORKER3 --> S3
    APP1 --> S3
    APP2 --> S3
    ASG --> PROM
    APP1 --> OTEL
    APP2 --> OTEL
    PROM --> GRAFANA
    APP1 --> ELK
    APP2 --> ELK
```

### 4.2 Scaling Horizontal - Stratégie

#### Auto-Scaling Rules (AWS Example)

```hcl
# Terraform example
resource "aws_autoscaling_group" "appmed_app" {
  name                = "appmed-app-asg"
  vpc_zone_identifier = var.private_subnet_ids
  target_group_arns   = [aws_lb_target_group.appmed.arn]
  health_check_type   = "ELB"
  min_size            = 2
  max_size            = 10
  desired_capacity    = 2

  launch_template {
    id      = aws_launch_template.appmed.id
    version = "$Latest"
  }

  tag {
    key                 = "Name"
    value               = "appmed-app"
    propagate_at_launch = true
  }
}

resource "aws_autoscaling_policy" "scale_up_cpu" {
  name                   = "appmed-scale-up-cpu"
  autoscaling_group_name = aws_autoscaling_group.appmed_app.name
  adjustment_type        = "ChangeInCapacity"
  scaling_adjustment     = 1
  cooldown               = 300

  # Trigger si CPU > 70% pendant 5 minutes
  metric_trigger {
    metric_name   = "CPUUtilization"
    statistic     = "Average"
    threshold     = 70
    period        = 300
    evaluation_periods = 2
  }
}

resource "aws_autoscaling_policy" "scale_down_cpu" {
  name                   = "appmed-scale-down-cpu"
  autoscaling_group_name = aws_autoscaling_group.appmed_app.name
  adjustment_type        = "ChangeInCapacity"
  scaling_adjustment     = -1
  cooldown               = 600

  # Trigger si CPU < 30% pendant 15 minutes
  metric_trigger {
    metric_name   = "CPUUtilization"
    statistic     = "Average"
    threshold     = 30
    period        = 900
    evaluation_periods = 3
  }
}

resource "aws_autoscaling_policy" "scale_up_rps" {
  name                   = "appmed-scale-up-rps"
  autoscaling_group_name = aws_autoscaling_group.appmed_app.name
  adjustment_type        = "ChangeInCapacity"
  scaling_adjustment     = 2
  cooldown               = 180

  # Trigger si RPS > 400 pendant 2 minutes
  metric_trigger {
    metric_name   = "RequestCountPerTarget"
    statistic     = "Sum"
    threshold     = 400
    period        = 120
    evaluation_periods = 1
  }
}
```

#### Kubernetes Alternative (EKS)

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: appmed-app-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: appmed-app
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
  - type: Pods
    pods:
      metric:
        name: http_requests_per_second
      target:
        type: AverageValue
        averageValue: "500"
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
      - type: Percent
        value: 100
        periodSeconds: 60
      - type: Pods
        value: 2
        periodSeconds: 60
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Percent
        value: 50
        periodSeconds: 300
```

### 4.3 Services Stateless - Configuration

#### Health Checks

```typescript
// src/health/health.controller.ts - ENHANCED
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private db: TypeOrmHealthIndicator,
    private redis: RedisHealthIndicator,
    private http: HttpHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('database'),
      () => this.redis.checkHealth('redis', { timeout: 1000 }),
      () => this.http.pingCheck('api', 'https://api.appmed.com'),
    ]);
  }

  @Get('liveness')
  liveness() {
    // Simple check - app is running
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('readiness')
  async readiness() {
    // Deep check - app can serve traffic
    const checks = {
      database: await this.db.pingCheck('database'),
      redis: await this.redis.checkHealth('redis'),
    };
    
    const isReady = Object.values(checks).every(check => check.status === 'up');
    
    return {
      status: isReady ? 'ready' : 'not ready',
      checks,
      timestamp: new Date().toISOString(),
    };
  }
}
```

#### Graceful Shutdown

```typescript
// src/main.ts - ENHANCED
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // ... existing config ...
  
  // Graceful shutdown
  process.on('SIGTERM', async () => {
    console.log('SIGTERM received, starting graceful shutdown...');
    
    // Stop accepting new requests
    await app.close();
    
    // Wait for ongoing requests (max 30s)
    setTimeout(() => {
      console.log('Forced shutdown after timeout');
      process.exit(0);
    }, 30000);
  });
  
  process.on('SIGINT', async () => {
    await app.close();
    process.exit(0);
  });
  
  const port = Number(configService.get('PORT')) || 3000;
  await app.listen(port);
  
  // Enable connection draining
  app.getHttpAdapter().getInstance().on('close', () => {
    console.log('HTTP server closed, connections drained');
  });
}
```

#### Circuit Breaker Pattern

```typescript
// src/common/circuit-breaker/circuit-breaker.service.ts
import { Injectable, Logger } from '@nestjs/common';
import * as CircuitBreaker from 'opossum';

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private breakers = new Map<string, CircuitBreaker>();

  getBreaker<T>(
    name: string,
    fn: (...args: any[]) => Promise<T>,
    options?: CircuitBreaker.Options,
  ): CircuitBreaker {
    if (!this.breakers.has(name)) {
      const breaker = new CircuitBreaker(fn, {
        timeout: 3000,
        errorThresholdPercentage: 50,
        resetTimeout: 30000,
        ...options,
      });

      breaker.on('open', () => {
        this.logger.warn(`Circuit breaker ${name} OPEN`);
      });

      breaker.on('halfOpen', () => {
        this.logger.log(`Circuit breaker ${name} HALF_OPEN`);
      });

      breaker.on('close', () => {
        this.logger.log(`Circuit breaker ${name} CLOSED`);
      });

      this.breakers.set(name, breaker);
    }

    return this.breakers.get(name)!;
  }
}

// Usage in service
constructor(
  private circuitBreaker: CircuitBreakerService,
  private readonly httpService: HttpService,
) {}

async fetchExternalData(url: string) {
  const breaker = this.circuitBreaker.getBreaker(
    'external-api',
    async () => {
      const response = await this.httpService.axiosRef.get(url);
      return response.data;
    },
    { timeout: 5000 },
  );

  return breaker.fire(url);
}
```

### 4.4 Stratégie Base de Données

#### Read Replicas Configuration

```typescript
// src/config/database.config.ts - ENHANCED
export default registerAs('database', () => {
  const isProduction = process.env.NODE_ENV === 'production';
  
  return {
    // Primary (Writer)
    primary: {
      host: process.env.DB_PRIMARY_HOST || 'localhost',
      port: parseInt(process.env.DB_PRIMARY_PORT || '5432', 10),
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'appmed_db',
    },
    
    // Read Replicas
    replicas: isProduction ? [
      {
        host: process.env.DB_REPLICA1_HOST,
        port: parseInt(process.env.DB_REPLICA1_PORT || '5432', 10),
        username: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      },
      {
        host: process.env.DB_REPLICA2_HOST,
        port: parseInt(process.env.DB_REPLICA2_PORT || '5432', 10),
        username: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
      },
    ] : [],
  };
});

// src/app.module.ts - TypeORM with Replicas
TypeOrmModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => {
    const dbConfig = configService.get('database');
    const replicas = dbConfig.replicas || [];
    
    return {
      type: 'postgres',
      ...dbConfig.primary,
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: false,
      logging: false,
      extra: {
        max: parseInt(process.env.DB_POOL_SIZE || '25', 10),
        connectionTimeoutMillis: 5000,
        idleTimeoutMillis: 30000,
      },
      // Read replicas
      replication: replicas.length > 0 ? {
        master: dbConfig.primary,
        slaves: replicas,
      } : undefined,
    };
  },
}),

// Custom Repository for Read/Write Split
// src/common/repositories/read-write.repository.ts
@Injectable()
export class ReadWriteRepository<T> {
  constructor(
    private readonly repository: Repository<T>,
    private readonly dataSource: DataSource,
  ) {}

  // Force read from replica
  async findFromReplica(options: FindManyOptions<T>): Promise<T[]> {
    const queryRunner = this.dataSource.createQueryRunner('slave');
    try {
      return await queryRunner.manager.find(this.repository.target, options);
    } finally {
      await queryRunner.release();
    }
  }

  // Force write to primary
  async saveToPrimary(entity: T): Promise<T> {
    const queryRunner = this.dataSource.createQueryRunner('master');
    try {
      return await queryRunner.manager.save(entity);
    } finally {
      await queryRunner.release();
    }
  }
}
```

#### Connection Pooling avec PgBouncer

**Configuration PgBouncer** (`/etc/pgpool/pgbouncer.ini`):
```ini
[databases]
appmed_db = host=postgres-primary.example.com port=5432 dbname=appmed_db

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = 6432
auth_type = md5
auth_file = /etc/pgbouncer/userlist.txt

# Pool configuration
pool_mode = transaction
max_client_conn = 1000
default_pool_size = 25
min_pool_size = 5
reserve_pool_size = 5
reserve_pool_timeout = 3

# Connection limits
max_db_connections = 100
max_user_connections = 100

# Performance
server_round_robin = 1
server_check_query = SELECT 1
server_check_delay = 30

# Logging
log_connections = 1
log_disconnections = 1
log_pooler_errors = 1
```

**Mise à jour App pour utiliser PgBouncer** :
```typescript
// src/app.module.ts
const dbConfig = {
  type: 'postgres',
  host: process.env.PGBOUNCER_HOST || 'localhost',  // PgBouncer au lieu de PostgreSQL direct
  port: parseInt(process.env.PGBOUNCER_PORT || '6432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // ...
};
```

#### Partitioning par Tenant (Optionnel pour Gros Tenants)

```sql
-- Exemple: Partitioning consultations par tenant_id
-- ATTENTION: Nécessite migration complexe

CREATE TABLE consultations_partitioned (
  id SERIAL,
  tenant_id INTEGER NOT NULL,
  patient_id INTEGER NOT NULL,
  -- ... autres colonnes
  created_at TIMESTAMP NOT NULL
) PARTITION BY HASH (tenant_id);

-- Créer 10 partitions
CREATE TABLE consultations_partition_0 PARTITION OF consultations_partitioned
  FOR VALUES WITH (MODULUS 10, REMAINDER 0);
-- ... répéter pour 1-9
```

**⚠️ Recommandation** : Éviter partitioning initialement, utiliser indexes sur `user.id` (tenant_id).

#### Indexes Critiques

```sql
-- Indexes existants (vérifier)
CREATE INDEX IF NOT EXISTS idx_patient_user_id ON patient(user_id);
CREATE INDEX IF NOT EXISTS idx_consultation_patient_id ON consultation(patient_id);
CREATE INDEX IF NOT EXISTS idx_consultation_created_at ON consultation(created_at DESC);

-- Indexes supplémentaires recommandés
CREATE INDEX IF NOT EXISTS idx_consultation_user_id ON consultation(patient_id) 
  WHERE EXISTS (SELECT 1 FROM patient p WHERE p.id = consultation.patient_id AND p.user_id = ?);
  
-- Composite index pour requêtes fréquentes
CREATE INDEX IF NOT EXISTS idx_consultation_user_date 
  ON consultation(patient_id, created_at DESC) 
  INCLUDE (id, medecin_id, motif);

-- Full-text search sur consultations
CREATE INDEX IF NOT EXISTS idx_consultation_notes_fts 
  ON consultation USING GIN (to_tsvector('french', coalesce(notes, '')));
```

### 4.5 Cache Strategy

#### Redis Key Design

```typescript
// src/common/cache/cache-keys.ts
export class CacheKeys {
  // Pattern: {entity}:{id}:{version}
  static user(id: number): string {
    return `user:${id}:v1`;
  }

  static patient(tenantId: number, patientId: number): string {
    return `patient:${tenantId}:${patientId}:v1`;
  }

  static patientList(tenantId: number, page: number, limit: number, filters: string): string {
    const filterHash = createHash('md5').update(filters).digest('hex').substring(0, 8);
    return `patients:${tenantId}:page:${page}:limit:${limit}:${filterHash}:v1`;
  }

  static consultation(tenantId: number, consultationId: number): string {
    return `consultation:${tenantId}:${consultationId}:v1`;
  }

  static dashboard(tenantId: number, date: string): string {
    return `dashboard:${tenantId}:${date}:v1`;
  }

  // TTLs
  static readonly TTL = {
    USER: 3600, // 1h
    PATIENT: 1800, // 30min
    PATIENT_LIST: 300, // 5min
    CONSULTATION: 3600, // 1h
    DASHBOARD: 300, // 5min
  };
}
```

#### Cache Invalidation Strategy

```typescript
// src/common/cache/cache-invalidation.service.ts
@Injectable()
export class CacheInvalidationService {
  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private readonly cacheKeys: CacheKeys,
  ) {}

  async invalidatePatient(tenantId: number, patientId: number) {
    const keys = [
      this.cacheKeys.patient(tenantId, patientId),
      // Invalider toutes les listes de patients (wildcard)
      `patients:${tenantId}:*`,
    ];
    
    await Promise.all(keys.map(key => this.cacheManager.del(key)));
  }

  async invalidateConsultation(tenantId: number, consultationId: number) {
    const keys = [
      this.cacheKeys.consultation(tenantId, consultationId),
      `dashboard:${tenantId}:*`, // Dashboard peut inclure consultations
    ];
    
    await Promise.all(keys.map(key => this.cacheManager.del(key)));
  }

  // Invalidation en masse (ex: après migration)
  async invalidateTenant(tenantId: number) {
    const pattern = `*:${tenantId}:*`;
    // Redis SCAN + DEL pour chaque key matching pattern
    // Implémentation dépend de la lib Redis utilisée
  }
}
```

#### Cache-Aside Pattern Implementation

```typescript
// src/patient/patient.service.ts - ENHANCED
async findOne(tenantId: number, patientId: number): Promise<Patient> {
  const cacheKey = this.cacheKeys.patient(tenantId, patientId);
  
  // 1. Check cache
  const cached = await this.cacheManager.get<Patient>(cacheKey);
  if (cached) {
    return cached;
  }

  // 2. Fetch from DB
  const patient = await this.patientRepo.findOne({
    where: { id: patientId, user: { id: tenantId } },
    relations: ['consultations'], // Optionnel selon besoin
  });

  if (!patient) {
    throw new NotFoundException('Patient not found');
  }

  // 3. Store in cache
  await this.cacheManager.set(
    cacheKey,
    patient,
    this.cacheKeys.TTL.PATIENT,
  );

  return patient;
}
```

### 4.6 Message Broker & Background Jobs

#### Bull Queue Configuration

```typescript
// src/queue/queue.module.ts - ACTIVATED
import { BullModule } from '@nestjs/bull';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get('REDIS_PORT', 6379),
          password: configService.get('REDIS_PASSWORD'),
          // Connection pooling
          maxRetriesPerRequest: 3,
          enableReadyCheck: true,
          enableOfflineQueue: false,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: {
            age: 86400, // 24h
            count: 1000,
          },
          removeOnFail: {
            age: 604800, // 7 jours
          },
        },
        settings: {
          stalledInterval: 30000,
          maxStalledCount: 1,
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: 'email', defaultJobOptions: { priority: 1 } },
      { name: 'pdf', defaultJobOptions: { priority: 2 } },
      { name: 'export', defaultJobOptions: { priority: 3 } },
      { name: 'notification', defaultJobOptions: { priority: 1 } },
    ),
    // ... autres imports
  ],
})
export class QueueModule {}
```

#### Worker Implementation

```typescript
// src/queue/processors/pdf.processor.ts
import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import * as PDFDocument from 'pdfkit';

@Processor('pdf')
export class PdfProcessor {
  private readonly logger = new Logger(PdfProcessor.name);

  @Process('generate-consultation')
  async handleConsultationPdf(job: Job<{ consultationId: number; tenantId: number }>) {
    const { consultationId, tenantId } = job.data;
    
    this.logger.log(`Generating PDF for consultation ${consultationId}`);
    
    try {
      // Fetch consultation data
      const consultation = await this.consultationService.findOne(tenantId, consultationId);
      
      // Generate PDF
      const pdfBuffer = await this.generatePdf(consultation);
      
      // Upload to S3
      const s3Key = `consultations/${tenantId}/${consultationId}.pdf`;
      await this.s3Service.upload(s3Key, pdfBuffer);
      
      // Update consultation with PDF URL
      await this.consultationService.updatePdfUrl(consultationId, s3Key);
      
      this.logger.log(`PDF generated successfully for consultation ${consultationId}`);
      
      return { success: true, s3Key };
    } catch (error) {
      this.logger.error(`Failed to generate PDF: ${error.message}`, error.stack);
      throw error; // Retry job
    }
  }

  private async generatePdf(consultation: Consultation): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument();
      const buffers: Buffer[] = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      // PDF content
      doc.fontSize(20).text('Consultation Médicale', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Patient: ${consultation.patient.firstName} ${consultation.patient.lastName}`);
      doc.text(`Date: ${consultation.createdAt.toLocaleDateString()}`);
      
      doc.end();
    });
  }
}
```

#### Worker Threads pour CPU-Bound Tasks

```typescript
// src/common/workers/pdf-worker.worker.ts
import { parentPort, workerData } from 'worker_threads';
import * as PDFDocument from 'pdfkit';

interface WorkerData {
  consultationData: any;
}

async function generatePdf(data: WorkerData) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument();
    const buffers: Buffer[] = [];

    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    // Heavy PDF generation
    // ... PDF content generation

    doc.end();
  });
}

// Worker entry point
if (parentPort) {
  generatePdf(workerData)
    .then(result => parentPort!.postMessage({ success: true, buffer: result }))
    .catch(error => parentPort!.postMessage({ success: false, error: error.message }));
}
```

### 4.7 Object Storage & CDN

#### S3 Integration

```typescript
// src/common/storage/s3.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private readonly s3Client: S3Client;
  private readonly bucket: string;

  constructor(private configService: ConfigService) {
    this.s3Client = new S3Client({
      region: this.configService.get('AWS_REGION'),
      credentials: {
        accessKeyId: this.configService.get('AWS_ACCESS_KEY_ID'),
        secretAccessKey: this.configService.get('AWS_SECRET_ACCESS_KEY'),
      },
    });
    this.bucket = this.configService.get('AWS_S3_BUCKET');
  }

  async upload(key: string, buffer: Buffer, contentType?: string): Promise<string> {
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType || 'application/octet-stream',
        ServerSideEncryption: 'AES256',
      });

      await this.s3Client.send(command);
      this.logger.log(`File uploaded to S3: ${key}`);

      return key;
    } catch (error) {
      this.logger.error(`Failed to upload to S3: ${error.message}`, error.stack);
      throw error;
    }
  }

  async getSignedUrl(key: string, expiresIn: number = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    return getSignedUrl(this.s3Client, command, { expiresIn });
  }
}
```

#### CDN Configuration (CloudFront/Cloudflare)

```typescript
// src/main.ts - Remove static file serving
// DELETE: app.use('/uploads', express.static(...));

// Use CDN URL instead
app.use('/uploads', (req, res) => {
  const cdnUrl = `${process.env.CDN_BASE_URL}${req.path}`;
  res.redirect(301, cdnUrl);
});
```

### 4.8 Pagination Cursor-Based

```typescript
// src/common/pagination/cursor-pagination.dto.ts
export class CursorPaginationDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

// src/common/pagination/cursor-pagination.service.ts
@Injectable()
export class CursorPaginationService {
  async paginate<T>(
    repository: Repository<T>,
    options: {
      cursor?: string;
      limit?: number;
      orderBy: string;
      where?: any;
      relations?: string[];
    },
  ): Promise<{ data: T[]; nextCursor?: string }> {
    const limit = Math.min(options.limit || 20, 100);
    const where = options.cursor
      ? { ...options.where, [options.orderBy]: MoreThan(options.cursor) }
      : options.where;

    const queryBuilder = repository.createQueryBuilder();
    queryBuilder.where(where);
    
    if (options.relations) {
      options.relations.forEach(rel => queryBuilder.leftJoinAndSelect(rel, rel));
    }

    queryBuilder
      .orderBy(options.orderBy, 'ASC')
      .limit(limit + 1); // Fetch one extra to check if more exists

    const results = await queryBuilder.getMany();

    const hasMore = results.length > limit;
    const data = hasMore ? results.slice(0, -1) : results;
    const nextCursor = hasMore && data.length > 0 
      ? (data[data.length - 1] as any)[options.orderBy] 
      : undefined;

    return { data, nextCursor };
  }
}
```

---

## 5. Checklist d'Actions Priorisées

### 🔴 BLOCKERS (Must Before Production)

#### B1. Augmenter Pool de Connexions DB
**Description** : Augmenter le pool TypeORM de 10 à 25+ connexions et configurer PgBouncer  
**Impact** : Critique - Sans cela, l'app ne peut pas gérer >100 utilisateurs simultanés  
**Effort** : Medium  
**Code Changes** :
```typescript
// src/app.module.ts
extra: {
  max: parseInt(process.env.DB_POOL_SIZE || '25', 10),
  // ...
}
```
**Validation** : Load test avec 100+ connexions simultanées, vérifier pas d'erreurs "connection timeout"  
**Priorité** : 🔴 BLOCKER

#### B2. Activer Queues Bull pour Tâches Asynchrones
**Description** : Décommenter et configurer Bull queues pour emails, PDF, exports  
**Impact** : Critique - Les tâches lourdes bloquent actuellement les requêtes HTTP  
**Effort** : Medium  
**Code Changes** : Décommenter dans `src/queue/queue.module.ts`  
**Validation** : Tester génération PDF asynchrone, vérifier queue dashboard  
**Priorité** : 🔴 BLOCKER

#### B3. Implémenter Redis Cache Obligatoire
**Description** : Rendre Redis obligatoire en production, supprimer fallback mémoire  
**Impact** : Élevé - Cache non partagé entre instances = cache miss élevé  
**Effort** : Low  
**Code Changes** :
```typescript
// src/app.module.ts
if (nodeEnv === 'production' && !redisHost) {
  throw new Error('REDIS_HOST required in production');
}
```
**Validation** : Vérifier que l'app refuse de démarrer sans Redis en prod  
**Priorité** : 🔴 BLOCKER

#### B4. Health Checks Liveness/Readiness
**Description** : Implémenter endpoints `/health/liveness` et `/health/readiness`  
**Impact** : Élevé - Nécessaire pour orchestration (K8s/ECS/ASG)  
**Effort** : Low  
**Code Changes** : Voir section 4.3  
**Validation** : K8s probe doit fonctionner correctement  
**Priorité** : 🔴 BLOCKER

#### B5. Graceful Shutdown
**Description** : Implémenter graceful shutdown pour fermer connexions proprement  
**Impact** : Élevé - Sans cela, perte de données lors des déploiements  
**Effort** : Medium  
**Code Changes** : Voir section 4.3  
**Validation** : Arrêter l'app avec SIGTERM, vérifier connexions fermées proprement  
**Priorité** : 🔴 BLOCKER

### 🟠 HIGH PRIORITY

#### H1. Configure Read Replicas PostgreSQL
**Description** : Configurer 2 read replicas et router 85% des lectures vers replicas  
**Impact** : Élevé - Réduit charge sur primary, permet scaling lecture  
**Effort** : High  
**Code Changes** : Voir section 4.4  
**Validation** : Vérifier que SELECT queries vont vers replicas, INSERT/UPDATE vers primary  
**Priorité** : 🟠 HIGH

#### H2. Configurer PgBouncer
**Description** : Déployer PgBouncer entre app et PostgreSQL pour connection pooling  
**Impact** : Élevé - Réduit connexions réelles vers PostgreSQL  
**Effort** : High  
**Infra Changes** : Voir section 4.4  
**Validation** : Vérifier que PgBouncer pool fonctionne, monitoring connexions  
**Priorité** : 🟠 HIGH

#### H3. Implémenter Cache Strategy Complète
**Description** : Ajouter cache pour patients, consultations, dashboard avec invalidation  
**Impact** : Élevé - Réduit latence de 80%+ pour requêtes fréquentes  
**Effort** : Medium  
**Code Changes** : Voir section 4.5  
**Validation** : Load test, vérifier cache hit rate >70%  
**Priorité** : 🟠 HIGH

#### H4. Migrer Uploads vers S3 + CDN
**Description** : Migrer fichiers statiques de `/uploads` vers S3 avec CDN  
**Impact** : Élevé - Réduit charge serveur, améliore performance globale  
**Effort** : Medium  
**Code Changes** : Voir section 4.7  
**Validation** : Tester upload/download, vérifier CDN fonctionne  
**Priorité** : 🟠 HIGH

#### H5. Configurer Auto-Scaling
**Description** : Configurer Auto Scaling Group (AWS) ou HPA (K8s)  
**Impact** : Élevé - Permet scaling automatique selon charge  
**Effort** : High  
**Infra Changes** : Voir section 4.2  
**Validation** : Test de charge, vérifier instances scale up/down  
**Priorité** : 🟠 HIGH

#### H6. Monitoring Prometheus + Grafana
**Description** : Déployer Prometheus pour métriques et Grafana pour dashboards  
**Impact** : Élevé - Visibilité nécessaire pour opérations  
**Effort** : Medium  
**Infra Changes** : Voir section 8  
**Validation** : Vérifier métriques collectées, dashboards fonctionnels  
**Priorité** : 🟠 HIGH

### 🟡 MEDIUM PRIORITY

#### M1. Circuit Breaker Pattern
**Description** : Implémenter circuit breaker pour appels externes (APIs, DB)  
**Impact** : Moyen - Améliore résilience  
**Effort** : Medium  
**Code Changes** : Voir section 4.3  
**Priorité** : 🟡 MEDIUM

#### M2. Pagination Cursor-Based
**Description** : Remplacer offset pagination par cursor-based pour grandes listes  
**Impact** : Moyen - Améliore performance sur grandes tables  
**Effort** : Medium  
**Code Changes** : Voir section 4.8  
**Priorité** : 🟡 MEDIUM

#### M3. Worker Threads pour CPU-Bound
**Description** : Isoler génération PDF/Excel dans worker threads  
**Impact** : Moyen - Évite bloquer event loop  
**Effort** : Medium  
**Code Changes** : Voir section 4.6  
**Priorité** : 🟡 MEDIUM

#### M4. Optimiser Indexes DB
**Description** : Ajouter indexes manquants, analyser EXPLAIN plans  
**Impact** : Moyen - Réduit latence queries  
**Effort** : Medium  
**SQL Changes** : Voir section 4.4  
**Priorité** : 🟡 MEDIUM

#### M5. Centralized Logging (ELK Stack)
**Description** : Déployer ELK/Elastic Stack pour logs centralisés  
**Impact** : Moyen - Améliore debugging  
**Effort** : High  
**Infra Changes** : Voir section 8  
**Priorité** : 🟡 MEDIUM

#### M6. Distributed Tracing (OpenTelemetry)
**Description** : Implémenter traces distribuées pour debugging  
**Impact** : Moyen - Améliore observabilité  
**Effort** : High  
**Code Changes** : Voir section 8  
**Priorité** : 🟡 MEDIUM

### 🟢 LOW PRIORITY

#### L1. Partitioning par Tenant
**Description** : Évaluer sharding/partitioning pour gros tenants  
**Impact** : Faible - Complexe, éviter sauf nécessaire  
**Effort** : Very High  
**Priorité** : 🟢 LOW

#### L2. Full-Text Search Optimisé
**Description** : Optimiser recherche textuelle avec indexes GIN  
**Impact** : Faible - Améliore UX recherche  
**Effort** : Medium  
**Priorité** : 🟢 LOW

#### L3. Rate Limiting par Tenant
**Description** : Implémenter rate limiting granulaire par tenant  
**Impact** : Faible - Protection supplémentaire  
**Effort** : Medium  
**Priorité** : 🟢 LOW

---

## 6. Plan de Test de Montée en Charge

### 6.1 Objectifs de Performance (KPIs)

**Critères d'Acceptation** :
- ✅ 99% des requests p95 < 300ms (lectures) sous baseline load
- ✅ p99 < 800ms sous peak load
- ✅ Error rate < 0.1%
- ✅ Autoscaling capable d'absorber 15× baseline burst sans perte de données
- ✅ Système reste disponible (uptime > 99.9%) sous charge

### 6.2 Scripts k6

#### Script 1 : Test Baseline (50 RPS)

```javascript
// tests/load/baseline.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('errors');
const responseTime = new Trend('response_time');

export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Ramp up to 50 RPS
    { duration: '10m', target: 50 },  // Stay at 50 RPS
    { duration: '2m', target: 0 },    // Ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<300', 'p(99)<500'],
    'errors': ['rate<0.01'],
    'http_req_failed': ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000/api';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';

export default function () {
  // Login (cached for session)
  const loginRes = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
    username: 'test_user',
    password: 'test_password',
  }), {
    headers: { 'Content-Type': 'application/json' },
  });

  const token = loginRes.json('access_token');
  
  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Test 1: List Patients (30% of requests)
  if (Math.random() < 0.3) {
    const res = http.get(`${BASE_URL}/patients?page=1&limit=20`, { headers });
    check(res, {
      'patients status 200': (r) => r.status === 200,
      'patients response time < 300ms': (r) => r.timings.duration < 300,
    });
    errorRate.add(res.status !== 200);
    responseTime.add(res.timings.duration);
  }

  // Test 2: List Consultations (25% of requests)
  if (Math.random() < 0.25) {
    const res = http.get(`${BASE_URL}/consultations?page=1&limit=20`, { headers });
    check(res, {
      'consultations status 200': (r) => r.status === 200,
    });
    errorRate.add(res.status !== 200);
    responseTime.add(res.timings.duration);
  }

  // Test 3: Dashboard (15% of requests)
  if (Math.random() < 0.15) {
    const res = http.get(`${BASE_URL}/dashboard/stats`, { headers });
    check(res, {
      'dashboard status 200': (r) => r.status === 200,
    });
    errorRate.add(res.status !== 200);
    responseTime.add(res.timings.duration);
  }

  // Test 4: Create Consultation (10% of requests)
  if (Math.random() < 0.1) {
    const res = http.post(`${BASE_URL}/consultations`, JSON.stringify({
      patientId: 1,
      medecinId: 1,
      motif: 'Consultation test',
    }), { headers });
    check(res, {
      'create consultation status 201': (r) => r.status === 201,
    });
    errorRate.add(res.status !== 201 && res.status !== 200);
    responseTime.add(res.timings.duration);
  }

  sleep(1); // 1 second between requests
}
```

#### Script 2 : Test Peak (250 RPS)

```javascript
// tests/load/peak.js
import { baseline } from './baseline.js';

export const options = {
  stages: [
    { duration: '5m', target: 250 },  // Ramp up to 250 RPS
    { duration: '30m', target: 250 }, // Stay at 250 RPS (peak hours)
    { duration: '5m', target: 0 },    // Ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500', 'p(99)<800'],
    'errors': ['rate<0.005'],
  },
};

export default baseline;
```

#### Script 3 : Test Burst (750 RPS)

```javascript
// tests/load/burst.js
import { baseline } from './baseline.js';

export const options = {
  stages: [
    { duration: '1m', target: 750 },  // Rapid ramp to 750 RPS
    { duration: '5m', target: 750 },  // Stay at burst
    { duration: '2m', target: 0 },    // Rapid ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<1000', 'p(99)<2000'],
    'errors': ['rate<0.01'],
  },
};

export default baseline;
```

#### Script 4 : Test Soak (Endurance)

```javascript
// tests/load/soak.js
import { baseline } from './baseline.js';

export const options = {
  stages: [
    { duration: '5m', target: 100 },  // Ramp up
    { duration: '4h', target: 100 },  // Soak test 4 hours
    { duration: '5m', target: 0 },    // Ramp down
  ],
  thresholds: {
    'http_req_duration': ['p(95)<300'],
    'errors': ['rate<0.001'],
  },
};

export default baseline;
```

### 6.3 Scénarios Utilisateurs Réalistes

#### Scénario 1 : Workflow Consultation Complète

```javascript
// tests/load/scenarios/consultation-workflow.js
export default function () {
  const token = login();
  
  // 1. Rechercher patient
  const patients = searchPatient(token, 'Doe');
  
  // 2. Ouvrir consultation existante
  const consultation = getConsultation(token, patients[0].id);
  
  // 3. Créer nouvelle consultation
  const newConsultation = createConsultation(token, {
    patientId: patients[0].id,
    motif: 'Consultation de suivi',
  });
  
  // 4. Ajouter ordonnance
  const ordonnance = createOrdonnance(token, newConsultation.id);
  
  // 5. Générer PDF (asynchrone)
  generateConsultationPdf(token, newConsultation.id);
  
  sleep(2);
}
```

### 6.4 Seuils d'Alerte

```yaml
# alerts/prometheus-alerts.yml
groups:
  - name: appmed_performance
    rules:
      - alert: HighResponseTime
        expr: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 0.5
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "95th percentile response time > 500ms"

      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) > 0.01
        for: 2m
        labels:
          severity: critical
        annotations:
          summary: "Error rate > 1%"

      - alert: DatabaseConnectionPoolExhausted
        expr: pg_stat_activity_count / pg_settings_max_connections > 0.9
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "DB connection pool > 90%"

      - alert: RedisMemoryHigh
        expr: redis_memory_used_bytes / redis_memory_max_bytes > 0.9
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Redis memory > 90%"
```

### 6.5 Métriques à Collecter

**Application Metrics** :
- `http_requests_total` (counter) - Total requests
- `http_request_duration_seconds` (histogram) - Response time
- `http_requests_in_flight` (gauge) - Active requests
- `db_query_duration_seconds` (histogram) - DB query time
- `cache_hits_total` / `cache_misses_total` (counters) - Cache efficiency

**Infrastructure Metrics** :
- `cpu_usage_percent` (gauge)
- `memory_usage_bytes` (gauge)
- `disk_io_operations` (counter)
- `network_bytes_total` (counter)

**Database Metrics** :
- `pg_stat_activity_count` (gauge) - Active connections
- `pg_stat_database_tup_fetched` (counter) - Rows fetched
- `pg_stat_database_tup_inserted` (counter) - Rows inserted

---

## 7. Plan de Mise en Production Progressif

### 7.1 Phases de Déploiement

#### Phase 1 : Préparation (Semaine 1-2)
**Objectif** : Préparer l'infrastructure et les outils

**Actions** :
1. ✅ Setup infrastructure de base (VPC, subnets, security groups)
2. ✅ Déployer PostgreSQL primary avec backups automatiques
3. ✅ Configurer Redis cluster (3 nodes)
4. ✅ Setup monitoring de base (Prometheus + Grafana)
5. ✅ Configurer CI/CD pipeline
6. ✅ Créer scripts de migration de données

**Validation** :
- Tests de connexion DB depuis app
- Redis accessible
- Monitoring collecte métriques de base
- Pipeline CI/CD fonctionne

**Rollback Plan** : Aucun changement code, juste infra

---

#### Phase 2 : Optimisations Critiques (Semaine 3-4)
**Objectif** : Implémenter les blockers (B1-B5)

**Actions** :
1. Augmenter pool connexions DB (B1)
2. Activer queues Bull (B2)
3. Redis obligatoire en prod (B3)
4. Health checks liveness/readiness (B4)
5. Graceful shutdown (B5)

**Déploiement** :
- Déployer sur environnement staging d'abord
- Tests de charge sur staging (50 RPS)
- Déploiement prod : canary release (10% traffic → 50% → 100%)

**Smoke Tests** :
```bash
# Health checks
curl https://api.appmed.com/health/liveness
curl https://api.appmed.com/health/readiness

# Test queue
POST /api/consultations/{id}/generate-pdf
# Vérifier job dans queue dashboard

# Test cache
GET /api/patients/{id}
# Vérifier hit dans Redis
```

**Rollback Plan** :
- Feature flags pour désactiver queues si problème
- Rollback immédiat via CI/CD si health checks fail

**Critères de Validation** :
- ✅ Pas d'erreurs dans logs
- ✅ Health checks passent
- ✅ Queue jobs traités correctement
- ✅ Latence p95 < 300ms

---

#### Phase 3 : Scaling Horizontal (Semaine 5-6)
**Objectif** : Déployer autoscaling et load balancer

**Actions** :
1. Déployer Application Load Balancer
2. Configurer Auto Scaling Group (min: 2, max: 10)
3. Tests de scaling up/down
4. Déployer PgBouncer (H2)

**Déploiement** :
- Déploiement progressif : 1 instance → 2 → vérifier → continuer
- Monitoring étroit des métriques

**Smoke Tests** :
```bash
# Test load balancer
for i in {1..100}; do curl https://api.appmed.com/health; done
# Vérifier que requests réparties entre instances

# Test autoscaling
# Simuler charge avec k6 (250 RPS)
# Vérifier que nouvelles instances lancées
```

**Rollback Plan** : Retirer instances supplémentaires, revenir à 1 instance si nécessaire

**Critères de Validation** :
- ✅ Load balancer fonctionne
- ✅ Autoscaling déclenche correctement
- ✅ Pas de downtime lors de scaling

---

#### Phase 4 : Read Replicas & Cache (Semaine 7-8)
**Objectif** : Distribuer charge DB et optimiser cache

**Actions** :
1. Créer 2 read replicas PostgreSQL
2. Configurer routing read/write dans app
3. Implémenter cache strategy complète (H3)
4. Migrer uploads vers S3 (H4)

**Déploiement** :
- **Étape 1** : Créer replicas, vérifier replication lag < 1s
- **Étape 2** : Déployer code avec read/write split, canary 10%
- **Étape 3** : Monitorer métriques DB (read/write distribution)
- **Étape 4** : Augmenter à 100% si ok

**Smoke Tests** :
```sql
-- Vérifier replication lag
SELECT EXTRACT(EPOCH FROM (now() - pg_last_xact_replay_timestamp())) AS replication_lag;

-- Vérifier que SELECT queries vont vers replica
-- (monitorer pg_stat_statements sur primary vs replica)
```

```bash
# Test cache
GET /api/patients/1  # Premier call = DB
GET /api/patients/1  # Deuxième call = Cache (faster)
```

**Rollback Plan** :
- Revenir à primary uniquement si problème réplication
- Désactiver cache via feature flag si problème

**Critères de Validation** :
- ✅ Replication lag < 1s
- ✅ 85%+ des SELECT queries sur replicas
- ✅ Cache hit rate > 70%
- ✅ Uploads fonctionnent via S3

---

#### Phase 5 : Monitoring & Observabilité Complète (Semaine 9-10)
**Objectif** : Compléter observabilité et alerting

**Actions** :
1. Déployer ELK Stack pour logs centralisés (M5)
2. Implémenter OpenTelemetry tracing (M6)
3. Configurer alertes Prometheus (PagerDuty/Slack)
4. Créer dashboards Grafana complets

**Déploiement** : Progressive, aucun impact utilisateur

**Validation** :
- Logs visibles dans Kibana
- Traces visibles dans Jaeger/Tempo
- Alertes testées (simuler incident)
- Dashboards affichent bonnes métriques

---

#### Phase 6 : Optimisations Finales (Semaine 11-12)
**Objectif** : Finaliser optimisations medium priority

**Actions** :
1. Circuit breaker pattern (M1)
2. Pagination cursor-based (M2)
3. Worker threads pour CPU-bound (M3)
4. Optimiser indexes DB (M4)

**Déploiement** : Feature flags, déploiement progressif

---

### 7.2 Stratégie Canary Release

```typescript
// src/common/middleware/canary.middleware.ts
@Injectable()
export class CanaryMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const canaryHeader = req.headers['x-canary-version'];
    const canaryPercentage = parseInt(process.env.CANARY_PERCENTAGE || '0', 10);
    
    // Route to canary if header present or random selection
    if (canaryHeader === 'canary' || (canaryPercentage > 0 && Math.random() * 100 < canaryPercentage)) {
      (req as any).useCanary = true;
    }
    
    next();
  }
}
```

**Rollout Progressif** :
- **Jour 1** : 10% traffic canary
- **Jour 2-3** : Monitorer métriques, comparer canary vs stable
- **Jour 4** : Si métriques OK, augmenter à 50%
- **Jour 5-6** : Monitorer, si OK → 100%
- **Si problème** : Rollback immédiat (router 0% vers canary)

---

### 7.3 Procédure de Rollback

**Rollback Rapide (< 5 minutes)** :
```bash
# Option 1 : Via CI/CD
git revert HEAD
git push origin main  # Trigger deployment

# Option 2 : Via Load Balancer
# Router 0% traffic vers nouvelle version

# Option 3 : Via Feature Flags
# Désactiver feature problématique
```

**Rollback Base de Données** :
```bash
# Restaurer backup précédent
pg_restore -d appmed_db backup_before_migration.dump

# Ou utiliser point-in-time recovery
PITR restore to timestamp '2024-01-01 10:00:00'
```

**Checklist Post-Rollback** :
- ✅ Vérifier health checks passent
- ✅ Monitorer métriques (erreurs, latence)
- ✅ Vérifier fonctionnalités critiques
- ✅ Notifier équipe

---

### 7.4 Smoke Tests Automatisés

```typescript
// tests/smoke/smoke.test.ts
describe('Smoke Tests', () => {
  it('should respond to health check', async () => {
    const res = await request(app.getHttpServer())
      .get('/health/liveness')
      .expect(200);
    
    expect(res.body.status).toBe('ok');
  });

  it('should connect to database', async () => {
    const res = await request(app.getHttpServer())
      .get('/health/readiness')
      .expect(200);
    
    expect(res.body.checks.database.status).toBe('up');
  });

  it('should connect to Redis', async () => {
    const res = await request(app.getHttpServer())
      .get('/health/readiness')
      .expect(200);
    
    expect(res.body.checks.redis.status).toBe('up');
  });

  it('should authenticate user', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'test', password: 'test' })
      .expect(201);
    
    expect(res.body.access_token).toBeDefined();
  });
});
```

**Intégration CI/CD** :
- Exécuter smoke tests après chaque déploiement
- Blocker déploiement si smoke tests échouent

---

## 8. Observabilité & SRE

### 8.1 Métriques Prometheus

#### Instrumentation Application

```typescript
// src/common/metrics/prometheus.service.ts
import { Injectable } from '@nestjs/common';
import { Registry, Counter, Histogram, Gauge } from 'prom-client';

@Injectable()
export class PrometheusService {
  private readonly register: Registry;

  // HTTP Metrics
  public readonly httpRequestsTotal = new Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status'],
    registers: [this.register],
  });

  public readonly httpRequestDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.1, 0.3, 0.5, 1, 2, 5],
    registers: [this.register],
  });

  // Database Metrics
  public readonly dbQueryDuration = new Histogram({
    name: 'db_query_duration_seconds',
    help: 'Duration of database queries',
    labelNames: ['operation', 'table'],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2],
    registers: [this.register],
  });

  // Cache Metrics
  public readonly cacheHits = new Counter({
    name: 'cache_hits_total',
    help: 'Total cache hits',
    labelNames: ['cache_type'],
    registers: [this.register],
  });

  public readonly cacheMisses = new Counter({
    name: 'cache_misses_total',
    help: 'Total cache misses',
    labelNames: ['cache_type'],
    registers: [this.register],
  });

  // Queue Metrics
  public readonly queueJobsProcessed = new Counter({
    name: 'queue_jobs_processed_total',
    help: 'Total queue jobs processed',
    labelNames: ['queue', 'status'],
    registers: [this.register],
  });

  constructor() {
    this.register = new Registry();
    this.register.setDefaultLabels({ app: 'appmed' });
  }

  getMetrics(): Promise<string> {
    return this.register.metrics();
  }
}
```

#### Middleware pour Métriques HTTP

```typescript
// src/common/middleware/metrics.middleware.ts
@Injectable()
export class MetricsMiddleware implements NestMiddleware {
  constructor(private prometheus: PrometheusService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const start = Date.now();
    const route = req.route?.path || req.path;

    res.on('finish', () => {
      const duration = (Date.now() - start) / 1000;

      this.prometheus.httpRequestsTotal
        .labels(req.method, route, res.statusCode.toString())
        .inc();

      this.prometheus.httpRequestDuration
        .labels(req.method, route, res.statusCode.toString())
        .observe(duration);
    });

    next();
  }
}
```

### 8.2 Dashboards Grafana

#### Dashboard Principal - Vue d'Ensemble

```json
{
  "dashboard": {
    "title": "AppMed - Vue d'Ensemble",
    "panels": [
      {
        "title": "Requests per Second",
        "targets": [{
          "expr": "rate(http_requests_total[5m])",
          "legendFormat": "{{method}} {{route}}"
        }]
      },
      {
        "title": "Response Time (p50, p95, p99)",
        "targets": [
          {
            "expr": "histogram_quantile(0.50, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "p50"
          },
          {
            "expr": "histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "p95"
          },
          {
            "expr": "histogram_quantile(0.99, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "p99"
          }
        ]
      },
      {
        "title": "Error Rate",
        "targets": [{
          "expr": "rate(http_requests_total{status=~\"5..\"}[5m]) / rate(http_requests_total[5m])",
          "legendFormat": "Error Rate"
        }]
      },
      {
        "title": "Database Connections",
        "targets": [{
          "expr": "pg_stat_activity_count",
          "legendFormat": "Active Connections"
        }]
      },
      {
        "title": "Cache Hit Rate",
        "targets": [{
          "expr": "rate(cache_hits_total[5m]) / (rate(cache_hits_total[5m]) + rate(cache_misses_total[5m]))",
          "legendFormat": "Hit Rate"
        }]
      }
    ]
  }
}
```

### 8.3 Distributed Tracing (OpenTelemetry)

```typescript
// src/instrument.ts - ENHANCED
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { Resource } from '@opentelemetry/resources';
import { SemanticResourceAttributes } from '@opentelemetry/semantic-conventions';
import { OTLPTraceExporter } from '@opentelemetry/exporter-otlp-http';

const sdk = new NodeSDK({
  resource: new Resource({
    [SemanticResourceAttributes.SERVICE_NAME]: 'appmed-backend',
    [SemanticResourceAttributes.SERVICE_VERSION]: '1.0.0',
  }),
  traceExporter: new OTLPTraceExporter({
    url: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318/v1/traces',
  }),
  instrumentations: [getNodeAutoInstrumentations()],
});

sdk.start();

// Graceful shutdown
process.on('SIGTERM', () => {
  sdk.shutdown()
    .then(() => console.log('Tracing terminated'))
    .catch((error) => console.log('Error terminating tracing', error))
    .finally(() => process.exit(0));
});
```

### 8.4 Centralized Logging (ELK Stack)

```typescript
// src/common/logger/winston-logger.service.ts - ENHANCED
import { Injectable, LoggerService } from '@nestjs/common';
import * as winston from 'winston';
import * as DailyRotateFile from 'winston-daily-rotate-file';
import { ElasticsearchTransport } from 'winston-elasticsearch';

@Injectable()
export class WinstonLoggerService implements LoggerService {
  private logger: winston.Logger;

  constructor() {
    const transports: winston.transport[] = [
      // Console
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.timestamp(),
          winston.format.json(),
        ),
      }),
      // File
      new DailyRotateFile({
        filename: 'logs/application-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        maxSize: '20m',
        maxFiles: '14d',
      }),
    ];

    // Elasticsearch (production only)
    if (process.env.NODE_ENV === 'production' && process.env.ELASTICSEARCH_HOST) {
      transports.push(
        new ElasticsearchTransport({
          level: 'info',
          clientOpts: {
            node: process.env.ELASTICSEARCH_HOST,
          },
          index: 'appmed-logs',
        }),
      );
    }

    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
      ),
      transports,
    });
  }

  log(message: string, context?: string) {
    this.logger.info(message, { context });
  }

  error(message: string, trace: string, context?: string) {
    this.logger.error(message, { trace, context });
  }

  warn(message: string, context?: string) {
    this.logger.warn(message, { context });
  }

  debug(message: string, context?: string) {
    this.logger.debug(message, { context });
  }
}
```

### 8.5 Alerting (AlertManager + PagerDuty)

```yaml
# alertmanager/config.yml
route:
  receiver: 'default'
  routes:
    - match:
        severity: critical
      receiver: 'pagerduty'
      continue: true
    - match:
        severity: warning
      receiver: 'slack'

receivers:
  - name: 'pagerduty'
    pagerduty_configs:
      - service_key: '${PAGERDUTY_SERVICE_KEY}'
        description: '{{ .CommonAnnotations.summary }}'

  - name: 'slack'
    slack_configs:
      - api_url: '${SLACK_WEBHOOK_URL}'
        channel: '#appmed-alerts'
        title: 'AppMed Alert'
        text: '{{ .CommonAnnotations.summary }}'
```

### 8.6 SLO/SLI Definition

**Service Level Indicators (SLI)** :
- **Availability** : `(total_requests - error_requests) / total_requests`
- **Latency** : `p95 response time`
- **Error Rate** : `error_requests / total_requests`

**Service Level Objectives (SLO)** :
- **Availability** : 99.9% (≤ 43 minutes downtime/mois)
- **Latency** : p95 < 300ms (95% des requests)
- **Error Rate** : < 0.1%

**Error Budget** : 0.1% = 43 minutes/mois de downtime acceptable

---

## 9. Plan de Sécurité à l'Échelle

### 9.1 Rate Limiting Avancé

```typescript
// src/common/guards/rate-limit-per-tenant.guard.ts
@Injectable()
export class RateLimitPerTenantGuard implements CanActivate {
  constructor(
    private readonly throttler: ThrottlerService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const tenantId = (request as any).tenantId;
    const ip = request.ip;

    // Rate limit par tenant
    const tenantKey = `rate-limit:tenant:${tenantId}`;
    const tenantLimit = await this.redis.get(tenantKey);
    
    if (tenantLimit && parseInt(tenantLimit) > 1000) { // 1000 req/min par tenant
      throw new ThrottlerException('Tenant rate limit exceeded');
    }

    // Rate limit global par IP
    const ipKey = `rate-limit:ip:${ip}`;
    await this.redis.incr(ipKey);
    await this.redis.expire(ipKey, 60);

    return true;
  }
}
```

### 9.2 WAF (Web Application Firewall)

**Configuration AWS WAF** :
- Rules : SQL injection, XSS, CSRF
- Rate-based rules : Block IP si >1000 req/5min
- Geo-blocking : Optionnel selon besoins

### 9.3 DDoS Protection

**AWS Shield Advanced** ou **Cloudflare** :
- DDoS mitigation automatique
- Scrubbing center pour filtrer trafic malveillant
- Rate limiting au niveau edge

### 9.4 Secrets Management

```typescript
// src/config/secrets.config.ts
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';

@Injectable()
export class SecretsService {
  private secrets: Map<string, any> = new Map();
  private client: SecretsManagerClient;

  constructor() {
    this.client = new SecretsManagerClient({
      region: process.env.AWS_REGION,
    });
  }

  async getSecret(secretName: string): Promise<any> {
    if (this.secrets.has(secretName)) {
      return this.secrets.get(secretName);
    }

    const command = new GetSecretValueCommand({ SecretId: secretName });
    const response = await this.client.send(command);
    const secret = JSON.parse(response.SecretString || '{}');
    
    this.secrets.set(secretName, secret);
    return secret;
  }
}
```

### 9.5 Chiffrement

**At Rest** :
- PostgreSQL : Encryption at rest activée (AES-256)
- S3 : Server-side encryption (SSE-S3 ou SSE-KMS)
- Redis : Encryption at rest (si supporté)

**In Transit** :
- TLS 1.3 pour toutes les communications
- Certificats SSL/TLS (Let's Encrypt ou ACM)

### 9.6 Segmentation Réseau

**Architecture VPC** :
```
Public Subnet (AZ-1)
  - Load Balancer

Private Subnet (AZ-1)
  - Application Instances
  - Redis Cache

Private Subnet (AZ-2)
  - Application Instances
  - Read Replica DB

Private Subnet (AZ-1) - Database
  - PostgreSQL Primary
  - PgBouncer

Private Subnet (AZ-2) - Database
  - PostgreSQL Replica
```

**Security Groups** :
- Load Balancer : Allow 443 (HTTPS) from 0.0.0.0/0
- Application : Allow 3000 from Load Balancer only
- Database : Allow 5432 from Application + PgBouncer only

### 9.7 Audits Automatisés

```typescript
// src/audit/audit-scheduler.service.ts
@Injectable()
export class AuditSchedulerService {
  @Cron('0 2 * * *') // 2 AM daily
  async runSecurityAudit() {
    // Check for:
    // - Failed login attempts > 10 in 1 hour
    // - Unusual API access patterns
    // - Database queries from unknown sources
    // - Large data exports
    
    const findings = await this.securityAuditService.audit();
    if (findings.length > 0) {
      await this.notificationService.sendSecurityAlert(findings);
    }
  }
}
```

---

## 10. Estimation de Coûts

### 10.1 AWS (Amazon Web Services)

**Baseline (50 RPS)** :
- **EC2 Application** : 2× t3.medium (2 vCPU, 4GB) = $60/mois
- **RDS PostgreSQL** : db.t3.large (2 vCPU, 8GB) = $150/mois
- **ElastiCache Redis** : cache.t3.micro (0.5GB) = $15/mois
- **ALB** : $20/mois + $0.008/GB = $30/mois
- **S3** : 100GB storage = $2/mois
- **CloudFront** : 50GB transfer = $5/mois
- **Data Transfer** : 100GB = $9/mois
- **Total Baseline** : ~**$280/mois**

**Peak (250 RPS)** :
- **EC2 Application** : 4× t3.medium = $120/mois
- **RDS PostgreSQL** : db.r5.large (2 vCPU, 16GB) + 2× read replicas = $450/mois
- **ElastiCache Redis** : cache.t3.small (1.4GB) = $30/mois
- **ALB** : $30/mois
- **S3** : 500GB = $10/mois
- **CloudFront** : 200GB = $15/mois
- **Data Transfer** : 500GB = $45/mois
- **Total Peak** : ~**$700/mois**

**Burst (750 RPS)** :
- **EC2 Application** : 6× t3.medium = $180/mois
- **RDS PostgreSQL** : db.r5.xlarge (4 vCPU, 32GB) + 2× read replicas = $900/mois
- **ElastiCache Redis** : cache.r5.large (13GB, 3 nodes) = $300/mois
- **ALB** : $50/mois
- **S3** : 2TB = $40/mois
- **CloudFront** : 1TB = $60/mois
- **Data Transfer** : 2TB = $180/mois
- **Total Burst** : ~**$1,710/mois**

**Estimation Annuelle** : $8,000 - $20,000 selon usage

### 10.2 Azure

**Baseline** :
- **App Service** : Standard S1 (2 instances) = $140/mois
- **Azure Database for PostgreSQL** : General Purpose (2 vCores, 10GB) = $200/mois
- **Azure Cache for Redis** : Basic C0 (250MB) = $15/mois
- **Application Gateway** : $30/mois
- **Blob Storage** : 100GB = $2/mois
- **CDN** : 50GB = $5/mois
- **Total Baseline** : ~**$390/mois**

**Peak** :
- **App Service** : Standard S2 (4 instances) = $280/mois
- **Azure Database for PostgreSQL** : General Purpose (4 vCores, 20GB) + read replicas = $600/mois
- **Azure Cache for Redis** : Standard C1 (1GB) = $55/mois
- **Application Gateway** : $50/mois
- **Blob Storage** : 500GB = $10/mois
- **CDN** : 200GB = $15/mois
- **Total Peak** : ~**$1,010/mois**

**Estimation Annuelle** : $4,700 - $12,000

### 10.3 Google Cloud Platform (GCP)

**Baseline** :
- **Compute Engine** : 2× n1-standard-1 = $50/mois
- **Cloud SQL PostgreSQL** : db-n1-standard-1 = $100/mois
- **Memorystore Redis** : Basic tier (1GB) = $30/mois
- **Load Balancer** : $20/mois
- **Cloud Storage** : 100GB = $2/mois
- **Cloud CDN** : 50GB = $5/mois
- **Total Baseline** : ~**$210/mois**

**Peak** :
- **Compute Engine** : 4× n1-standard-2 = $200/mois
- **Cloud SQL PostgreSQL** : db-n1-standard-2 + read replicas = $400/mois
- **Memorystore Redis** : Standard tier (5GB) = $150/mois
- **Load Balancer** : $40/mois
- **Cloud Storage** : 500GB = $10/mois
- **Cloud CDN** : 200GB = $15/mois
- **Total Peak** : ~**$815/mois**

**Estimation Annuelle** : $2,500 - $10,000

### 10.4 Comparaison

| Cloud | Baseline/mois | Peak/mois | Burst/mois | Notes |
|-------|---------------|-----------|------------|-------|
| **AWS** | $280 | $700 | $1,710 | Plus cher, écosystème mature |
| **Azure** | $390 | $1,010 | - | Bonne intégration Microsoft |
| **GCP** | $210 | $815 | - | Plus économique, bonne performance |

**Recommandation** : GCP pour coûts optimaux, AWS pour écosystème complet.

---

## 11. Plan de Sauvegarde & DR

### 11.1 Stratégie de Sauvegarde PostgreSQL

**Fréquence** :
- **Full Backup** : Quotidien (2h00 AM)
- **Incremental Backup** : Toutes les heures
- **WAL Archiving** : Continu (Point-in-Time Recovery)

**Rétention** :
- Full backups : 30 jours
- Incremental : 7 jours
- WAL archives : 14 jours

**Configuration** :

```bash
# postgresql.conf
wal_level = replica
archive_mode = on
archive_command = 'aws s3 cp %p s3://appmed-backups/wal/%f'
max_wal_senders = 3

# Backup script (cron: 0 2 * * *)
#!/bin/bash
DATE=$(date +%Y%m%d)
pg_dump -Fc appmed_db > /backups/appmed_db_$DATE.dump
aws s3 cp /backups/appmed_db_$DATE.dump s3://appmed-backups/postgres/full/
```

### 11.2 RTO/RPO Cibles

**RTO (Recovery Time Objective)** : 4 heures
- Temps maximum acceptable de downtime

**RPO (Recovery Point Objective)** : 1 heure
- Perte maximale de données acceptable (1h de données)

### 11.3 Procédures de Récupération

#### Récupération Complète depuis Backup

```bash
# 1. Arrêter application
systemctl stop appmed

# 2. Restaurer backup
aws s3 cp s3://appmed-backups/postgres/full/appmed_db_20240101.dump /tmp/
pg_restore -d appmed_db /tmp/appmed_db_20240101.dump

# 3. Point-in-Time Recovery (si nécessaire)
# Restaurer WAL jusqu'à timestamp spécifique
recovery_target_time = '2024-01-01 10:30:00'

# 4. Redémarrer application
systemctl start appmed
```

#### Failover vers Read Replica

```sql
-- Sur replica, promouvoir en primary
SELECT pg_promote();

-- Mettre à jour DNS/config pour pointer vers nouveau primary
-- Reconfigurer replication depuis ancien primary
```

### 11.4 Disaster Recovery Site

**Setup DR Site** :
- Région secondaire (ex: AWS us-west-2 si primary = us-east-1)
- Replication continue PostgreSQL (streaming replication)
- Snapshot quotidien de toutes les instances

**Procédure DR Activation** :
1. Détecter incident (monitoring/alerting)
2. Valider besoin de failover (vs simple restart)
3. Activer DR site (DNS change)
4. Notifier équipe
5. Post-mortem et restauration primary

**Test DR** : Trimestriel (simulation failover)

---

## 12. Appendices

### 12.1 Scripts Terraform (AWS)

Voir fichiers dans `infra/terraform/` :
- `vpc.tf` - VPC et subnets
- `rds.tf` - PostgreSQL avec replicas
- `ec2.tf` - Auto Scaling Group
- `redis.tf` - ElastiCache
- `s3.tf` - S3 buckets
- `alb.tf` - Load Balancer

### 12.2 Scripts Kubernetes Manifests

Voir fichiers dans `infra/k8s/` :
- `deployment.yaml` - NestJS app deployment
- `service.yaml` - Kubernetes service
- `hpa.yaml` - Horizontal Pod Autoscaler
- `configmap.yaml` - Configuration
- `secrets.yaml` - Secrets (template)

### 12.3 Exemples de Configuration PgBouncer

Voir `infra/pgbouncer/pgbouncer.ini` (section 4.4)

### 12.4 Scripts de Test k6

Voir répertoire `tests/load/` :
- `baseline.js` - Test baseline 50 RPS
- `peak.js` - Test peak 250 RPS
- `burst.js` - Test burst 750 RPS
- `soak.js` - Test endurance 4h

### 12.5 Dashboards Grafana JSON

Voir répertoire `monitoring/grafana/dashboards/` :
- `overview.json` - Vue d'ensemble
- `application.json` - Métriques application
- `database.json` - Métriques PostgreSQL
- `cache.json` - Métriques Redis

---

## Conclusion

Ce rapport fournit un plan technique complet pour transformer AppMed d'une application monolithique capable de supporter quelques milliers d'utilisateurs vers une architecture distribuée scalable à 1M+ utilisateurs.

**Priorités Immédiates** :
1. ✅ Implémenter les 5 blockers (B1-B5) - 2 semaines
2. ✅ Déployer infrastructure de base - 2 semaines
3. ✅ Tests de charge et validation - 1 semaine

**Timeline Recommandé** : 3-6 mois pour mise en production complète avec toutes les optimisations.

**Investissement Estimé** :
- Développement : 2-3 développeurs full-time
- Infrastructure : $5,000-$20,000/mois selon charge
- Outils/Monitoring : $500-$1,000/mois

---

**Document généré le** : 2024-12-19  
**Version** : 1.0  
**Prochaine révision** : Après implémentation Phase 1-2